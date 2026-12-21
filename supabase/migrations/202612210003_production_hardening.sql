-- Joy Eslava Virtual — 003_production_hardening.sql
-- Ejecutar DESPUÉS de 001_schema.sql y 002_rls_security.sql.
-- Endurecimiento producción: auditoría, límites, índices y limpieza programada.
begin;

create table if not exists public.edge_rate_limit_events (
  id bigint generated always as identity primary key,
  bucket_hash text not null,
  action text not null check (action in ('validate_handle','join','search','cleanup')),
  created_at timestamptz not null default now()
);
create index if not exists edge_rate_limit_bucket_idx
  on public.edge_rate_limit_events(bucket_hash, action, created_at desc);
alter table public.edge_rate_limit_events enable row level security;
revoke all on public.edge_rate_limit_events from anon, authenticated;

create or replace function public.edge_rate_limit(
  p_bucket_hash text, p_action text, p_max integer, p_window_seconds integer
) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  if p_bucket_hash is null or length(p_bucket_hash) < 16
     or p_action not in ('validate_handle','join','search','cleanup')
     or p_max < 1 or p_window_seconds < 1 then
    raise exception 'rate_limit_args_invalid' using errcode='22023';
  end if;
  delete from public.edge_rate_limit_events where created_at < now() - interval '1 day';
  select count(*) into v_count from public.edge_rate_limit_events
   where bucket_hash=p_bucket_hash and action=p_action
     and created_at > now() - make_interval(secs=>p_window_seconds);
  if v_count >= p_max then return false; end if;
  insert into public.edge_rate_limit_events(bucket_hash,action)
  values(p_bucket_hash,p_action);
  return true;
end $$;
revoke all on function public.edge_rate_limit(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.edge_rate_limit(text,text,integer,integer) to service_role;

create or replace function public.validate_handle_edge(p_handle text)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v text;
begin
  v := public.assert_handle_allowed(p_handle);
  return jsonb_build_object('ok',true,'handle',v);
exception when others then
  return jsonb_build_object('ok',false,'error',sqlerrm);
end $$;
revoke all on function public.validate_handle_edge(text) from public, anon, authenticated;
grant execute on function public.validate_handle_edge(text) to service_role;

create or replace function public.cleanup_joy_presence()
returns jsonb language plpgsql security definer set search_path=public as $$
declare v_avatars integer; v_rate integer;
begin
  v_avatars := public.cleanup_expired_avatars();
  delete from public.rate_limit_events where created_at < now() - interval '1 day';
  get diagnostics v_rate = row_count;
  delete from public.edge_rate_limit_events where created_at < now() - interval '1 day';
  return jsonb_build_object('ok',true,'avatars_deleted',v_avatars,'rate_events_deleted',v_rate,'at',now());
end $$;
revoke all on function public.cleanup_joy_presence() from public, anon, authenticated;
grant execute on function public.cleanup_joy_presence() to service_role;

create index if not exists public_presence_session_expires_idx
  on public.public_presence(session_slug, expires_at);
create index if not exists avatars_session_zone_expires_idx
  on public.avatars(session_slug, zone, expires_at);

-- Cron idempotente cuando pg_cron exista; si no, Edge Function programada.
do $$
begin
  if exists(select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    if exists(select 1 from cron.job where jobname='joy-cleanup-presence') then
      perform cron.unschedule('joy-cleanup-presence');
    end if;
    perform cron.schedule('joy-cleanup-presence','* * * * *',
      'select public.cleanup_joy_presence()');
  end if;
exception when others then
  raise notice 'pg_cron no programado (%); usa Edge Function cleanup-presence.',sqlerrm;
end $$;
commit;
