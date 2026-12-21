# Auditoría 20 cuellos — Joy Eslava Virtual (2026-12-21)

Archivo por archivo (web, components, scene, services, backend, scripts, tests). Resueltos en 4 bloques de 5, con `node --check` + tests unitarios tras cada bloque.

## Bloque 1 · Rendimiento/UX móvil
1. DPR 2 en móvil → 1.5 en pantallas <700px (`web/main.js`).
2. Render con pestaña oculta → pausa en `document.hidden`.
3. Resize sin debounce → debounce 80ms + `visualViewport`.
4. WebGL context lost sin aviso → mensaje al usuario.
5. Inputs sin límites → maxlength/autocapitalize/enterkeyhint + Enter para entrar/buscar; meta description/OG/theme/referrer.

## Bloque 2 · Seguridad/UX componentes
6. Enlaces Fourvenues configurables sin validar → allowlist `https://site.fourvenues.com/`.
7. Modal sin Escape ni bloqueo de scroll → Escape, overflow hidden y limpieza en destroy.
8. Iframe Spotify sin sandbox → sandbox + listeners con AbortController.
9. Reel: grabaciones concurrentes y tracks sin cerrar → guard + `track.stop()` + limpieza chunks.
10. Story share regeneraba PNG al descargar → reutiliza el mismo Blob.

## Bloque 3 · Memoria/red/despliegue
11. AvatarEditor renderizaba oculto → pausa `document.hidden`.
12. Dispose de materiales array incompleto → dispose de cada material.
13. Presencia REST hasta 900 filas → límite 300.
14. Polling con pestaña oculta → se salta el tick.
15. Sin cabeceras producción → `_headers` y `web/_headers` (nosniff, referrer, permissions, frame).
16. `package.json` main inexistente y sin build/check → `web/main.js`, scripts `check`/`build`.
17. `.gitignore` duplicado → limpio (node_modules, .env, test-results).

## Bloque 4 · UX/accesibilidad
18. Touch targets 42px y zoom iOS al enfocar → 48px y fuente 16px.
19. Safe-area/dvh ausentes → `env(safe-area-inset-bottom)` y `52dvh`.
20. Foco/reduced-motion débiles → `:focus-visible` dorado y `prefers-reduced-motion`.

## Notas honestas
- `web/main.js` importa `../scripts/seedCrowd.js`: servir desde raíz del repo o copiar seed a `web/services/` antes de desplegar solo `web/`.
- 60fps reales dependen del móvil/WebView; presupuesto actual: DPR capado, pausa oculta, instancing y atlas ya existentes.
- SQL no ejecutado contra Postgres real en este entorno.
