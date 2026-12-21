// Joy Eslava Virtual — editor de avatar con rotación táctil 360º,
// zoom a cara/cuerpo según lo que editas y botón "Aleatorio con estilo".
// Vista previa 3D propia (1 avatar detallado, no instanciado) reutilizando
// las constantes de AvatarFactory para que coincida con la sala.
import * as THREE from 'three';
import {
  SKINS, HAIR_COLORS, OUTFIT_COLORS, HAIR_TYPES, OUTFITS, GLASSES_TYPES,
  normalizeAvatarOptions, randomStylishOptions,
} from '../scene/AvatarFactory.js';

const LABELS = {
  hairType: ['Corto', 'Largo', 'Coleta', 'Rapado', 'Moño', 'Rizado'],
  outfit: ['Noche elegante', 'Urbano', 'Vestido', 'Americana', 'Top', 'Oversize'],
  glassesType: ['Sol', 'Redondas', 'Cuadradas', 'Neón'],
};
const css = (hex) => '#' + hex.toString(16).padStart(6, '0');

/**
 * Editor visual de avatar para Joy Eslava Virtual.
 * Emite cambios vía onChange(options) en cada edición.
 */
export class AvatarEditor {
  /**
   * @param {HTMLElement} mount Contenedor del editor.
   * @param {object} [opts] { initial, onChange }.
   * @throws {Error} Si mount no es un elemento.
   */
  constructor(mount, opts = {}) {
    if (!mount || typeof mount.appendChild !== 'function') {
      throw new Error('AvatarEditor: mount no válido');
    }
    this.mount = mount;
    this.onChange = typeof opts.onChange === 'function' ? opts.onChange : () => {};
    this.options = normalizeAvatarOptions(opts.initial || {});
    this.yaw = 0.4; this.pitch = 0.12; this.zoom = 5.2; this.focusY = 1.35;
    this._target = { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom, focusY: this.focusY };
    this._raf = 0; this._last = 0; this._drag = null;
    this._buildDom();
    this._buildScene();
    this._rebuildAvatar();
    this._syncControls();
    this._loop = this._loop.bind(this);
    this._raf = requestAnimationFrame(this._loop);
  }

  /** Construye DOM: canvas, controles y botón aleatorio. @returns {void} */
  _buildDom() {
    try {
      this.mount.classList.add('joy-avatar-editor');
      this.mount.innerHTML = `
        <div class="jae-stage">
          <canvas class="jae-canvas" aria-label="Vista previa de tu avatar, arrastra para girar"></canvas>
          <span class="jae-hint">Arrastra para girar 360º</span>
        </div>
        <div class="jae-controls"></div>
        <button type="button" class="jae-random">✦ Aleatorio con estilo</button>`;
      this.canvas = this.mount.querySelector('.jae-canvas');
      this.controls = this.mount.querySelector('.jae-controls');
      this.mount.querySelector('.jae-random')
        .addEventListener('click', () => this.randomize());
      const group = (title, key, values, render) => {
        const wrap = document.createElement('div');
        wrap.className = 'jae-group';
        wrap.innerHTML = `<span class="jae-title">${title}</span>`;
        const row = document.createElement('div');
        row.className = 'jae-row'; row.dataset.key = key;
        values.forEach((value, i) => {
          const btn = document.createElement('button');
          btn.type = 'button'; btn.className = 'jae-chip'; btn.dataset.index = i;
          render(btn, value, i);
          btn.addEventListener('click', () => this.set({ [key]: i }));
          row.appendChild(btn);
        });
        wrap.appendChild(row);
        this.controls.appendChild(wrap);
        return row;
      };
      const swatch = (btn, hex) => { btn.classList.add('jae-swatch'); btn.style.background = css(hex); btn.setAttribute('aria-label', css(hex)); };
      const text = (btn, label) => { btn.textContent = label; };
      group('Piel', 'skin', SKINS, swatch);
      group('Pelo', 'hairType', LABELS.hairType, text);
      group('Color de pelo', 'hairColor', HAIR_COLORS, swatch);
      group('Outfit', 'outfit', LABELS.outfit, text);
      group('Color de outfit', 'outfitColor', OUTFIT_COLORS, swatch);
      const glassesRow = group('Gafas', 'glassesType', ['Sin gafas', ...LABELS.glassesType], text);
      glassesRow.querySelectorAll('.jae-chip').forEach((btn, i) => {
        btn.onclick = () => this.set(i === 0
          ? { glasses: false } : { glasses: true, glassesType: i - 1 });
      });
      this._bindTouch();
    } catch (err) { console.error('[AvatarEditor] _buildDom', err); }
  }

  /** Rotación táctil 360º + pinch zoom suave sobre el canvas. @returns {void} */
  _bindTouch() {
    try {
      const el = this.canvas;
      el.style.touchAction = 'none';
      el.addEventListener('pointerdown', (e) => {
        this._drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        el.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove', (e) => {
        if (!this._drag || e.pointerId !== this._drag.id) return;
        const dx = e.clientX - this._drag.x;
        const dy = e.clientY - this._drag.y;
        this._drag.x = e.clientX; this._drag.y = e.clientY;
        this._target.yaw -= dx * 0.012; // giro libre 360º sin límites
        this._target.pitch = THREE.MathUtils.clamp(this._target.pitch + dy * 0.006, -0.15, 0.85);
      });
      const end = (e) => { if (this._drag?.id === e.pointerId) this._drag = null; };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('wheel', (e) => {
        e.preventDefault();
        this._target.zoom = THREE.MathUtils.clamp(this._target.zoom + e.deltaY * 0.01, 2.6, 7.5);
      }, { passive: false });
    } catch (err) { console.error('[AvatarEditor] _bindTouch', err); }
  }

  /** Escena mínima de vista previa con luz cálida de teatro. @returns {void} */
  _buildScene() {
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
      this.scene.add(new THREE.HemisphereLight(0xfff2d8, 0x1a1426, 1.15));
      const key = new THREE.DirectionalLight(0xe8c97a, 1.6);
      key.position.set(3, 6, 4); this.scene.add(key);
      const rim = new THREE.PointLight(0xb03060, 12, 14);
      rim.position.set(-4, 3, -3); this.scene.add(rim);
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(1.15, 40),
        new THREE.MeshBasicMaterial({ color: 0xc9a24b, transparent: true, opacity: 0.28 }),
      );
      disc.rotation.x = -Math.PI / 2; disc.position.y = 0.01;
      this.scene.add(disc);
      this.avatarGroup = new THREE.Group();
      this.scene.add(this.avatarGroup);
      this._resize = () => {
        const w = this.canvas.clientWidth || 320;
        const h = this.canvas.clientHeight || 320;
        this.renderer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
      };
      this._resize();
      addEventListener('resize', this._resize);
    } catch (err) { console.error('[AvatarEditor] _buildScene', err); }
  }

  /**
   * Reconstruye el avatar de vista previa (1 solo, detalle completo).
   * @returns {void}
   */
  _rebuildAvatar() {
    try {
      while (this.avatarGroup.children.length) {
        const child = this.avatarGroup.children.pop();
        child.traverse((o) => { o.geometry?.dispose?.(); (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m?.dispose?.()); });
      }
      const o = this.options;
      const lam = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
      const skin = lam(SKINS[o.skin]), hair = lam(HAIR_COLORS[o.hairColor]);
      const outfit = lam(OUTFIT_COLORS[o.outfitColor]);
      const add = (geo, mat, x = 0, y = 0, z = 0, rz = 0) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z); mesh.rotation.z = rz;
        this.avatarGroup.add(mesh); return mesh;
      };
      const legGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.85, 6);
      add(legGeo, o.outfit === 2 ? skin : outfit, -0.18, 0.44);
      add(legGeo.clone(), o.outfit === 2 ? skin : outfit, 0.18, 0.44);
      const torsoDims = [[0.28, 0.36, 1.0, 1.30], [0.34, 0.40, 0.95, 1.32],
        [0.30, 0.64, 1.05, 1.05], [0.36, 0.40, 1.05, 1.28],
        [0.27, 0.30, 0.62, 1.48], [0.44, 0.48, 1.0, 1.28]][o.outfit];
      add(new THREE.CylinderGeometry(torsoDims[0], torsoDims[1], torsoDims[2], 7),
        outfit, 0, torsoDims[3]);
      const armGeo = new THREE.CylinderGeometry(0.10, 0.085, 0.78, 6);
      armGeo.translate(0, -0.36, 0);
      add(armGeo, skin, -0.43, 1.68, 0, 0.35);
      add(armGeo.clone(), skin, 0.43, 1.68, 0, -0.35);
      const head = add(new THREE.IcosahedronGeometry(0.34, 0), skin, 0, 2.08);
      head.scale.y = 1.12;
      const capScale = [[1, 0.72], [1.02, 0.85], [1, 0.72], [0.98, 0.55], [0.95, 0.65], [1.18, 1.0]][o.hairType];
      const cap = add(new THREE.IcosahedronGeometry(0.37, 0), hair, 0, 2.32);
      cap.scale.set(capScale[0], capScale[1], capScale[0]);
      if (o.hairType === 1) add(new THREE.BoxGeometry(0.62, 0.95, 0.22), hair, 0, 1.82, -0.26);
      if (o.hairType === 2) {
        const tail = add(new THREE.BoxGeometry(0.24, 0.72, 0.2), hair, 0, 1.98, -0.38);
        tail.rotation.x = 0.35;
      }
      if (o.hairType === 4) add(new THREE.IcosahedronGeometry(0.19, 0), hair, 0, 2.62, -0.08);
      if (o.glasses) {
        const dims = [[0.58, 0.17], [0.52, 0.22], [0.60, 0.20], [0.62, 0.10]][o.glassesType];
        add(new THREE.BoxGeometry(dims[0], dims[1], 0.08),
          lam(o.glassesType === 3 ? 0x37e0c8 : 0x0a0a0a), 0, 2.12, 0.30);
      }
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.78, 0.045, 6, 32),
        new THREE.MeshBasicMaterial({ color: 0xe8c97a }),
      );
      halo.rotation.x = Math.PI / 2; halo.position.y = 0.06;
      this.avatarGroup.add(halo);
    } catch (err) { console.error('[AvatarEditor] _rebuildAvatar', err); }
  }

  /** Marca el chip activo de cada grupo. @returns {void} */
  _syncControls() {
    try {
      const o = this.options;
      const active = {
        skin: o.skin, hairType: o.hairType, hairColor: o.hairColor,
        outfit: o.outfit, outfitColor: o.outfitColor,
        glassesType: o.glasses ? o.glassesType + 1 : 0,
      };
      this.controls.querySelectorAll('.jae-row').forEach((row) => {
        row.querySelectorAll('.jae-chip').forEach((chip, i) => {
          chip.classList.toggle('is-active', active[row.dataset.key] === i);
        });
      });
    } catch (err) { console.error('[AvatarEditor] _syncControls', err); }
  }

  /**
   * Aplica un cambio, acerca la cámara a la zona editada y avisa.
   * @param {object} patch Cambios parciales de apariencia.
   * @returns {object} Opciones resultantes.
   */
  set(patch = {}) {
    try {
      this.options = normalizeAvatarOptions({ ...this.options, ...patch, isUser: this.options.isUser });
      // Zoom contextual: pelo/gafas/piel -> cara; outfit -> cuerpo entero.
      if ('hairType' in patch || 'hairColor' in patch || 'glasses' in patch
        || 'glassesType' in patch || 'skin' in patch) {
        this._target.zoom = 3.1; this._target.focusY = 2.05;
      } else if ('outfit' in patch || 'outfitColor' in patch) {
        this._target.zoom = 5.4; this._target.focusY = 1.30;
      }
      this._rebuildAvatar();
      this._syncControls();
      this.onChange({ ...this.options });
      return { ...this.options };
    } catch (err) { console.error('[AvatarEditor] set', err); return { ...this.options }; }
  }

  /**
   * Botón "Aleatorio con estilo": combinación curada + giro de celebración.
   * @returns {object} Opciones resultantes.
   */
  randomize() {
    try {
      this._target.yaw += Math.PI * 2; // vuelta completa suave
      this._target.zoom = 5.2; this._target.focusY = 1.35;
      return this.set(randomStylishOptions());
    } catch (err) { console.error('[AvatarEditor] randomize', err); return { ...this.options }; }
  }

  /**
   * Bucle de render con interpolación suave de cámara (sin tirones).
   * @param {number} now Marca de tiempo rAF.
   * @returns {void}
   */
  _loop(now) {
    try {
      this._raf = requestAnimationFrame(this._loop);
      if (document.hidden) { this._last = now; return; }
      const dt = Math.min(0.05, (now - this._last) / 1000 || 0.016);
      this._last = now;
      const k = 1 - Math.exp(-dt * 7); // suavizado independiente de fps
      this.yaw += (this._target.yaw - this.yaw) * k;
      this.pitch += (this._target.pitch - this.pitch) * k;
      this.zoom += (this._target.zoom - this.zoom) * k;
      this.focusY += (this._target.focusY - this.focusY) * k;
      const t = now / 1000;
      this.avatarGroup.position.y = Math.abs(Math.sin(t * 4.4)) * 0.08;
      this.avatarGroup.rotation.y = Math.sin(t * 2.2) * 0.18;
      this.camera.position.set(
        Math.sin(this.yaw) * Math.cos(this.pitch) * this.zoom,
        this.focusY + Math.sin(this.pitch) * this.zoom,
        Math.cos(this.yaw) * Math.cos(this.pitch) * this.zoom,
      );
      this.camera.lookAt(0, this.focusY, 0);
      this.renderer.render(this.scene, this.camera);
    } catch (err) { console.error('[AvatarEditor] _loop', err); }
  }

  /** Detiene el bucle y libera GPU/DOM. @returns {void} */
  dispose() {
    try {
      cancelAnimationFrame(this._raf);
      removeEventListener('resize', this._resize);
      this.scene?.traverse((o) => { o.geometry?.dispose?.(); (Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m?.dispose?.()); });
      this.renderer?.dispose();
      this.mount.innerHTML = '';
    } catch (err) { console.error('[AvatarEditor] dispose', err); }
  }
}
export default AvatarEditor;
