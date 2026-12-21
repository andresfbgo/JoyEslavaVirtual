# Changelog — Joy Eslava Virtual

## 2026-12-21 — Preparación producción
- Supabase: migración 003 hardening, Edge Functions validate-handle/cleanup-presence y config.
- Carga sintética 300 clientes, lazy loading Three/módulos con progreso, OG/Twitter.
- BRIDGE_WEB_SERIA.md con snippet, botón flotante y UTM Reels→Fourvenues/WhatsApp.

## 2026-12-21 (avatares 150 @ 60 fps)
- AvatarFactory reescrito con InstancedMesh/batching: 6 peinados, 6 outfits, 4 gafas, 6 pieles, 5 bailes procedurales con fases aleatorias, etiquetas @ en atlas Canvas único con ordenación anti-solape y haz vertical dorado del usuario. 150 avatares ≈ 26 draw calls.
- Nuevo editor de avatar (AvatarEditor + CSS): rotación táctil 360º, zoom contextual cara/cuerpo y botón «Aleatorio con estilo».
## 2026-12-21 03:20 CET

- Idea de Andres: Joy Eslava virtual, entrar con tu @ de Instagram, avatar editable visible para todos, sitio en pista o reservado y radio 00:00–06:00 por si un día faltas.
- Referencia: Tu Estadio (@tu.deporte.1, 112 mil seguidores), estadio low-poly con @ en cada asiento y reels IA.
- Prototipo creado en Muse (`joy-eslava-virtual`): @, editor de avatar, pista/reservado/palco, sala con 40 avatares de ejemplo con @, buscador, sesiones y Radio Joy Spotify. Flujo verificado en móvil.
- En curso: sala 3D low-poly real con Three.js y avatares 3D facetados bailando.
- Repo local serio preparado (README, plan técnico, SECURITY, .gitignore) listo para subir cuando Andres cree **JoyEslavaVirtual** en GitHub; la integración no puede crear repos (403).

## 2026-12-21 — Backend multijugador

- Elegido Supabase Realtime + Postgres (justificación en `backend/README.md`).
- `backend/001_schema.sql`: sessions/spots/avatars/public_presence, 750 sitios, índices por @.
- `backend/002_rls_security.sql`: RLS, validación @, anti-spam, rate-limit, expiración, RPC atómicas.
- `web/services/multiplayerSync.js`: reconexión, movimiento optimista, buscador, fallback local.
- `scripts/seedCrowd.js`: 80 avatares semilla (52 pista frente a DJ, 16 reservado, 12 palco).

## 2026-12-21 · Auditoría 20 cuellos
- Rendimiento móvil, seguridad de enlaces/iframe/modal, memoria, red y accesibilidad corregidos en 4 bloques verificados. Ver docs/AUDITORIA-20-CUELLOS-21DIC.md

## 2026-12-21 — Producción
- vercel.json CSP Spotify/Supabase, CI GitHub, bundle manualChunks three/story, bridge-web-seria UTM, README arquitectura final. Build y unit en verde.
