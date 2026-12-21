# Plan técnico — Joy Eslava Virtual

## 1. Cliente (web, móvil primero)

- **Three.js** para la sala 3D low-poly: teatro oval, escenario, cabina DJ, pista, reservados y palcos laterales, mesas.
- **Avatares 3D facetados** generados por código (cuerpo, cabeza, pelo, outfit, gafas), animación de baile procedural al ritmo de la sesión. Sin modelos externos pesados: geometrías simples con sombreado plano, como la referencia de Tu Estadio.
- **Etiquetas @** sobre cada avatar (sprites/texto), tu avatar destacado en dorado, buscador de @ que centra la cámara.
- **Editor de avatar** con vista previa en vivo: piel, pelo/color, outfit/color, gafas.
- **Elección de sitio:** pista, reservado o palco; mover tu avatar entre zonas.
- **Sesiones y radio:** Cocoteo FM, BellaqueoLab, Latido Latino, La Beata; luces por sesión y Radio Joy 00:00–06:00 con embeds oficiales finos de Spotify (IDs reales de la web V1).
- Rendimiento móvil: pocos polígonos, instancing para avatares de ejemplo, límite de FPS adaptativo.

## 2. Multijugador (fase 2, necesita servidor)

- Servidor de presencia en tiempo real (WebSocket): quién está dentro, su @, avatar y sitio.
- Persistencia: avatar y sitio guardados por @ para que al volver sigas en tu sitio.
- Moderación: @ solo texto validado, sin datos personales; expulsión/baneo por @; límites de mensajes.
- Sin login real de Instagram en v1: el @ se escribe a mano (como Tu Estadio). Verificación de propiedad solo si se monetiza.

## 3. Datos

- Sesiones, horarios y fichas Fourvenues verificados (agenda de la web V1, domingos incluidos; no inventar fechas).
- Canciones por estación verificadas en feeds (La Beata: Masud, Taka Ta, Mirror, AYE AYA; BellaqueoLab: Siente el Boom, Pa' que retozen, Como Antes; Latido Latino: BbY WOW, La Mudanza; Cocoteo FM: Todo de Ti; La Ola sin tema asignado).
- Sin precios de entradas/mesas en cliente ni en datos.

## 4. Seguridad

- Escape de texto en @ y cualquier entrada (anti-XSS); validación estricta de formato de @.
- Enlaces externos con `noopener noreferrer`; embeds solo de Spotify con ID validado por patrón.
- Sin cookies ni rastreadores; cabeceras CSP y caché como en JoyEslavaWEB-SERIA (`web/_headers`).
- Claves nunca en el repo ni en el chat.

## 5. Lanzamiento

- Reels estilo Tu Estadio: «¿Estás tú en la pista?», «¿Qué sesión llena antes?», «Busca tu @ en el reservado».
- Enlace en bio de @joyeslavareservas; historia el día de cada sesión con sticker a su ficha.
- Métrica clave: entradas anticipadas desde la sala virtual.
