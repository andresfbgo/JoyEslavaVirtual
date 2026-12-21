# Joy Eslava Virtual

Sala virtual de **Joy Eslava (Teatro Eslava, C/ Arenal 11, Madrid)**: entras con tu @ de Instagram, creas y editas tu avatar, eliges tu sitio en pista o reservado/palco, todo el mundo te ve dentro y suena la sesión del día con radio de **00:00 a 06:00** para quien falte esa noche.

Inspiración: el estadio virtual low-poly de Tu Estadio (@tu.deporte.1), adaptado a discoteca: en vez de grada, pista y reservados; en vez de asiento, tu sitio en la sala con tu @ visible.

## Concepto

- **Identidad:** entras con tu nombre de Instagram (@). Tu avatar lleva tu @ encima, visible para todos, como en la grada de Tu Estadio.
- **Avatar editable:** piel, pelo y color, outfit y color, gafas. Vista previa en vivo; el modelo 3D cambia al instante.
- **Tu sitio:** pista, reservado o palco. Tu avatar queda destacado en dorado y es buscable por @.
- **Sala:** teatro oval con escenario, cabina DJ, palcos laterales y mesas. Avatares bailando con su @.
- **Sesiones:** Cocoteo FM, BellaqueoLab, Latido Latino y La Beata cambian luces y música.
- **Radio Joy 00:00–06:00:** la música de la sesión que toque, con reproductor fino de Spotify, para que si un día faltas no falte la música.
- **Comercial sin precios:** botones a entradas anticipadas (Fourvenues, ficha de cada noche) y mesas por WhatsApp 658 275 490. Nunca precios de entradas ni mesas en la web.

## Estado (2026-12-21)

- Prototipo en Muse: espacio `joy-eslava-virtual`. Flujo probado: entrar con @, editar avatar, elegir reservado, entrar en sala y buscar un @.
- En curso: sala **3D low-poly real** (Three.js), avatares 3D facetados bailando.
- Pendiente: multijugador real (servidor), persistencia de avatares/sitios, reels de lanzamiento estilo «¿Estás tú en la pista?».

## Reglas duras

- La discoteca es **Joy Eslava**, nunca el nombre prohibido en piezas propias.
- Sin precios de entradas/mesas ni importes. Entradas a la ficha Fourvenues de cada noche; Nochevieja principal O5OS.
- No inventar sesiones, horarios, edad mínima ni datos: solo lo verificado.
- Diseño fino y elegante: oscuro, dorado, romano en títulos. Nada de plantilla genérica.

## Estructura del repo

- `README.md` — este archivo.
- `CHANGELOG.md` — cambios fechados.
- `docs/plan-tecnico.md` — arquitectura Three.js, multijugador, datos y seguridad.
- `web/` — código web cuando se exporte/reconstruya el prototipo.
- `SECURITY.md`, `.gitignore`.

## Para subir a GitHub

La integración de Muse no tiene permiso para crear repositorios (403). Andres crea el repo privado **JoyEslavaVirtual** en GitHub y selecciona el acceso; entonces se sube esta estructura completa y se verifica.

## Arquitectura final / producción
- Vite (`web/` raíz, `dist/` salida), Three.js en chunk propio, StoryCardGenerator lazy en chunk `story`, pantalla de carga negro/dorado con progreso.
- `vercel.json`: CSP compatible Spotify/Supabase + cabeceras de seguridad y caché inmutable de assets.
- CI `.github/workflows/ci.yml`: build + unit + auditoría reglas + Playwright en cada push.
- Backend Supabase en `backend/` + `supabase/`; cliente realtime con fallback offline y semilla.
- `bridge-web-seria/`: widget para JoyEslavaWEB-SERIA con propagación UTM hasta Fourvenues/WhatsApp.
- Tamaños build 2026-12-21: three 667,46 kB (gzip 172,25), index 8,11, AvatarFactory 13,20, story 4,24 kB.
