-- Joy Eslava Virtual — 001_schema.sql
-- Backend Supabase/Postgres: sesiones, sitios, avatares y presencia pública.
-- Ejecutar en el SQL Editor de Supabase ANTES de 002_rls_security.sql.
-- Sin precios, sin horarios ni edades inventados. Joy Eslava, nunca EnJoy.

begin;

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------------
-- Tipos
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'joy_zone') then
    create type public.joy_zone as enum ('pista', 'reservado', 'palco');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- sessions: una sala viva por sesión de club (la ocupación es por sesión)
-- ---------------------------------------------------------------------------
create table if not exists public.sessions (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique
              check (slug ~ '^[a-z0-9-]{2,32}$'),
  name        text not null check (char_length(name) between 2 and 64),
  is_live     boolean not null default true,
  capacity    integer not null default 750 check (capacity between 1 and 5000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

insert into public.sessions (slug, name) values
  ('cocoteo',   'Cocoteo FM'),
  ('bellaqueo', 'BellaqueoLab'),
  ('latido',    'Latido Latino'),
  ('beata',     'La Beata')
on conflict (slug) do update set name = excluded.name;

-- ---------------------------------------------------------------------------
-- spots: sitios físicos de la sala (geometría compartida entre sesiones)
-- Coordenadas alineadas con web/scene/TheatreGeometry.js:
--   cabina DJ en z=-11.2, pista oval centrada en z=2, palcos x=±18,
--   reservados en arco radio ~16.5/10.5 alrededor de z=2.
-- ---------------------------------------------------------------------------
create table if not exists public.spots (
  id          text primary key,
  zone        public.joy_zone not null,
  label       text not null,
  x           double precision not null,
  y           double precision not null default 0,
  z           double precision not null,
  capacity    integer not null default 1 check (capacity between 1 and 20),
  sort_order  integer not null default 0
);

create index if not exists spots_zone_sort_idx
  on public.spots (zone, sort_order);

-- Pista: 600 sitios en elipse; sort_order premia cercanía a cabina (z bajo)
-- con jitter determinista para que el llenado parezca orgánico, no una fila.
insert into public.spots (id, zone, label, x, y, z, sort_order)
select
  'pista-' || lpad(i::text, 3, '0'),
  'pista',
  'Pista ' || i,
  cos(a) * r * 10.5,
  0,
  2 + sin(a) * r * 6.8,
  round((2 + sin(a) * r * 6.8) * 100)::integer
      + ((i * 37) % 90)
from (
  select i,
         (i * 2.399963) as a,                       -- ángulo áureo: reparto uniforme
         sqrt(((i * 7919) % 1000) / 1000.0) as r    -- radio determinista 0..1
  from generate_series(1, 600) as i
) s
on conflict (id) do nothing;

-- Reservados: 9 mesas en arco x 6 sitios por mesa = 54.
insert into public.spots (id, zone, label, x, y, z, sort_order)
select
  'reservado-' || mesa || '-' || sitio,
  'reservado',
  'Reservado ' || mesa,
  cos(ang) * 16.5 + cos(ang + pi() / 2) * (sitio - 3.5) * 0.55,
  0,
  2 + sin(ang) * 10.5 - 1.6 + sin(ang + pi() / 2) * (sitio - 3.5) * 0.55,
  mesa * 10 + sitio
from (
  select mesa,
         pi() * (0.12 + ((mesa - 1) / 8.0) * 0.76) as ang
  from generate_series(1, 9) as mesa
) m
cross join generate_series(1, 6) as sitio
on conflict (id) do nothing;

-- Palcos: 2 lados x 2 alturas x 4 palcos x 6 sitios = 96.
insert into public.spots (id, zone, label, x, y, z, sort_order)
select
  'palco-' || lado || '-' || nivel || '-' || palco || '-' || sitio,
  'palco',
  'Palco ' || (case when lado = 'izq' then 'izquierdo' else 'derecho' end)
    || ' planta ' || (nivel + 1),
  (case when lado = 'izq' then -1 else 1 end) * 18.0,
  3.38 + nivel * 3.1,
  -7 + (palco - 1) * 4.6 + (sitio - 3.5) * 0.55,
  nivel * 100 + palco * 10 + sitio
from (values ('izq'), ('der')) as l(lado)
cross join generate_series(0, 1) as nivel
cross join generate_series(1, 4) as palco
cross join generate_series(1, 6) as sitio
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- avatars: presencia real (privada; lo público va a public_presence)
-- ---------------------------------------------------------------------------
create table if not exists public.avatars (
  id                uuid primary key default gen_random_uuid(),
  handle            text not null
                    check (handle ~ '^[a-z0-9._]{1,30}$'),
  session_id        uuid not null references public.sessions(id) on delete cascade,
  spot_id           text not null references public.spots(id),
  appearance        jsonb not null default '{}'::jsonb
                    check (jsonb_typeof(appearance) = 'object'),
  dance             smallint not null default 0 check (dance between 0 and 2),
  is_seed           boolean not null default false,
  client_token_hash text,
  ip_hash           text,
  last_seen_at      timestamptz not null default now(),
  expires_at        timestamptz not null default now() + interval '90 seconds',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (session_id, spot_id)
);

-- Un @ activo por sesión y búsqueda instantánea por handle (prefijo y trigram).
create unique index if not exists avatars_session_handle_uidx
  on public.avatars (session_id, handle);
create index if not exists avatars_handle_trgm_idx
  on public.avatars using gin (handle gin_trgm_ops);
create index if not exists avatars_session_expires_idx
  on public.avatars (session_id, expires_at);
create index if not exists avatars_expires_idx
  on public.avatars (expires_at);

-- ---------------------------------------------------------------------------
-- public_presence: espejo sin secretos, única tabla expuesta a Realtime
-- ---------------------------------------------------------------------------
create table if not exists public.public_presence (
  avatar_id   uuid primary key,
  handle      text not null,
  session_id  uuid not null,
  session_slug text not null,
  spot_id     text not null,
  zone        public.joy_zone not null,
  x           double precision not null,
  y           double precision not null,
  z           double precision not null,
  appearance  jsonb not null default '{}'::jsonb,
  dance       smallint not null default 0,
  is_seed     boolean not null default false,
  expires_at  timestamptz not null,
  updated_at  timestamptz not null default now()
);

create index if not exists public_presence_session_idx
  on public.public_presence (session_id, expires_at);
create index if not exists public_presence_handle_trgm_idx
  on public.public_presence using gin (handle gin_trgm_ops);
create unique index if not exists public_presence_session_handle_uidx
  on public.public_presence (session_id, handle);

-- Sincroniza avatars -> public_presence (sin token ni IP, jamás).
create or replace function public.sync_public_presence()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_spot public.spots%rowtype;
  v_slug text;
begin
  if tg_op = 'DELETE' then
    delete from public.public_presence where avatar_id = old.id;
    return old;
  end if;
  select * into v_spot from public.spots where id = new.spot_id;
  select slug into v_slug from public.sessions where id = new.session_id;
  insert into public.public_presence as p
    (avatar_id, handle, session_id, session_slug, spot_id, zone,
     x, y, z, appearance, dance, is_seed, expires_at, updated_at)
  values
    (new.id, new.handle, new.session_id, v_slug, new.spot_id, v_spot.zone,
     v_spot.x, v_spot.y, v_spot.z, new.appearance, new.dance,
     new.is_seed, new.expires_at, now())
  on conflict (avatar_id) do update set
    handle = excluded.handle, session_id = excluded.session_id,
    session_slug = excluded.session_slug, spot_id = excluded.spot_id,
    zone = excluded.zone, x = excluded.x, y = excluded.y, z = excluded.z,
    appearance = excluded.appearance, dance = excluded.dance,
    is_seed = excluded.is_seed, expires_at = excluded.expires_at,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists avatars_sync_presence on public.avatars;
create trigger avatars_sync_presence
  after insert or update or delete on public.avatars
  for each row execute function public.sync_public_presence();

-- updated_at automático
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists sessions_touch on public.sessions;
create trigger sessions_touch before update on public.sessions
  for each row execute function public.touch_updated_at();
drop trigger if exists avatars_touch on public.avatars;
create trigger avatars_touch before update on public.avatars
  for each row execute function public.touch_updated_at();

commit;
