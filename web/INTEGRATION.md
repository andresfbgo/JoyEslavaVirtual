# Joy Eslava Virtual — integración de la escena 3D

Módulos de producción en `web/scene/`, sin placeholders. Three.js por
importmap (sin build) para cargar rápido en el WebView de Instagram.

## Archivos

| Archivo | Qué hace |
|---|---|
| `scene/TheatreGeometry.js` | Teatro oval negro/dorado: pista, escenario, cabina DJ, palcos en 2 alturas, 9 reservados con mesa/sofá/botella, sitios por zona |
| `scene/AvatarFactory.js` | Avatares low-poly editables (piel, pelo, outfit, gafas), halo dorado del usuario, 3 bailes desfasados, etiqueta `@usuario` en sprite |
| `scene/SessionLighting.js` | Niebla, focos móviles, confeti y paleta por sesión con transición suave |
| `scene/CameraDirector.js` | Cámara orbital táctil/pinch, zoom a un `@`, vistas y modo Reel `?reel=1` |

## Conexión mínima

```html
<script type="importmap">
{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js"}}
</script>
<canvas id="joy3d"></canvas>
```

```js
import * as THREE from 'three';
import { TheatreGeometry } from './scene/TheatreGeometry.js';
import { AvatarFactory } from './scene/AvatarFactory.js';
import { SessionLighting } from './scene/SessionLighting.js';
import { CameraDirector } from './scene/CameraDirector.js';

const canvas = document.getElementById('joy3d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // clave 60 fps móvil
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07060a);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 120);

const theatre = new TheatreGeometry();
scene.add(theatre.group);
const lighting = new SessionLighting(scene);
const factory = new AvatarFactory();
const director = new CameraDirector(camera, canvas);

// Tu avatar (halo dorado) en reservado
const me = factory.create({ username: 'andresfbgo', isUser: true, glasses: true, dance: 0 });
me.root.position.copy(theatre.spotFor('reservado', 4));
scene.add(me.root);

// Gente de ejemplo en pista/palcos (sustituir por datos reales del servidor)
for (let i = 0; i < 40; i++) {
  const a = factory.create({ username: 'invitado' + i, skin: i % 5, hairColor: i % 6,
    outfitColor: i % 7, dance: i % 3, glasses: i % 4 === 0 });
  a.root.position.copy(theatre.spotFor(i % 5 === 0 ? 'palco' : 'pista', i * 2));
  a.root.rotation.y = Math.PI + (i % 7) * 0.2;
  scene.add(a.root);
}

// Editar tu avatar en vivo
me.setOptions({ hairType: 'largo', outfit: 'vestido', outfitColor: 3 });

// Cambiar sesión: cocoteo | bellaqueo | latido | beata
lighting.setSession('bellaqueo');

// Buscar un @ y volar hasta él
const found = factory.find('@invitado7');
if (found) director.focusOn(found.root.position);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  director.resize(innerWidth, innerHeight);
}
addEventListener('resize', resize); resize();

let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = (now - last) / 1000; last = now;
  const t = now / 1000;
  theatre.update(t);
  factory.update(t);
  lighting.update(t, dt);
  director.update(t, dt);
  renderer.render(scene, camera);
});
```

## Modo Reel

Abre la página con `?reel=1`: se añade la clase `reel-mode` al `body`
(oculta el HUD con CSS: `body.reel-mode .hud{display:none}`), la cámara
fuerza encuadre 9:16 y ejecuta 4 planos de 4 s en bucle: barrido de
pista, subida a palcos, primer plano de cabina DJ y órbita general.
Graba la pantalla en vertical y ya tienes el Reel.

## Rendimiento (60 fps WebView)

- `setPixelRatio(min(devicePixelRatio, 2))`, sin sombras dinámicas.
- Geometrías/materiales compartidos e `InstancedMesh` en columnas.
- Etiquetas `@` como sprite de canvas: cero DOM por frame.
- Confeti en un único `Points`; focos con conos aditivos baratos.
- Pausa el bucle con `document.visibilitychange` si la pestaña se oculta.

## Reglas

Joy Eslava, nunca «EnJoy Eslava» en piezas propias. Cero precios de
entradas/mesas. No inventar horarios ni edades. Sesiones: Cocoteo FM,
BellaqueoLab, Latido Latino y La Beata.

## Viralidad, audio y conversión

| Archivo | Qué hace |
|---|---|
| `components/StoryCardGenerator.js` | Story 1080x1920 desde el render Three.js, descarga y Web Share |
| `components/RadioJoyPlayer.js` | Radio Joy 00:00–06:00 plegable, embeds finos Spotify por sesión |
| `components/ConversionBar.js` | Entradas Fourvenues configurables + mesas WhatsApp 658 275 490 |
| `css/viralidad.css` | Variables, animaciones finas y responsive móvil |

```html
<link rel="stylesheet" href="./css/viralidad.css">
<div id="radio"></div><div id="conversion"></div><div id="story"></div>
<script type="module">
import { StoryCardGenerator } from './components/StoryCardGenerator.js';
import { RadioJoyPlayer } from './components/RadioJoyPlayer.js';
import { ConversionBar } from './components/ConversionBar.js';
const radio = new RadioJoyPlayer(document.querySelector('#radio'), { session: 'BellaqueoLab' });
const conversion = new ConversionBar(document.querySelector('#conversion'));
const story = new StoryCardGenerator({ renderer });
story.mountButtons(document.querySelector('#story'),
  () => ({ username, zone, session }));
// Al cambiar sesión/zona en la sala:
radio.setSession(session); conversion.update({ session, zone });
</script>
```

## Backend multijugador (Supabase Realtime + Postgres)

Decisión y despliegue en `../backend/README.md`; SQL en
`../backend/001_schema.sql` y `../backend/002_rls_security.sql`.

```js
import { MultiplayerSync } from './services/multiplayerSync.js';

const sync = new MultiplayerSync({
  supabaseUrl: 'https://TU-PROYECTO.supabase.co',   // pública
  supabaseAnonKey: 'TU_ANON_KEY_PUBLICA',           // pública; RLS protege
  sessionSlug: 'bellaqueo',
});
sync.addEventListener('presence', (e) => renderAvatars(e.detail.rows));
sync.addEventListener('status', (e) => setHud(e.detail.status));
await sync.subscribe();
await sync.join({ handle: '@tuusuario', zone: 'pista', appearance, dance: 0 });
await sync.move('reservado');            // optimista, con rollback
const hits = await sync.search('mar');   // autocompletado por @
addEventListener('pagehide', () => sync.close());
```

Sin configuración o sin red, `MultiplayerSync` entra en fallback local con
la multitud semilla de `../scripts/seedCrowd.js` (80 avatares) y la escena
no se rompe. La `service_role` key solo se usa en servidor para sembrar:
`node scripts/seedCrowd.js --insert --session=bellaqueo`.

## Shaders premium (2026-12-21)
- `scene/shaders/ledWallShader.js`: `theatre.ledWall.material = createLedWallMaterial('bellaqueo')`; en el loop `updateLedWall(mat, t, bpm)`; al cambiar sesión `setLedSession(mat, session)`.
- `scene/shaders/lightBeamShader.js`: `createMovingBeam(new THREE.Vector3(-6,9.5,-8), session)` ×4, `updateBeams(beams, t)`, `setBeamSession(beams, session)`; reflejo `createFloorReflection(session)` + `updateFloorReflection(mesh, t)`; liberar con `disposeBeams([...beams, reflection])`.
- TheatreGeometry premium: capiteles, molduras, escaleras laterales, balaustres instanciados, cubiteras con hielo y cordones de terciopelo en reservados; `theatre.ledWall` es el plano de pantalla.

## Motor viral: Director de Reels
`components/ReelDirector.js`: `new ReelDirector({renderer, cameraDirector, onSession, findHandle})`; llamar `reelDirector.update(t)` cada frame. Activación `?reel=1` o tecla R, canvas bloqueado 1080x1920, 6 coreografías y grabación 10/15 s con captureStream+MediaRecorder. Story anti-CORS: captura en el mismo frame; si el canvas queda tainted, tarjeta sin captura.

## Avatares instanciados 150 @ 60 fps + editor (2026-12-21)
- `scene/AvatarFactory.js` reescrito: InstancedMesh por pieza/variante
  (6 peinados, 6 outfits, 4 gafas, 6 pieles), 5 bailes procedurales con
  fase/tempo aleatorios, etiquetas `@` en 1 atlas Canvas con shader
  billboard y ordenación anti-solape, halo + haz vertical dorado del
  usuario. 150 avatares ≈ 26 draw calls y 1 textura de etiquetas
  (verificado con stub: 0,18 ms/frame de CPU en poses).
- Uso: `const factory = new AvatarFactory(scene);` (añade su grupo solo;
  ya NO se hace `scene.add(avatar.root)`, root solo guarda posición).
  `factory.update(t, camera)` pasando la cámara ordena las etiquetas.
  `factory.stats()` devuelve avatares/drawCalls para consola.
- Editor: `components/AvatarEditor.js` + `css/avatar-editor.css`.
  ```js
  import { AvatarEditor } from './components/AvatarEditor.js';
  const editor = new AvatarEditor(document.querySelector('#editor'), {
    initial: { username: 'andresfbgo', isUser: true },
    onChange: (opts) => me.setOptions(opts),
  });
  ```
  Rotación táctil 360º, zoom a cara al editar pelo/gafas/piel, a cuerpo
  al editar outfit, botón «Aleatorio con estilo» (`randomStylishOptions`
  también exportado desde AvatarFactory para la multitud semilla).
