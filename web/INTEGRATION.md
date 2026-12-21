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
