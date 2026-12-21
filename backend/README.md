# Joy Eslava Virtual — backend en tiempo real

## Decisión: Supabase Realtime + Postgres (justificación en 5 líneas)

1. Postgres da el esquema, índices por `@handle`, RLS y RPC atómicas pedidos sin escribir servidor propio.
2. Realtime (Postgres Changes + Presence) cubre 500+ entrando a la vez con un solo canal por sesión y payloads pequeños.
3. La capa gratuita basta para el pico viral inicial; escalar es subir de plan, no reescribir código.
4. Cloudflare Durable Objects daría menor latencia por sala, pero exige Worker, estado propio y más código para persistencia/búsqueda.
5. Despliegue rápido: pegar dos SQL en el editor de Supabase, copiar URL + anon key públicas y la sala ya sincroniza.

## Archivos

| Archivo | Qué contiene |
|---|---|
| `001_schema.sql` | Extensiones, `sessions`, `spots`, `avatars`, `public_presence`, índices, seed de sesiones/sitios, RPC de entrada/movimiento/búsqueda y limpieza |
| `002_rls_security.sql` | RLS, vista pública sin secretos, validación de `@handle`, anti-spam, rate-limit, expiración y publicación Realtime |
| `../web/services/multiplayerSync.js` | Cliente: reconexión, movimiento optimista, buscador con autocompletado y fallback local |
| `../scripts/seedCrowd.js` | 80 avatares semilla con densidad frente a cabina DJ, reservados y palcos |
| `../.env.example` | Solo nombres de variables; ninguna clave real en el repo |

## Despliegue (10 minutos)

1. Crea un proyecto en Supabase (capa gratuita para empezar).
2. SQL Editor → ejecuta `001_schema.sql` y después `002_rls_security.sql`, en ese orden.
3. Project Settings → API: copia `Project URL` y la clave **anon/public** (es pública por diseño; la seguridad la pone RLS).
4. En el cliente, pasa esa configuración a `MultiplayerSync` (ver `web/INTEGRATION.md`). Nunca uses la `service_role` key en el navegador.
5. Opcional, sala llena el día 1: `SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seedCrowd.js --insert --session=bellaqueo` desde tu máquina o CI, jamás desde el cliente.

## Capacidad y picos

- 750 sitios físicos sembrados (600 pista + 54 reservado + 96 palco); cada sesión tiene su propia ocupación.
- Entrada atómica con `pg_advisory_xact_lock` por sesión: dos personas no pueden quedarse el mismo sitio aunque entren 500 a la vez.
- El cliente escucha solo cambios de su sesión (`session_id=eq.…`) y agrupa renders; si Realtime cae, pasa a polling REST cada 5 s y, si tampoco hay red, a multitud local de ejemplo sin romper la escena.
- Presencia efímera: `expires_at` a 90 s con heartbeat cada 30 s; limpieza automática borra avatares caducados y libera sitios.

## Seguridad

- El `@handle` se valida en cliente y servidor (regex Instagram, lista anti-insultos/spam, rate-limit por IP hasheada y por handle).
- La tabla `avatars` no es legible por `anon`: solo se expone `public_presence`, sin token ni IP.
- Mover/salir exige el token de cliente devuelto al entrar (guardado hasheado en servidor).
- Sin precios, sin horarios ni edades inventados; sesiones: Cocoteo FM, BellaqueoLab, Latido Latino y La Beata.
