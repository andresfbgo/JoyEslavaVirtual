-- Joy Eslava Virtual — 002_rls_security.sql
-- RLS, validación de @handle, anti-spam, rate-limit, RPC públicas y limpieza.
-- Ejecutar DESPUÉS de 001_schema.sql. Ninguna clave real en este archivo.

begin;

-- ---------------------------------------------------------------------------
-- Tablas internas de seguridad (sin acceso anon/authenticated)
-- ---------------------------------------------------------------------------
create table if not exists public.blocked_handle_patterns (
  pattern text primary key,
  reason  text not null default 'spam'
);

insert into public.blocked_handle_patterns (pattern, reason) values
  ('%admin%', 'suplantacion'), ('%joyeslava%', 'suplantacion'),
  ('%soporte%', 'suplantacion'), ('%support%', 'suplantacion'),
  ('%free%followers%', 'spam'), ('%crypto%', 'spam'),
  ('%casino%', 'spam'), ('%viagra%', 'spam'),
  ('%puta%', 'insulto'), ('%mierda%', 'insulto'),
  ('%cabron%', 'insulto'), ('%gilipollas%', 'insulto'),
  ('%fuck%', 'insulto'), ('%shit%', 'insulto'), ('%bitch%', 'insulto')
on conflict (pattern) do nothing;

create table if not exists public.rate_limit_events (
  id         bigint generated always as identity primary key,
  bucket     text not null,
  action     text not null,
  created_at timestamptz not null default now()
);
create index if not exists rate_limit_bucket_idx
  on public.rate_limit_events (bucket, action, created_at desc);

-- ---------------------------------------------------------------------------
-- Validación y sanitización de @handle (regex Instagram + anti-spam)
-- ---------------------------------------------------------------------------
create or replace function public.normalize_handle(p_handle text)
returns text
language plpgsql
immutable
as $$
declare
  v text;
begin
  if p_handle is null then
    raise exception 'handle_required' using errcode = '22023';
  end if;
  v := lower(btrim(regexp_replace(p_handle, '^@+', '')));
  -- Instagram: 1-30, letras/números/punto/guion bajo, sin punto inicial/final
  -- ni puntos consecutivos.
  if v !~ '^[a-z0-9_]([a-z0-9._]{0,28}[a-z0-9_])?$' or v like '%..%' then
    raise exception 'handle_invalid' using errcode = '22023';
  end if;
  return v;
end;
$$;

create or replace function public.assert_handle_allowed(p_handle text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v text := public.normalize_handle(p_handle);
begin
  if exists (
    select 1 from public.blocked_handle_patterns b
    where v like b.pattern escape '\'
  ) then
    raise exception 'handle_blocked' using errcode = '42501';
  end if;
  return v;
end;
$$;

-- Apariencia: solo claves y rangos conocidos del editor (AvatarFactory).
create or replace function public.sanitize_appearance(p jsonb)
returns jsonb
language plpgsql
immutable
as $$
declare
  v jsonb := coalesce(p, '{}'::jsonb);
begin
  if jsonb_typeof(v) <> 'object' then
    raise exception 'appearance_invalid' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'skin',        least(4, greatest(0, coalesce((v->>'skin')::int, 1))),
    'hairType',    case when v->>'hairType' in ('corto','largo','coleta','rapado')
                        then v->>'hairType' else 'corto' end,
    'hairColor',   least(5, greatest(0, coalesce((v->>'hairColor')::int, 0))),
    'outfit',      case when v->>'outfit' in ('camisa','vestido','traje','top')
                        then v->>'outfit' else 'camisa' end,
    'outfitColor', least(6, greatest(0, coalesce((v->>'outfitColor')::int, 0))),
    'glasses',     coalesce((v->>'glasses')::boolean, false)
  );
exception when others then
  raise exception 'appearance_invalid' using errcode = '22023';
end;
$$;

-- IP del cliente hasheada con sal diaria (nunca se guarda la IP en claro).
create or replace function public.request_ip_hash()
returns text
language plpgsql
stable
as $$
declare
  v_headers jsonb;
  v_ip text;
begin
  begin
    v_headers := current_setting('request.headers', true)::jsonb;
  exception when others then
    v_headers := '{}'::jsonb;
  end;
  v_ip := coalesce(
    split_part(v_headers->>'x-forwarded-for', ',', 1),
    v_headers->>'x-real-ip',
    'unknown'
  );
  return encode(
    digest(v_ip || ':' || to_char(current_date, 'YYYY-MM-DD'), 'sha256'),
    'hex'
  );
end;
$$;

-- Rate-limit ventana deslizante por bucket (IP hasheada o handle).
create or replace function public.enforce_rate_limit(
  p_bucket text, p_action text, p_max integer, p_window interval
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  delete from public.rate_limit_events
   where created_at < now() - interval '1 day';
  select count(*) into v_count
    from public.rate_limit_events
   where bucket = p_bucket and action = p_action
     and created_at > now() - p_window;
  if v_count >= p_max then
    raise exception 'rate_limited' using errcode = '54000';
  end if;
  insert into public.rate_limit_events (bucket, action)
  values (p_bucket, p_action);
end;
$$;

-- Limpieza de presencia caducada (libera sitios y handles).
create or replace function public.cleanup_expired_avatars()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from public.avatars where expires_at <= now();
  get diagnostics v_deleted = row_count;
  delete from public.public_presence where expires_at <= now();
  return v_deleted;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: entrar en la sala (atómico, pensado para picos de 500+)
-- Devuelve el avatar público + client_token (solo esta vez, en claro).
-- ---------------------------------------------------------------------------
create or replace function public.join_room(
  p_handle text,
  p_session_slug text,
  p_zone public.joy_zone default 'pista',
  p_appearance jsonb default '{}'::jsonb,
  p_dance smallint default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_handle text := public.assert_handle_allowed(p_handle);
  v_session public.sessions%rowtype;
  v_spot public.spots%rowtype;
  v_avatar public.avatars%rowtype;
  v_token text;
  v_ip_hash text := public.request_ip_hash();
  v_occupied integer;
begin
  perform public.enforce_rate_limit('ip:' || v_ip_hash, 'join', 20, interval '10 minutes');
  perform public.enforce_rate_limit('handle:' || v_handle, 'join', 10, interval '10 minutes');

  select * into v_session from public.sessions
   where slug = p_session_slug and is_live;
  if not found then
    raise exception 'session_not_live' using errcode = '22023';
  end if;

  -- Serializa la asignación de sitios de ESTA sesión (otras sesiones no esperan).
  perform pg_advisory_xact_lock(hashtext('joy-room:' || v_session.id::text));
  perform public.cleanup_expired_avatars();

  if exists (select 1 from public.avatars
              where session_id = v_session.id and handle = v_handle) then
    raise exception 'handle_taken' using errcode = '23505';
  end if;

  select count(*) into v_occupied from public.avatars
   where session_id = v_session.id;
  if v_occupied >= v_session.capacity then
    raise exception 'room_full' using errcode = '54000';
  end if;

  select s.* into v_spot
    from public.spots s
   where s.zone = p_zone
     and not exists (
       select 1 from public.avatars a
        where a.session_id = v_session.id and a.spot_id = s.id
     )
   order by s.sort_order, random()
   limit 1;
  if not found then
    raise exception 'zone_full' using errcode = '54000';
  end if;

  v_token := encode(gen_random_bytes(24), 'hex');
  insert into public.avatars
    (handle, session_id, spot_id, appearance, dance,
     client_token_hash, ip_hash, expires_at)
  values
    (v_handle, v_session.id, v_spot.id,
     public.sanitize_appearance(p_appearance),
     least(2, greatest(0, coalesce(p_dance, 0))),
     encode(digest(v_token, 'sha256'), 'hex'), v_ip_hash,
     now() + interval '90 seconds')
  returning * into v_avatar;

  return jsonb_build_object(
    'avatar_id', v_avatar.id,
    'handle', v_avatar.handle,
    'session_slug', v_session.slug,
    'spot_id', v_spot.id,
    'zone', v_spot.zone,
    'x', v_spot.x, 'y', v_spot.y, 'z', v_spot.z,
    'appearance', v_avatar.appearance,
    'dance', v_avatar.dance,
    'client_token', v_token,
    'expires_at', v_avatar.expires_at
  );
end;
$$;

-- RPC: moverse de zona/sitio (exige token; asignación atómica igual que join).
create or replace function public.move_avatar(
  p_avatar_id uuid,
  p_client_token text,
  p_zone public.joy_zone,
  p_spot_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_avatar public.avatars%rowtype;
  v_spot public.spots%rowtype;
begin
  select * into v_avatar from public.avatars where id = p_avatar_id;
  if not found
     or v_avatar.client_token_hash is distinct from
        encode(digest(coalesce(p_client_token, ''), 'sha256'), 'hex') then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  perform public.enforce_rate_limit(
    'avatar:' || p_avatar_id::text, 'move', 30, interval '1 minute');
  perform pg_advisory_xact_lock(hashtext('joy-room:' || v_avatar.session_id::text));
  perform public.cleanup_expired_avatars();

  if p_spot_id is not null then
    select s.* into v_spot from public.spots s
     where s.id = p_spot_id and s.zone = p_zone
       and not exists (
         select 1 from public.avatars a
          where a.session_id = v_avatar.session_id
            and a.spot_id = s.id and a.id <> p_avatar_id
       );
  else
    select s.* into v_spot from public.spots s
     where s.zone = p_zone
       and not exists (
         select 1 from public.avatars a
          where a.session_id = v_avatar.session_id
            and a.spot_id = s.id and a.id <> p_avatar_id
       )
     order by s.sort_order, random()
     limit 1;
  end if;
  if not found then
    raise exception 'zone_full' using errcode = '54000';
  end if;

  update public.avatars
     set spot_id = v_spot.id,
         last_seen_at = now(),
         expires_at = now() + interval '90 seconds'
   where id = p_avatar_id
  returning * into v_avatar;

  return jsonb_build_object(
    'avatar_id', v_avatar.id, 'handle', v_avatar.handle,
    'spot_id', v_spot.id, 'zone', v_spot.zone,
    'x', v_spot.x, 'y', v_spot.y, 'z', v_spot.z,
    'expires_at', v_avatar.expires_at
  );
end;
$$;

-- RPC: heartbeat (renueva presencia) y salida voluntaria.
create or replace function public.heartbeat_avatar(
  p_avatar_id uuid, p_client_token text
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_expires timestamptz;
begin
  update public.avatars
     set last_seen_at = now(),
         expires_at = now() + interval '90 seconds'
   where id = p_avatar_id
     and client_token_hash =
         encode(digest(coalesce(p_client_token, ''), 'sha256'), 'hex')
  returning expires_at into v_expires;
  if v_expires is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  return v_expires;
end;
$$;

create or replace function public.leave_room(
  p_avatar_id uuid, p_client_token text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer;
begin
  delete from public.avatars
   where id = p_avatar_id
     and client_token_hash =
         encode(digest(coalesce(p_client_token, ''), 'sha256'), 'hex');
  get diagnostics v_deleted = row_count;
  return v_deleted > 0;
end;
$$;

-- RPC: buscador por @ con autocompletado (prefijo primero, luego similitud).
create or replace function public.search_handles(
  p_query text,
  p_session_slug text,
  p_limit integer default 8
)
returns table (
  avatar_id uuid, handle text, spot_id text, zone public.joy_zone,
  x double precision, y double precision, z double precision
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_q text := lower(btrim(regexp_replace(coalesce(p_query, ''), '^@+', '')));
begin
  if char_length(v_q) < 1 then
    return;
  end if;
  return query
    select p.avatar_id, p.handle, p.spot_id, p.zone, p.x, p.y, p.z
      from public.public_presence p
     where p.session_slug = p_session_slug
       and p.expires_at > now()
       and (p.handle like v_q || '%' or p.handle % v_q)
     order by (p.handle like v_q || '%') desc,
              similarity(p.handle, v_q) desc,
              p.handle
     limit least(20, greatest(1, coalesce(p_limit, 8)));
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: lectura pública solo de sesiones, sitios y presencia sin secretos.
-- Escritura directa prohibida: todo pasa por las RPC security definer.
-- ---------------------------------------------------------------------------
alter table public.sessions enable row level security;
alter table public.spots enable row level security;
alter table public.avatars enable row level security;
alter table public.public_presence enable row level security;
alter table public.blocked_handle_patterns enable row level security;
alter table public.rate_limit_events enable row level security;

drop policy if exists sessions_public_read on public.sessions;
create policy sessions_public_read on public.sessions
  for select to anon, authenticated using (true);

drop policy if exists spots_public_read on public.spots;
create policy spots_public_read on public.spots
  for select to anon, authenticated using (true);

drop policy if exists presence_public_read on public.public_presence;
create policy presence_public_read on public.public_presence
  for select to anon, authenticated using (expires_at > now());

-- avatars / blocked / rate_limit: sin policies = sin acceso directo.
revoke all on public.avatars from anon, authenticated;
revoke all on public.blocked_handle_patterns from anon, authenticated;
revoke all on public.rate_limit_events from anon, authenticated;
grant select on public.sessions, public.spots, public.public_presence
  to anon, authenticated;

revoke all on function public.normalize_handle(text) from public;
revoke all on function public.assert_handle_allowed(text) from public;
revoke all on function public.sanitize_appearance(jsonb) from public;
revoke all on function public.request_ip_hash() from public;
revoke all on function public.enforce_rate_limit(text, text, integer, interval) from public;
revoke all on function public.cleanup_expired_avatars() from public;
revoke all on function public.sync_public_presence() from public;

grant execute on function public.join_room(text, text, public.joy_zone, jsonb, smallint)
  to anon, authenticated;
grant execute on function public.move_avatar(uuid, text, public.joy_zone, text)
  to anon, authenticated;
grant execute on function public.heartbeat_avatar(uuid, text)
  to anon, authenticated;
grant execute on function public.leave_room(uuid, text)
  to anon, authenticated;
grant execute on function public.search_handles(text, text, integer)
  to anon, authenticated;

-- Realtime: solo presencia pública (nunca avatars con token/IP).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public' and tablename = 'public_presence'
  ) then
    alter publication supabase_realtime add table public.public_presence;
  end if;
exception when undefined_object then
  raise notice 'Publicación supabase_realtime no existe todavía; actívala en Database > Replication.';
end $$;

-- Limpieza automática cada minuto si pg_cron está disponible en el proyecto.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'joy-cleanup-expired', '* * * * *',
      'select public.cleanup_expired_avatars()'
    );
  end if;
exception when others then
  raise notice 'pg_cron no programado (%); la limpieza también corre en cada join/move.', sqlerrm;
end $$;

commit;
