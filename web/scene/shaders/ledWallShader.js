// Joy Eslava Virtual — pantalla LED tras la cabina DJ.
// Visuales generativos GLSL por sesión, sin texturas: coste mínimo en móvil.
import * as THREE from 'three';

/** Paletas por sesión: [colorA, colorB, velocidad, patrón]. */
export const LED_SESSIONS = {
  cocoteo:   { a: new THREE.Color(0xff7a18), b: new THREE.Color(0x12d6c3), speed: 1.0, pattern: 0 },
  bellaqueo: { a: new THREE.Color(0xff1744), b: new THREE.Color(0x7c1d5e), speed: 1.5, pattern: 1 },
  latido:    { a: new THREE.Color(0xffb300), b: new THREE.Color(0xff3d7f), speed: 0.8, pattern: 2 },
  beata:     { a: new THREE.Color(0x8e2de2), b: new THREE.Color(0x00e5ff), speed: 1.25, pattern: 3 },
};

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const FRAG = /* glsl */`
precision mediump float;
varying vec2 vUv;
uniform float uTime; uniform vec3 uA; uniform vec3 uB;
uniform float uSpeed; uniform float uPattern; uniform float uBeat;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main() {
  vec2 uv = vUv; vec2 c = uv - 0.5; c.x *= 2.47; // aspecto 12.6x5.1
  float t = uTime * uSpeed;
  float v = 0.0;
  if (uPattern < 0.5) {            // Cocoteo: olas tropicales
    v = noise(uv * 6.0 + vec2(t * 0.6, sin(t + uv.x * 6.28) * 0.4));
    v = smoothstep(0.35, 0.85, v);
  } else if (uPattern < 1.5) {     // Bellaqueo: anillos de neón
    float r = length(c);
    v = 0.5 + 0.5 * sin(r * 34.0 - t * 6.0);
    v *= smoothstep(1.15, 0.15, r);
  } else if (uPattern < 2.5) {     // Latido: latido radial cálido
    float r = length(c);
    float pulse = pow(0.5 + 0.5 * sin(t * 4.2), 3.0);
    v = smoothstep(0.95, 0.0, r) * (0.45 + 0.55 * pulse);
    v += noise(uv * 4.0 - t * 0.3) * 0.25;
  } else {                          // La Beata: rejilla techno
    vec2 g = abs(fract(uv * vec2(18.0, 8.0) + vec2(0.0, t * 0.7)) - 0.5);
    v = smoothstep(0.48, 0.5, max(g.x, g.y));
    v += 0.35 * smoothstep(0.8, 0.0, length(c));
  }
  vec3 col = mix(uB * 0.12, mix(uB, uA, v), clamp(v, 0.0, 1.0));
  col *= 0.85 + 0.45 * uBeat;                 // destello al beat
  col *= 0.92 + 0.08 * sin(uv.y * 320.0);     // scanlines suaves
  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Material LED generativo para la pantalla tras la cabina DJ.
 * @param {string} [session='cocoteo'] cocoteo|bellaqueo|latido|beata
 * @returns {THREE.ShaderMaterial} Material listo para asignar a theatre.ledWall.
 * @throws {Error} Si la sesión no existe.
 */
export function createLedWallMaterial(session = 'cocoteo') {
  const cfg = LED_SESSIONS[session];
  if (!cfg) throw new Error(`ledWallShader: sesión desconocida "${session}"`);
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uTime: { value: 0 }, uBeat: { value: 0 },
      uA: { value: cfg.a.clone() }, uB: { value: cfg.b.clone() },
      uSpeed: { value: cfg.speed }, uPattern: { value: cfg.pattern },
    },
  });
}

/**
 * Cambia la sesión visual sin recrear el material.
 * @param {THREE.ShaderMaterial} material Material de createLedWallMaterial.
 * @param {string} session cocoteo|bellaqueo|latido|beata
 * @throws {Error} Si falta material o la sesión no existe.
 */
export function setLedSession(material, session) {
  if (!material?.uniforms) throw new Error('ledWallShader: material inválido');
  const cfg = LED_SESSIONS[session];
  if (!cfg) throw new Error(`ledWallShader: sesión desconocida "${session}"`);
  material.uniforms.uA.value.copy(cfg.a);
  material.uniforms.uB.value.copy(cfg.b);
  material.uniforms.uSpeed.value = cfg.speed;
  material.uniforms.uPattern.value = cfg.pattern;
}

/**
 * Avanza el tiempo y el pulso de beat.
 * @param {THREE.ShaderMaterial} material Material LED.
 * @param {number} t Tiempo acumulado en segundos.
 * @param {number} [bpm=124] Tempo para el destello.
 */
export function updateLedWall(material, t, bpm = 124) {
  if (!material?.uniforms) return;
  material.uniforms.uTime.value = t;
  const phase = (t * bpm / 60) % 1;
  material.uniforms.uBeat.value = Math.pow(1 - phase, 3);
}
export default createLedWallMaterial;
