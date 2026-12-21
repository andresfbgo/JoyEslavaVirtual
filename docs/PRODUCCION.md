# Joy Eslava Virtual — despliegue producción

## Qué queda preparado en el repo

- Supabase: migraciones en `supabase/migrations/` (schema, RLS/seguridad y
  hardening), espejo legible en `backend/001..003*.sql`.
- Edge Functions: `validate-handle` (@, anti-spam, rate-limit IP/fingerprint)
  y `cleanup-presence` (secreto cron), compartido en `_shared/joy.ts`.
- Cliente Realtime con reconexión, polling y fallback offline en
  `web/services/multiplayerSync.js`.
- Carga sintética: `scripts/loadTest300.js` (300 clientes por defecto).
- Carga inicial: `web/main.js` importa Three.js y módulos por etapas con
  pantalla negro/dorado y progreso real; OG/Twitter en `web/index.html`.
- Puente web principal y UTM: `BRIDGE_WEB_SERIA.md`.

## Pasos que requieren cuenta Supabase de Andres

1. Crear proyecto Supabase y región UE.
2. Aplicar migraciones: `supabase link --project-ref <ref>` y
   `supabase db push`, o pegar `backend/001`, `002`, `003` en SQL Editor.
3. Secrets Edge: `JOY_RATE_LIMIT_SALT`, `JOY_CRON_SECRET`,
   `JOY_ALLOWED_ORIGIN=https://<dominio-real>`; Supabase inyecta
   `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` en Edge Functions.
4. Desplegar funciones: `supabase functions deploy validate-handle cleanup-presence`.
5. Programar limpieza cada minuto: pg_cron ya lo intenta la migración 003;
   si no está disponible, cron externo POST a `cleanup-presence` con header
   `x-joy-cron-secret`.
6. Rellenar `web/config.js` con Project URL + anon key pública y URL de
   `validate-handle`. Jamás service_role en navegador/repo.
7. Dominio real: sustituir `joyeslavavirtual.example` en index/config/puente.
8. Prueba carga real:
   `SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/loadTest300.js --clients=300`
   y revisar p95, fallos y rate-limit antes de enlazar Reels.

## Verificación local sin cuenta

- `node --check` en JS nuevos/modificados.
- `node scripts/loadTest300.js --clients=300` en dry-run sin red.
- Tests del repo (`npm test`) cuando la suite concurrente termine.
- SQL/Edge no ejecutados contra Supabase real hasta crear la cuenta.
