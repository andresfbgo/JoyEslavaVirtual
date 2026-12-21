/**
 * Joy Eslava Virtual — iluminación por sesión.
 * Paletas suaves con transición, niebla, focos móviles y confeti ligero.
 * Sin sombras dinámicas: pensado para 60 fps en WebView móvil.
 */
import * as THREE from 'three';
import { createMovingBeam, createFloorReflection, updateBeams, updateFloorReflection, disposeBeams, BEAM_SESSIONS } from './shaders/lightBeamShader.js';

/** Paletas por sesión verificada de Joy Eslava. */
export const SESSIONS = {
  cocoteo:    { name: 'Cocoteo FM',    fog: 0x0d1a12, ambient: 0xffe0b3, beamA: 0x2ee6a8, beamB: 0xffd166, ring: 0x2ee6a8, intensity: 1.0 },
  bellaqueo:  { name: 'BellaqueoLab',  fog: 0x1a0508, ambient: 0xffc4c4, beamA: 0xff2e4d, beamB: 0xff8a3d, ring: 0xff2e4d, intensity: 1.15 },
  latido:     { name: 'Latido Latino', fog: 0x140a1e, ambient: 0xffe6c7, beamA: 0xffb03d, beamB: 0xff4dd2, ring: 0xffb03d, intensity: 1.05 },
  beata:      { name: 'La Beata',      fog: 0x0a0618, ambient: 0xd6ccff, beamA: 0x8a5cff, beamB: 0x3dd6ff, ring: 0x8a5cff, intensity: 1.1 },
};

export class SessionLighting {
  /**
   * @param {THREE.Scene} scene Escena destino.
   * @throws {Error} Si no se pasa una escena válida.
   */
  constructor(scene, session = 'bellaqueo') {
    if (!BEAM_SESSIONS[session]) throw new Error(`SessionLighting: sesión desconocida "${session}"`);
    this.sessionKey = session;
    if (!scene || typeof scene.add !== 'function') throw new Error('SessionLighting: escena no válida');
    this.scene = scene;
    this.current = SESSIONS[session];
    this.target = SESSIONS[session];
    this.blend = 1;
    scene.fog = new THREE.FogExp2(this.current.fog, 0.012);
    this.ambient = new THREE.AmbientLight(this.current.ambient, 0.85);
    this.key = new THREE.DirectionalLight(0xfff2d8, 0.7);
    this.key.position.set(6, 14, 8);
    scene.add(this.ambient, this.key);
    this.beams = [];
    for (let i = 0; i < 4; i++) {
      const origin = new THREE.Vector3(-9 + i * 6, 10.5, -10);
      const beam = createMovingBeam(origin, session, 15);
      beam.rotation.x = 0.5;
      scene.add(beam);
      this.beams.push(beam);
      const spot = new THREE.SpotLight(i % 2 ? this.current.beamB : this.current.beamA, 55, 42, 0.42, 0.65, 1.4);
      spot.position.copy(origin);
      spot.target.position.set(0, 0, 3);
      scene.add(spot, spot.target);
      beam.userData.spot = spot;
    }
    this.floorReflection = createFloorReflection(session);
    scene.add(this.floorReflection);
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(12.4, 0.09, 6, 72),
      new THREE.MeshBasicMaterial({ color: this.current.ring }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.scale.set(1, 0.68, 1);
    this.ring.position.set(0, 0.12, 2);
    scene.add(this.ring);
    // Confeti: Points único, caída en GPU vía posición actualizada por frame
    const N = 420;
    this.confettiPos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      this.confettiPos[i * 3] = (Math.random() - 0.5) * 24;
      this.confettiPos[i * 3 + 1] = Math.random() * 11;
      this.confettiPos[i * 3 + 2] = 2 + (Math.random() - 0.5) * 16;
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.BufferAttribute(this.confettiPos, 3));
    this.confetti = new THREE.Points(cg, new THREE.PointsMaterial({
      color: 0xe8c97a, size: 0.14, transparent: true, opacity: 0.85, depthWrite: false }));
    scene.add(this.confetti);
    this._c1 = new THREE.Color(); this._c2 = new THREE.Color();
  }
  /**
   * Cambia de sesión con transición suave de paleta.
   * @param {string} key cocoteo | bellaqueo | latido | beata
   * @returns {string} Nombre visible de la sesión.
   * @throws {Error} Si la sesión no existe.
   */
  setSession(key) {
    const next = SESSIONS[key];
    if (!next) throw new Error(`SessionLighting: sesión desconocida "${key}"`);
    this.sessionKey = key;
    this.current = this.#snapshot();
    this.target = next;
    this.blend = 0;
    return next.name;
  }
  /** @returns {object} Paleta actual interpolada como objeto plano. */
  #snapshot() {
    return {
      name: this.target.name, intensity: this.target.intensity,
      fog: this.scene.fog.color.getHex(), ambient: this.ambient.color.getHex(),
      beamA: this.beams[0].userData.material.uniforms.uColor.value.getHex(), beamB: this.beams[1].userData.material.uniforms.uColor.value.getHex(),
      ring: this.ring.material.color.getHex(),
    };
  }
  /**
   * Avanza focos, confeti y transición de paleta.
   * @param {number} t Tiempo acumulado en segundos.
   * @param {number} dt Delta en segundos (se limita para evitar saltos).
   */
  update(t, dt) {
    const step = Math.min(Math.max(dt || 0.016, 0), 0.05);
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + step / 1.6);
      const k = this.blend * this.blend * (3 - 2 * this.blend);
      const mix = (a, b, out) => out.setHex(a).lerp(this._c2.setHex(b), k);
      mix(this.current.fog, this.target.fog, this.scene.fog.color);
      mix(this.current.ambient, this.target.ambient, this.ambient.color);
      mix(this.current.ring, this.target.ring, this.ring.material.color);
      this.beams.forEach((beam, i) => {
        mix(i % 2 ? this.current.beamB : this.current.beamA,
            i % 2 ? this.target.beamB : this.target.beamA, beam.userData.material.uniforms.uColor.value);
        beam.userData.spot.color.copy(beam.userData.material.uniforms.uColor.value);
      });
      mix(this.current.beamA, this.target.beamA, this.floorReflection.material.uniforms.uColor.value);
    }
    updateBeams(this.beams, t, 0.7);
    updateFloorReflection(this.floorReflection, t);
    this.beams.forEach((beam, i) => {
      const sway = Math.sin(t * 0.7 + i * 1.7);
      beam.userData.spot.target.position.set(sway * 8, 0, 2 + Math.cos(t * 0.5 + i * 2) * 5);
      beam.userData.material.uniforms.uIntensity.value = 0.45 + Math.abs(Math.sin(t * 2.2 + i)) * 0.25;
    });
    const pos = this.confettiPos;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 1] -= step * (0.55 + (i % 7) * 0.06);
      pos[i] += Math.sin(t * 2 + i) * step * 0.35;
      if (pos[i + 1] < 0.1) pos[i + 1] = 10.5;
    }
    this.confetti.geometry.attributes.position.needsUpdate = true;
  }
  /** Libera geometrías y materiales creados por el módulo. */
  dispose() {
    disposeBeams([...this.beams, this.floorReflection]);
    this.ring.geometry.dispose(); this.ring.material.dispose();
    this.confetti.geometry.dispose(); this.confetti.material.dispose();
    this.beams.forEach(b => { const sp=b.userData.spot; if(sp){sp.target?.removeFromParent();sp.removeFromParent();sp.dispose?.();} b.removeFromParent(); });
    [this.ambient,this.key,this.ring,this.confetti,this.floorReflection].forEach(o=>o?.removeFromParent());
    if (this.scene) this.scene.fog = null;
  }
}
export default SessionLighting;
