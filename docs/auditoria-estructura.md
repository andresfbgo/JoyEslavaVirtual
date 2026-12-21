# Auditoría de estructura — JoyEslavaVirtual

Fecha: 2026-12-21 03:32 CET. Auditoría previa a generar código nuevo:
stack, dependencias, archivos y lógica existente, local y en GitHub
(`andresfbgo/JoyEslavaVirtual`, commit `9cf29ada`). Local y GitHub coinciden.

## Stack real

- JavaScript ES modules puros, **sin build** y **sin `package.json`**.
- Única dependencia: **Three.js 0.160.0 por importmap** (unpkg), declarada
  solo en el ejemplo de `web/INTEGRATION.md`; ningún archivo la fija en código.
- CSS plano con variables (`web/css/viralidad.css`). Sin framework, sin JSX
  (RadioJoyPlayer es JS puro), sin TypeScript, sin tests, sin CI.

## Archivos existentes (14)

| Ruta | Líneas | Qué es |
|---|---:|---|
| `README.md` | 40 | Concepto, estado, reglas duras |
| `CHANGELOG.md` | 9 | Cambios fechados |
| `SECURITY.md` | 7 | Seguridad |
| `.gitignore` | — | Ignorados |
| `docs/plan-tecnico.md` | 37 | Arquitectura y fases |
| `web/INTEGRATION.md` | 132 | Cómo conectar módulos, ejemplo de arranque |
| `web/scene/TheatreGeometry.js` | 147 | Teatro oval, pista, DJ, palcos, reservados |
| `web/scene/AvatarFactory.js` | 147 | Avatares low-poly, halo, 3 bailes, etiqueta `@` |
| `web/scene/SessionLighting.js` | 138 | Iluminación/paleta por sesión |
| `web/scene/CameraDirector.js` | 137 | Cámara orbital, zoom a `@`, modo `?reel=1` |
| `web/components/StoryCardGenerator.js` | 166 | Story canvas 1080×1920, descarga/Web Share |
| `web/components/RadioJoyPlayer.js` | 124 | Radio Joy Spotify plegable por sesión |
| `web/components/ConversionBar.js` | 119 | Fourvenues configurable + WhatsApp |
| `web/css/viralidad.css` | 61 | Variables, animaciones, responsive |

Imports verificados: los 4 módulos de escena importan `three`; los 3
componentes no importan nada (JS puro autocontenido). Todos exportan clase
nombrada + default.

## Lógica de producto: qué hay y qué NO hay en el repo

Honesto, sin fingir archivos:

- **Entrada con `@`: NO está en el repo.** No hay `index.html`, ni `main.js`,
  ni formulario de entrada. Esa lógica vive solo en el prototipo del espacio
  Muse `joy-eslava-virtual`, no exportado a este repo.
- **Editor de avatar (UI): NO está en el repo.** `AvatarFactory` genera el
  modelo 3D editable por parámetros (piel, pelo, outfit, gafas), pero no hay
  pantalla de editor que lo conecte.
- **Selector de sitio (UI): NO está en el repo.** `TheatreGeometry` expone
  zonas/sitios; no hay interfaz que elija pista/reservado/palco.
- **Buscador de `@`: NO está en el repo como UI.** `CameraDirector` sabe hacer
  zoom a un avatar; no hay input de búsqueda ni índice de usuarios.
- **Arranque de la app: NO existe.** `INTEGRATION.md` trae el ejemplo de
  conexión (importmap, canvas, renderer), pero ningún HTML lo ejecuta.
- **Multijugador/persistencia: NO existe.** Avatares de ejemplo en el
  prototipo; sin servidor, sin guardar avatares ni sitios.

## Huecos reales para producción (en orden)

1. `web/index.html` + `web/main.js`: importmap, HUD, arranque y bucle 60 fps.
2. UI de entrada con `@`, editor de avatar, selector de sitio y buscador,
   conectada a `AvatarFactory`/`TheatreGeometry`/`CameraDirector`.
3. CSS de HUD/editor (hoy solo existe `viralidad.css` de componentes).
4. Fijar Three.js con versión e integridad; hoy depende de unpkg en el ejemplo.
5. Multijugador real y persistencia (fase 2, servidor).
6. Tests/CI: inexistentes.

## Reglas para código nuevo

- Respetar rutas y stack: ES modules sin build, `web/scene/`,
  `web/components/`, `web/css/`. No introducir framework sin decisión de Andres.
- No romper APIs existentes: clases y exports actuales se mantienen.
- Joy Eslava, nunca «EnJoy Eslava»; cero precios; no inventar sesiones,
  horarios ni edades.
