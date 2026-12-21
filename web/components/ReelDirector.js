/**
 * ReelDirector.js — Panel oculto "Director de Reels" de Joy Eslava Virtual.
 * Activación: ?reel=1 o atajo de teclado (R). Bloquea canvas 1080x1920,
 * 6 coreografías de cámara y grabación 10/15 s con captureStream+MediaRecorder.
 * Joy Eslava, sin precios.
 */
export const CHOREOGRAPHIES = [
  { id: 'barrido', label: 'Barrido épico de pista' },
  { id: 'zoom-handle', label: 'Zoom a un @ concreto' },
  { id: 'cenital-dj', label: 'Cenital girando sobre cabina DJ' },
  { id: 'sesiones', label: 'Transición entre las 4 sesiones' },
  { id: 'palco-pista', label: 'Comparativa Palco vs Pista' },
  { id: 'entrada', label: 'Recorrido de entrada' },
];
const SESSIONS = ['Cocoteo FM', 'BellaqueoLab', 'Latido Latino', 'La Beata'];

export class ReelDirector {
  /**
   * @param {{renderer:object, cameraDirector:object, onSession?:Function, findHandle?:Function}} opts
   * @throws {Error} Si faltan renderer o cameraDirector.
   */
  constructor(opts = {}) {
    if (!opts.renderer || !opts.cameraDirector) throw new Error('ReelDirector: faltan renderer/cameraDirector');
    this.renderer = opts.renderer; this.director = opts.cameraDirector;
    this.onSession = opts.onSession || (() => {});
    this.findHandle = opts.findHandle || (() => null);
    this.active = new URLSearchParams(location.search).get('reel') === '1';
    this.choreography = 'barrido'; this.startedAt = performance.now() / 1000;
    this.recorder = null; this.chunks = [];
    this._abort = new AbortController();
    this.#buildPanel(); this.#bindKeys();
    if (this.active) this.show();
  }
  /** Crea panel oculto. @returns {HTMLElement} */
  #buildPanel() {
    try {
      const p = document.createElement('section');
      p.className = 'joy-reel-director'; p.hidden = true;
      p.innerHTML = `<h2>Director de Reels</h2>
        <label>Coreografía <select data-r="choreo">${CHOREOGRAPHIES.map(c => `<option value="${c.id}">${c.label}</option>`).join('')}</select></label>
        <label>@ a buscar <input data-r="handle" placeholder="@usuario" autocomplete="off"></label>
        <div><button type="button" data-r="rec10">Grabar Reel (10s)</button>
        <button type="button" data-r="rec15">Grabar Reel (15s)</button></div>
        <p data-r="status" role="status"></p>`;
      document.body.appendChild(p); this.panel = p;
      p.querySelector('[data-r=choreo]').addEventListener('change', e => this.setChoreography(e.target.value), { signal: this._abort.signal });
      p.querySelector('[data-r=rec10]').addEventListener('click', () => this.record(10).catch(e => this.#status(e.message)), { signal: this._abort.signal });
      p.querySelector('[data-r=rec15]').addEventListener('click', () => this.record(15).catch(e => this.#status(e.message)), { signal: this._abort.signal });
      return p;
    } catch (e) { console.error('[ReelDirector] panel', e); throw e; }
  }
  /** Atajo R muestra/oculta. */
  #bindKeys() {
    try {
      addEventListener('keydown', e => {
        if ((e.key === 'r' || e.key === 'R') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) this.toggle();
      }, { signal: this._abort.signal });
    } catch (e) { console.error('[ReelDirector] keys', e); }
  }
  /** @param {string} msg */
  #status(msg) { try { this.panel.querySelector('[data-r=status]').textContent = msg; } catch (e) { console.error(e); } }
  /** Muestra panel y bloquea 1080x1920. */
  show() {
    try {
      this.active = true; this.panel.hidden = false; document.body.classList.add('reel-mode');
      this.lockCanvas(); this.startedAt = performance.now() / 1000;
    } catch (e) { console.error('[ReelDirector] show', e); throw e; }
  }
  /** Oculta panel. */
  hide() { try { this.active = false; this.panel.hidden = true; document.body.classList.remove('reel-mode'); } catch (e) { console.error(e); } }
  /** Alterna visibilidad. */
  toggle() { try { this.active ? this.hide() : this.show(); } catch (e) { console.error(e); } }
  /** Bloquea render exactamente 1080x1920 (9:16). */
  lockCanvas() {
    try {
      this.renderer.setPixelRatio?.(1);
      this.renderer.setSize?.(1080, 1920, false);
      const c = this.renderer.domElement;
      if (c) { c.width = 1080; c.height = 1920; c.style.aspectRatio = '9 / 16'; }
      this.director.resize?.(1080, 1920);
    } catch (e) { console.error('[ReelDirector] lockCanvas', e); throw e; }
  }
  /**
   * @param {string} id Coreografía.
   * @throws {Error} Si no existe.
   */
  setChoreography(id) {
    try {
      if (!CHOREOGRAPHIES.some(c => c.id === id)) throw new Error('Coreografía no válida: ' + id);
      this.choreography = id; this.startedAt = performance.now() / 1000;
    } catch (e) { console.error('[ReelDirector] setChoreography', e); throw e; }
  }
  /**
   * Aplica coreografía en el tiempo t; llamar cada frame si active.
   * @param {number} t Segundos acumulados.
   */
  update(t) {
    try {
      if (!this.active) return;
      const d = this.director, k = ((t - this.startedAt) % 15) / 15;
      const ease = x => x * x * (3 - 2 * x), lerp = (a, b, x = ease(k)) => a + (b - a) * x;
      switch (this.choreography) {
        case 'barrido':
          d.goalTarget.set(lerp(-8, 8), 1.4, 3); d.goalTheta = lerp(-0.6, 0.6); d.goalPhi = 1.16; d.goalRadius = lerp(20, 14); break;
        case 'zoom-handle': {
          const h = this.panel.querySelector('[data-r=handle]').value.trim();
          const pos = h ? this.findHandle(h) : null;
          if (pos) d.focusOn(pos, lerp(24, 9)); else d.overview();
          break;
        }
        case 'cenital-dj':
          d.goalTarget.set(0, 2.4, -11); d.goalTheta = lerp(0, Math.PI * 2, k); d.goalPhi = 0.45; d.goalRadius = 20; break;
        case 'sesiones': {
          const idx = Math.min(3, Math.floor(k * 4));
          if (idx !== this._sessionIdx) { this._sessionIdx = idx; this.onSession(SESSIONS[idx]); }
          d.goalTarget.set(0, 2, -4); d.goalTheta = lerp(-0.4, 0.4); d.goalPhi = 1.05; d.goalRadius = 24; break;
        }
        case 'palco-pista':
          if (k < 0.5) { d.goalTarget.set(10, 5.5, 0); d.goalTheta = 1.2; d.goalPhi = 0.9; d.goalRadius = 18; }
          else { d.goalTarget.set(0, 1.4, 3); d.goalTheta = 0; d.goalPhi = 1.18; d.goalRadius = 15; }
          break;
        case 'entrada':
          d.goalTarget.set(0, lerp(2.2, 1.6), lerp(14, -4)); d.goalTheta = 0; d.goalPhi = lerp(1.25, 1.05); d.goalRadius = lerp(34, 16); break;
        default: d.overview();
      }
    } catch (e) { console.error('[ReelDirector] update', e); }
  }
  /**
   * Graba el canvas y descarga el vídeo.
   * @param {10|15} seconds Duración.
   * @returns {Promise<Blob>} Vídeo grabado.
   * @throws {Error} Si MediaRecorder no está disponible.
   */
  async record(seconds = 10) {
    try {
      const canvas = this.renderer.domElement;
      if (this.recorder?.state === 'recording') throw new Error('Ya se está grabando');
      if (!canvas?.captureStream || typeof MediaRecorder === 'undefined') throw new Error('Grabación no soportada en este navegador');
      this.lockCanvas(); this.startedAt = performance.now() / 1000;
      const stream = canvas.captureStream(60);
      const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
        .find(m => MediaRecorder.isTypeSupported?.(m)) || '';
      this.chunks = [];
      this.recorder = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 12_000_000 });
      this.recorder.addEventListener('dataavailable', e => { if (e.data?.size) this.chunks.push(e.data); });
      const done = new Promise((resolve, reject) => {
        this.recorder.addEventListener('stop', () => resolve(new Blob(this.chunks, { type: mime || 'video/webm' })));
        this.recorder.addEventListener('error', e => reject(e.error || new Error('Error grabando')));
      });
      this.#status('Grabando ' + seconds + 's…');
      this.recorder.start(250);
      await new Promise(r => setTimeout(r, seconds * 1000));
      this.recorder.stop();
      const blob = await done; stream.getTracks().forEach(t => t.stop()); this.chunks = [];
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'joy-eslava-virtual-reel.' + ext;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      this.#status('Reel descargado');
      return blob;
    } catch (e) { console.error('[ReelDirector] record', e); throw e; }
  }
  /** Limpia panel/listeners/grabación. */
  dispose() {
    try { this._abort.abort(); this.recorder?.state === 'recording' && this.recorder.stop(); this.panel?.remove(); }
    catch (e) { console.error('[ReelDirector] dispose', e); }
  }
}
export default ReelDirector;
