/**
 * Joy Eslava Virtual — cámara orbital táctil, zoom a un @ y modo Reel.
 * Modo oculto ?reel=1: oculta HUD (clase en body), encuadre 9:16 y
 * 4 planos cinematográficos automáticos en bucle para grabar Reels.
 */
import * as THREE from 'three';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = k => k * k * (3 - 2 * k);

export class CameraDirector {
  /**
   * @param {THREE.PerspectiveCamera} camera Cámara de la escena.
   * @param {HTMLElement} domElement Canvas o contenedor de gestos.
   * @throws {Error} Si faltan cámara o elemento DOM.
   */
  constructor(camera, domElement) {
    if (!camera || !domElement) throw new Error('CameraDirector: faltan cámara o DOM');
    this.camera = camera;
    this.dom = domElement;
    this.target = new THREE.Vector3(0, 1.6, 0);
    this.goalTarget = this.target.clone();
    this.theta = 0.0; this.phi = 1.02; this.radius = 30;
    this.goalTheta = 0; this.goalPhi = 1.02; this.goalRadius = 30;
    this.reel = new URLSearchParams(location.search).get('reel') === '1';
    this.reelStart = performance.now() / 1000;
    if (this.reel) document.body.classList.add('reel-mode');
    this._abort = new AbortController();
    this.#bindGestures();
  }
  /** Enlaza arrastre (1 dedo), pinch (2 dedos) y rueda. */
  #bindGestures() {
    const sig = { signal: this._abort.signal };
    const pointers = new Map();
    let lastPinch = 0;
    this.dom.style.touchAction = 'none';
    this.dom.addEventListener('pointerdown', e => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.dom.setPointerCapture?.(e.pointerId);
    }, sig);
    this.dom.addEventListener('pointermove', e => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        this.goalTheta -= (e.clientX - prev.x) * 0.005;
        this.goalPhi = clamp(this.goalPhi - (e.clientY - prev.y) * 0.004, 0.35, 1.42);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (lastPinch) this.goalRadius = clamp(this.goalRadius * (lastPinch / d), 9, 42);
        lastPinch = d;
      }
    }, sig);
    const end = e => { pointers.delete(e.pointerId); if (pointers.size < 2) lastPinch = 0; };
    this.dom.addEventListener('pointerup', end, sig);
    this.dom.addEventListener('pointercancel', end, sig);
    this.dom.addEventListener('wheel', e => {
      e.preventDefault();
      this.goalRadius = clamp(this.goalRadius + Math.sign(e.deltaY) * 2.2, 9, 42);
    }, { passive: false, signal: this._abort.signal });
  }
  /**
   * Vuela hasta un avatar u objeto (zoom al buscar un @).
   * @param {THREE.Vector3} position Posición destino.
   * @param {number} [radius=11] Distancia final de cámara.
   * @throws {Error} Si la posición no es válida.
   */
  focusOn(position, radius = 11) {
    if (!position || typeof position.x !== 'number') throw new Error('CameraDirector.focusOn: posición no válida');
    this.goalTarget.set(position.x, (position.y || 0) + 1.5, position.z);
    this.goalRadius = clamp(radius, 8, 42);
    this.goalPhi = 1.08;
  }
  /** Vista general de la sala. */
  overview() {
    this.goalTarget.set(0, 1.6, 0);
    this.goalTheta = 0; this.goalPhi = 1.02; this.goalRadius = 30;
  }
  /** Vista cenital (buscarse en la sala). */
  topDown() {
    this.goalTarget.set(0, 0, 1);
    this.goalPhi = 0.32; this.goalRadius = 34;
  }
  /**
   * Ajusta aspecto; en modo Reel fuerza encuadre vertical 9:16.
   * @param {number} width Ancho del contenedor.
   * @param {number} height Alto del contenedor.
   */
  resize(width, height) {
    if (!width || !height) return;
    this.camera.aspect = this.reel ? 9 / 16 : width / height;
    this.camera.fov = this.reel ? 58 : 50;
    this.camera.updateProjectionMatrix();
  }
  /**
   * Planos Reel: 4 tomas de 4 s en bucle (16 s).
   * @param {number} t Tiempo acumulado en segundos.
   */
  #reelShot(t) {
    const cycle = (t - this.reelStart) % 16;
    const shot = Math.floor(cycle / 4);
    const k = ease((cycle % 4) / 4);
    const lerp = (a, b) => a + (b - a) * k;
    if (shot === 0) {          // barrido pista
      this.goalTarget.set(lerp(-7, 7), 1.4, 3);
      this.goalTheta = lerp(-0.5, 0.5); this.goalPhi = 1.18; this.goalRadius = 17;
    } else if (shot === 1) {   // subida a palcos
      this.goalTarget.set(0, lerp(1.5, 5.5), 0);
      this.goalTheta = lerp(0.6, 1.25); this.goalPhi = lerp(1.1, 0.85); this.goalRadius = 24;
    } else if (shot === 2) {   // primer plano cabina DJ
      this.goalTarget.set(0, 2.6, -11);
      this.goalTheta = lerp(-0.25, 0.25); this.goalPhi = 1.22; this.goalRadius = lerp(18, 11);
    } else {                    // órbita general
      this.goalTarget.set(0, 1.8, 0);
      this.goalTheta = lerp(0, Math.PI * 1.5); this.goalPhi = 0.92; this.goalRadius = 29;
    }
  }
  /**
   * Actualiza cámara con suavizado exponencial (sin saltos).
   * @param {number} t Tiempo acumulado en segundos.
   * @param {number} dt Delta en segundos.
   */
  update(t, dt) {
    if (this.reel) this.#reelShot(t);
    const k = 1 - Math.exp(-Math.min(dt || 0.016, 0.05) * 5.5);
    this.theta += (this.goalTheta - this.theta) * k;
    this.phi += (this.goalPhi - this.phi) * k;
    this.radius += (this.goalRadius - this.radius) * k;
    this.target.lerp(this.goalTarget, k);
    const sp = Math.sin(this.phi);
    this.camera.position.set(
      this.target.x + this.radius * sp * Math.sin(this.theta),
      this.target.y + this.radius * Math.cos(this.phi),
      this.target.z + this.radius * sp * Math.cos(this.theta));
    this.camera.lookAt(this.target);
  }
  /** Quita listeners y clase reel-mode. */
  dispose(){try{this._abort.abort();document.body.classList.remove('reel-mode');}catch(e){console.error('[CameraDirector] dispose',e);}}
}
export default CameraDirector;
