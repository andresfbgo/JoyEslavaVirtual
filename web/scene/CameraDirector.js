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
  constructor(camera, domElement, opts = {}) {
    this.onSession = opts.onSession || (() => {});
    this.findHandle = opts.findHandle || (() => null);
    this.choreography = 'barrido'; this._recorder = null;
    if (!camera || !domElement) throw new Error('CameraDirector: faltan cámara o DOM');
    this.camera = camera;
    this.dom = domElement;
    this.target = new THREE.Vector3(0, 1.6, 0);
    this.goalTarget = this.target.clone();
    this.theta = 0.0; this.phi = 1.02; this.radius = 30;
    this.goalTheta = 0; this.goalPhi = 1.02; this.goalRadius = 30;
    this.reel = new URLSearchParams(location.search).get('reel') === '1';
    this.reelStart = performance.now() / 1000;
    if (this.reel) { document.body.classList.add('reel-mode'); this.#buildReelPanel(); }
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

  /** Panel Director de Reels: 6 coreografías + grabación nativa. */
  #buildReelPanel() {
    if (this.reelPanel) return this.reelPanel;
    const panel = document.createElement('section');
    panel.className = 'joy-reel-director';
    panel.innerHTML = `<h2>Director de Reels</h2>
      <label>Coreografía <select data-r="choreo">
        <option value="barrido">Barrido épico de pista</option>
        <option value="zoom-handle">Zoom a un @ concreto</option>
        <option value="cenital-dj">Cenital girando sobre cabina DJ</option>
        <option value="sesiones">Transición entre las 4 sesiones</option>
        <option value="palco-pista">Comparativa Palco vs Pista</option>
        <option value="entrada">Recorrido de entrada</option></select></label>
      <label>@ a buscar <input data-r="handle" placeholder="@usuario" autocomplete="off"></label>
      <div><button type="button" data-r="rec10">Grabar Reel (10s)</button>
      <button type="button" data-r="rec15">Grabar Reel (15s)</button></div>
      <p data-r="status" role="status"></p>`;
    document.body.appendChild(panel); this.reelPanel = panel;
    const sig = { signal: this._abort.signal };
    panel.querySelector('[data-r=choreo]').addEventListener('change', e => this.setChoreography(e.target.value), sig);
    panel.querySelector('[data-r=rec10]').addEventListener('click', () => this.recordReel(10).catch(e => this.#reelStatus(e.message)), sig);
    panel.querySelector('[data-r=rec15]').addEventListener('click', () => this.recordReel(15).catch(e => this.#reelStatus(e.message)), sig);
    addEventListener('keydown', e => {
      if ((e.key === 'r' || e.key === 'R') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) panel.hidden = !panel.hidden;
    }, sig);
    return panel;
  }
  #reelStatus(msg) { const el = this.reelPanel?.querySelector('[data-r=status]'); if (el) el.textContent = msg; }
  /** @param {string} id Coreografía válida. */
  setChoreography(id) {
    const valid = ['barrido','zoom-handle','cenital-dj','sesiones','palco-pista','entrada'];
    if (!valid.includes(id)) throw new Error('CameraDirector: coreografía no válida ' + id);
    this.choreography = id; this.reelStart = performance.now() / 1000; this._sessionIdx = -1;
  }
  /** Bloquea canvas 1080x1920 9:16. @param {object} [renderer] */
  lockReelCanvas(renderer) {
    renderer?.setPixelRatio?.(1); renderer?.setSize?.(1080, 1920, false);
    if (this.dom?.tagName === 'CANVAS') { this.dom.width = 1080; this.dom.height = 1920; this.dom.style.aspectRatio = '9 / 16'; }
    this.resize(1080, 1920);
  }
  /** Graba y descarga Reel limpio. @param {10|15} seconds @param {object} [renderer] @returns {Promise<Blob>} */
  async recordReel(seconds = 10, renderer) {
    const canvas = renderer?.domElement || this.dom;
    if (this._recorder?.state === 'recording') throw new Error('Ya se está grabando');
    if (!canvas?.captureStream || typeof MediaRecorder === 'undefined') throw new Error('Grabación no soportada en este navegador');
    this.lockReelCanvas(renderer); this.reelStart = performance.now() / 1000;
    const stream = canvas.captureStream(60);
    const mime = ['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm'].find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    const chunks = [];
    this._recorder = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 12_000_000 });
    this._recorder.addEventListener('dataavailable', e => { if (e.data?.size) chunks.push(e.data); });
    const done = new Promise((resolve, reject) => {
      this._recorder.addEventListener('stop', () => resolve(new Blob(chunks, { type: mime || 'video/webm' })));
      this._recorder.addEventListener('error', e => reject(e.error || new Error('Error grabando')));
    });
    this.#reelStatus('Grabando ' + seconds + 's…'); this._recorder.start(250);
    await new Promise(r => setTimeout(r, seconds * 1000));
    this._recorder.stop();
    const blob = await done; stream.getTracks().forEach(t => t.stop());
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'joy-eslava-virtual-reel.' + (blob.type.includes('mp4') ? 'mp4' : 'webm');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    this.#reelStatus('Reel descargado'); return blob;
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
    const k = ((t - this.reelStart) % 15) / 15;
    const lerp = (a, b, x = ease(k)) => a + (b - a) * x;
    switch (this.choreography) {
      case 'zoom-handle': {
        const h = this.reelPanel?.querySelector('[data-r=handle]')?.value?.trim();
        const pos = h ? this.findHandle(h) : null;
        if (pos) this.focusOn(pos, lerp(24, 9)); else this.overview();
        break;
      }
      case 'cenital-dj':
        this.goalTarget.set(0, 2.4, -11); this.goalTheta = lerp(0, Math.PI * 2, k); this.goalPhi = 0.45; this.goalRadius = 20; break;
      case 'sesiones': {
        const names = ['Cocoteo FM', 'BellaqueoLab', 'Latido Latino', 'La Beata'];
        const idx = Math.min(3, Math.floor(k * 4));
        if (idx !== this._sessionIdx) { this._sessionIdx = idx; this.onSession(names[idx]); }
        this.goalTarget.set(0, 2, -4); this.goalTheta = lerp(-0.4, 0.4); this.goalPhi = 1.05; this.goalRadius = 24; break;
      }
      case 'palco-pista':
        if (k < 0.5) { this.goalTarget.set(10, 5.5, 0); this.goalTheta = 1.2; this.goalPhi = 0.9; this.goalRadius = 18; }
        else { this.goalTarget.set(0, 1.4, 3); this.goalTheta = 0; this.goalPhi = 1.18; this.goalRadius = 15; }
        break;
      case 'entrada':
        this.goalTarget.set(0, lerp(2.2, 1.6), lerp(14, -4)); this.goalTheta = 0; this.goalPhi = lerp(1.25, 1.05); this.goalRadius = lerp(34, 16); break;
      default:
        this.goalTarget.set(lerp(-8, 8), 1.4, 3); this.goalTheta = lerp(-0.6, 0.6); this.goalPhi = 1.16; this.goalRadius = lerp(20, 14);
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
  dispose(){try{this._abort.abort();this._recorder?.state==='recording'&&this._recorder.stop();this.reelPanel?.remove();document.body.classList.remove('reel-mode');}catch(e){console.error('[CameraDirector] dispose',e);}}
}
export default CameraDirector;
