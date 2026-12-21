// Joy Eslava Virtual — haces volumétricos de focos móviles + reflejo de pista.
// Conos aditivos con caída suave; sin sombras ni postproceso: 60 fps en móvil.
import * as THREE from 'three';

/** Colores de haz por sesión. */
export const BEAM_SESSIONS = {
  cocoteo: 0xffa726, bellaqueo: 0xff2e63, latido: 0xffc94d, beata: 0x9d4dff,
};

const VERT = /* glsl */`
varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalMatrix * normal; vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = /* glsl */`
precision mediump float;
varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
uniform vec3 uColor; uniform float uTime; uniform float uIntensity;
void main() {
  float axial = pow(vUv.y, 1.7);                       // más luz junto al foco
  float fresnel = abs(dot(normalize(vNormal), normalize(vView)));
  float edge = smoothstep(0.0, 0.55, fresnel);          // bordes suaves
  float flicker = 0.9 + 0.1 * sin(uTime * 13.0 + vUv.y * 20.0);
  float a = axial * edge * flicker * uIntensity;
  gl_FragColor = vec4(uColor, a);
}
`;

/**
 * Material de haz volumétrico.
 * @param {string} [session='cocoteo'] cocoteo|bellaqueo|latido|beata
 * @returns {THREE.ShaderMaterial} Material aditivo transparente.
 * @throws {Error} Si la sesión no existe.
 */
export function createBeamMaterial(session = 'cocoteo') {
  const color = BEAM_SESSIONS[session];
  if (color === undefined) throw new Error(`lightBeamShader: sesión desconocida "${session}"`);
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 }, uIntensity: { value: 0.55 },
    },
  });
}

/**
 * Crea un foco móvil: cono de haz pivotando desde su origen.
 * @param {THREE.Vector3} origin Posición del foco.
 * @param {string} [session='cocoteo'] Sesión para el color.
 * @param {number} [length=13] Longitud del haz.
 * @returns {THREE.Group} Grupo con userData.material para animar.
 */
export function createMovingBeam(origin, session = 'cocoteo', length = 13) {
  if (!origin?.isVector3) throw new Error('lightBeamShader: origin debe ser Vector3');
  const material = createBeamMaterial(session);
  const geo = new THREE.ConeGeometry(2.6, length, 20, 1, true);
  geo.translate(0, -length / 2, 0); // ápice en el origen, abre hacia abajo
  const cone = new THREE.Mesh(geo, material);
  cone.rotation.x = Math.PI; // cono invertido: ápice arriba
  const pivot = new THREE.Group();
  pivot.position.copy(origin); pivot.add(cone);
  pivot.userData.material = material;
  return pivot;
}

/**
 * Anima barrido de focos sincronizado con la sesión.
 * @param {THREE.Group[]} beams Focos de createMovingBeam.
 * @param {number} t Tiempo acumulado en segundos.
 * @param {number} [speed=0.7] Velocidad de barrido.
 */
export function updateBeams(beams, t, speed = 0.7) {
  if (!Array.isArray(beams)) return;
  beams.forEach((beam, i) => {
    const phase = i * 1.7;
    beam.rotation.z = Math.sin(t * speed + phase) * 0.55;
    beam.rotation.x = Math.cos(t * speed * 0.8 + phase) * 0.35;
    if (beam.userData.material) beam.userData.material.uniforms.uTime.value = t + phase;
  });
}

/**
 * Cambia el color de todos los haces al cambiar de sesión.
 * @param {THREE.Group[]} beams Focos.
 * @param {string} session cocoteo|bellaqueo|latido|beata
 * @throws {Error} Si la sesión no existe.
 */
export function setBeamSession(beams, session) {
  const color = BEAM_SESSIONS[session];
  if (color === undefined) throw new Error(`lightBeamShader: sesión desconocida "${session}"`);
  (beams || []).forEach(b => b.userData.material?.uniforms.uColor.value.set(color));
}

/**
 * Reflejo sutil de pista: disco oval aditivo con brillo radial animado.
 * @param {string} [session='cocoteo'] Sesión para el tinte.
 * @returns {THREE.Mesh} Malla para colocar sobre la pista (y=0.08).
 */
export function createFloorReflection(session = 'cocoteo') {
  const color = BEAM_SESSIONS[session];
  if (color === undefined) throw new Error(`lightBeamShader: sesión desconocida "${session}"`);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `precision mediump float; varying vec2 vUv;
      uniform vec3 uColor; uniform float uTime;
      void main(){ vec2 c=vUv-0.5; float r=length(c)*2.0;
        float rings=0.5+0.5*sin(r*26.0-uTime*3.0);
        float a=smoothstep(1.0,0.15,r)*(0.05+0.07*rings);
        gl_FragColor=vec4(uColor,a); }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(11.4, 48), material);
  mesh.rotation.x = -Math.PI / 2; mesh.scale.set(1, 0.68, 1);
  mesh.position.set(0, 0.08, 2); mesh.name = 'floorReflection';
  return mesh;
}

/** @param {THREE.Mesh} mesh Reflejo de createFloorReflection. @param {number} t Segundos. */
export function updateFloorReflection(mesh, t) {
  if (mesh?.material?.uniforms) mesh.material.uniforms.uTime.value = t;
}

/**
 * Libera geometrías y materiales de haces/reflejo.
 * @param {THREE.Object3D[]} objects Objetos a liberar.
 */
export function disposeBeams(objects) {
  (objects || []).forEach(o => o?.traverse?.(n => {
    n.geometry?.dispose?.(); n.material?.dispose?.();
  }));
}
export default createMovingBeam;
