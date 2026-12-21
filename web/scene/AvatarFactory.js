// Joy Eslava Virtual — multitud de avatares 3D low-poly para 150 personas
// a 60 fps en el WebView móvil de Instagram.
//
// Estrategia de rendimiento (antes: ~9 meshes + 1 textura por avatar,
// 150 avatares ≈ 1.500 draw calls y 150 texturas; ahora ≈ 24 draw calls):
//  - InstancedMesh por pieza/variante con instanceColor: cabeza, 6 torsos,
//    6 peinados, 4 gafas, brazos y piernas = 21 draw calls para TODOS.
//  - Etiquetas @ en UN atlas Canvas (2048x2048) + 1 InstancedMesh con
//    shader billboard: 1 draw call, cero DOM y cero texturas sueltas.
//  - Animación procedural CPU: 150 x ~8 matrices/frame, sin asignaciones
//    en el bucle (temporales reutilizados), fases aleatorias por avatar.
//  - Visibilidad de etiquetas ordenada por distancia/importancia cada
//    150 ms: las que se solapan en pantalla se ocultan (salvo la tuya).
//  - Tu avatar: halo dorado + haz vertical aditivo localizable siempre.
import * as THREE from 'three';

/** Capacidad máxima de la sala (instancias reservadas por pieza). */
export const MAX_AVATARS = 150;
/** 6 tonos de piel. */
export const SKINS = [0xf6d7b8, 0xf2c9a4, 0xe0ac82, 0xc68642, 0x8d5524, 0x5c3836];
/** Colores de pelo disponibles en el editor. */
export const HAIR_COLORS = [0x14100c, 0x3a2415, 0x7a4a21, 0xc9a24b, 0xd8d8d8, 0xb03060];
/** Colores de outfit disponibles en el editor. */
export const OUTFIT_COLORS = [0x111116, 0x7a1020, 0xc9a24b, 0x1c3a6e, 0x0e5a4a, 0xe8e0d0, 0xb03060];
/** 6 peinados: corto, largo, coleta, rapado, moño, rizado. */
export const HAIR_TYPES = ['corto', 'largo', 'coleta', 'rapado', 'mono', 'rizado'];
/** 6 outfits: noche elegante, urbano, vestido, americana, top, oversize. */
export const OUTFITS = ['elegante', 'urbano', 'vestido', 'americana', 'top', 'oversize'];
/** 4 estilos de gafas (0 = sin gafas se expresa con glasses:false). */
export const GLASSES_TYPES = ['sol', 'redondas', 'cuadradas', 'neon'];
/** Alias antiguos para no romper código/integraciones previas. */
export const LEGACY_HAIR = { corto: 0, largo: 1, coleta: 2, rapado: 3 };
export const LEGACY_OUTFIT = { camisa: 1, vestido: 2, traje: 3, top: 4 };

const GOLD = new THREE.Color(0xe8c97a);
// Temporales reutilizados: el bucle de animación no asigna memoria.
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();
const _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();

/**
 * Normaliza un índice o nombre de variante a índice válido.
 * @param {number|string} value Valor recibido (índice o nombre).
 * @param {string[]} list Lista de variantes.
 * @param {object} [legacy] Mapa de nombres antiguos.
 * @returns {number} Índice dentro de la lista.
 */
function variantIndex(value, list, legacy = {}) {
  try {
    if (typeof value === 'string') {
      const i = list.indexOf(value);
      if (i >= 0) return i;
      if (value in legacy) return legacy[value];
      return 0;
    }
    const n = Math.trunc(Number(value) || 0);
    return ((n % list.length) + list.length) % list.length;
  } catch (err) { console.error('[AvatarFactory] variantIndex', err); return 0; }
}

/**
 * Normaliza opciones de avatar con valores seguros.
 * @param {object} [options] Opciones crudas.
 * @returns {object} Opciones completas y válidas.
 * @throws {Error} Si options no es un objeto.
 */
export function normalizeAvatarOptions(options = {}) {
  if (!options || typeof options !== 'object') throw new Error('AvatarFactory: options no válido');
  const username = String(options.username ?? options.handle ?? 'invitado')
    .replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30) || 'invitado';
  return {
    username,
    skin: variantIndex(options.skin ?? 1, SKINS),
    hairType: variantIndex(options.hairType ?? 0, HAIR_TYPES, LEGACY_HAIR),
    hairColor: variantIndex(options.hairColor ?? 0, HAIR_COLORS),
    outfit: variantIndex(options.outfit ?? 0, OUTFITS, LEGACY_OUTFIT),
    outfitColor: variantIndex(options.outfitColor ?? 0, OUTFIT_COLORS),
    glasses: Boolean(options.glasses),
    glassesType: variantIndex(options.glassesType ?? 0, GLASSES_TYPES),
    isUser: Boolean(options.isUser),
    dance: variantIndex(options.dance ?? 0, [0, 1, 2, 3, 4]),
  };
}

/**
 * Combinación aleatoria con estilo (paletas que combinan, no ruido).
 * @param {Function} [rand] Generador aleatorio inyectable para tests.
 * @returns {object} Opciones de avatar listas para create/setOptions.
 */
export function randomStylishOptions(rand = Math.random) {
  try {
    const pick = (arr) => arr[Math.floor(rand() * arr.length) % arr.length];
    // Conjuntos curados: [outfit, colorOutfit, gafasProbables]
    const looks = [
      [0, 0, true], [0, 2, false], [1, 3, true], [1, 0, false],
      [2, 1, false], [2, 6, false], [3, 0, true], [3, 5, false],
      [4, 6, true], [4, 5, false], [5, 4, true], [5, 3, false],
    ];
    const [outfit, outfitColor, glasses] = pick(looks);
    return {
      skin: Math.floor(rand() * SKINS.length),
      hairType: Math.floor(rand() * HAIR_TYPES.length),
      hairColor: Math.floor(rand() * HAIR_COLORS.length),
      outfit, outfitColor, glasses,
      glassesType: Math.floor(rand() * GLASSES_TYPES.length),
      dance: Math.floor(rand() * 5),
    };
  } catch (err) { console.error('[AvatarFactory] randomStylishOptions', err); return normalizeAvatarOptions(); }
}

/**
 * Geometrías low-poly por pieza/variante. Origen en el suelo (y=0),
 * altura total ≈2,45 para encajar con TheatreGeometry.
 * @returns {object} Mapa de geometrías compartidas.
 */
function buildGeometries() {
  const g = {};
  try {
    g.head = new THREE.IcosahedronGeometry(0.34, 0);
    g.head.scale(1, 1.12, 1); g.head.translate(0, 2.08, 0);
    g.arm = new THREE.CylinderGeometry(0.10, 0.085, 0.78, 6);
    g.arm.translate(0, -0.36, 0); // pivote en el hombro
    g.leg = new THREE.CylinderGeometry(0.14, 0.11, 0.85, 6);
    g.leg.translate(0, -0.42, 0); // pivote en la cadera
    const torso = (rTop, rBot, h, y, seg = 7) => {
      const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg);
      geo.translate(0, y, 0); return geo;
    };
    g.torsos = [
      torso(0.28, 0.36, 1.0, 1.30),                    // elegante
      torso(0.34, 0.40, 0.95, 1.32),                   // urbano
      torso(0.30, 0.64, 1.05, 1.05, 8),                // vestido
      torso(0.36, 0.40, 1.05, 1.28),                   // americana
      torso(0.27, 0.30, 0.62, 1.48),                   // top
      torso(0.44, 0.48, 1.0, 1.28, 8),                 // oversize
    ];
    const cap = (sx, sy, sz, x, y, z) => {
      const geo = new THREE.IcosahedronGeometry(0.37, 0);
      geo.scale(sx, sy, sz); geo.translate(x, y, z); return geo;
    };
    const box = (w, h, d, x, y, z, rx = 0) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      if (rx) geo.rotateX(rx);
      geo.translate(x, y, z); return geo;
    };
    // Peinados como UNA geometría fusionada a mano por variante: se usa
    // la pieza dominante (cap) + mechón trasero integrado vía segundo
    // InstancedMesh compartido 'hairBack' solo donde aplica.
    g.hairs = [
      cap(1, 0.72, 1, 0, 2.32, 0),                     // corto
      cap(1.02, 0.85, 1.02, 0, 2.30, -0.02),           // largo (+espalda)
      cap(1, 0.72, 1, 0, 2.32, 0),                     // coleta (+cola)
      cap(0.98, 0.55, 0.98, 0, 2.28, 0),               // rapado
      cap(0.95, 0.65, 0.95, 0, 2.34, 0),               // moño (+bola)
      cap(1.18, 1.0, 1.18, 0, 2.36, 0),                // rizado (volumen)
    ];
    g.hairBack = box(0.62, 0.95, 0.22, 0, 1.82, -0.26); // melena larga
    g.hairTail = box(0.24, 0.72, 0.2, 0, 1.98, -0.38, 0.35); // coleta
    g.hairBun = new THREE.IcosahedronGeometry(0.19, 0);
    g.hairBun.translate(0, 2.62, -0.08);               // moño
    g.glasses = [
      box(0.58, 0.17, 0.10, 0, 2.12, 0.30),            // sol
      box(0.52, 0.22, 0.06, 0, 2.12, 0.31),            // redondas
      box(0.60, 0.20, 0.07, 0, 2.12, 0.30),            // cuadradas
      box(0.62, 0.10, 0.08, 0, 2.14, 0.30),            // neón
    ];
  } catch (err) { console.error('[AvatarFactory] buildGeometries', err); }
  return g;
}

/**
 * Atlas de etiquetas @: una sola textura 2048x2048, celdas 256x64
 * (8 columnas x 32 filas = 256 celdas ≥ 150 avatares).
 */
class LabelAtlas {
  /** Crea el atlas y su InstancedMesh billboard. */
  constructor() {
    this.cols = 8; this.rows = 32; this.cellW = 256; this.cellH = 64;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.cols * this.cellW;
    this.canvas.height = this.rows * this.cellH;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.anisotropy = 4;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1.9, 0.475);
    const cell = new THREE.InstancedBufferAttribute(new Float32Array(MAX_AVATARS), 1);
    const visible = new THREE.InstancedBufferAttribute(new Float32Array(MAX_AVATARS).fill(1), 1);
    geo.setAttribute('aCell', cell);
    geo.setAttribute('aVisible', visible);
    this.cellAttr = cell; this.visibleAttr = visible;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true,
      uniforms: { uMap: { value: this.texture }, uCols: { value: this.cols }, uRows: { value: this.rows } },
      vertexShader: `
        attribute float aCell; attribute float aVisible;
        varying vec2 vUv; uniform float uCols; uniform float uRows;
        void main() {
          float col = mod(aCell, uCols);
          float row = floor(aCell / uCols);
          vUv = vec2((col + uv.x) / uCols, 1.0 - (row + 1.0 - uv.y) / uRows);
          vec4 center = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          // Billboard esférico: el quad mira siempre a cámara.
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 world = center.xyz
            + right * position.x * aVisible
            + up * position.y * aVisible;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }`,
      fragmentShader: `
        uniform sampler2D uMap; varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          if (tex.a < 0.03) discard;
          gl_FragColor = tex;
        }`,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_AVATARS);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  /**
   * Dibuja (o redibuja) la etiqueta de un slot en el atlas.
   * @param {number} slot Índice de avatar (0..MAX_AVATARS-1).
   * @param {string} username Nombre sin @.
   * @param {boolean} isUser Si es el usuario (pastilla dorada).
   * @returns {void}
   */
  draw(slot, username, isUser) {
    try {
      const { ctx, cellW, cellH } = this;
      const x = (slot % this.cols) * cellW;
      const y = Math.floor(slot / this.cols) * cellH;
      ctx.clearRect(x, y, cellW, cellH);
      const text = '@' + String(username || 'invitado').slice(0, 22);
      ctx.font = '700 30px system-ui, sans-serif';
      const w = Math.min(cellW - 12, ctx.measureText(text).width + 34);
      ctx.fillStyle = isUser ? 'rgba(90,64,8,.94)' : 'rgba(8,8,14,.80)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x + (cellW - w) / 2, y + 8, w, 48, 24);
      else ctx.rect(x + (cellW - w) / 2, y + 8, w, 48);
      ctx.fill();
      ctx.strokeStyle = isUser ? '#e8c97a' : 'rgba(232,201,122,.5)';
      ctx.lineWidth = isUser ? 4 : 2; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(text, x + cellW / 2, y + cellH / 2 + 1, w - 16);
      this.cellAttr.setX(slot, slot);
      this.cellAttr.needsUpdate = true;
      this.texture.needsUpdate = true;
    } catch (err) { console.error('[AvatarFactory] LabelAtlas.draw', err); }
  }

  /**
   * Muestra u oculta la etiqueta de un slot sin tocar la textura.
   * @param {number} slot Índice de avatar.
   * @param {boolean} show Visible o no.
   * @returns {void}
   */
  setVisible(slot, show) {
    try {
      this.visibleAttr.setX(slot, show ? 1 : 0);
      this.visibleAttr.needsUpdate = true;
    } catch (err) { console.error('[AvatarFactory] LabelAtlas.setVisible', err); }
  }

  /** Libera textura, geometría y material del atlas. @returns {void} */
  dispose() {
    try {
      this.texture.dispose();
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
    } catch (err) { console.error('[AvatarFactory] LabelAtlas.dispose', err); }
  }
}

/**
 * Multitud instanciada de avatares Joy Eslava Virtual.
 * API compatible con la fábrica anterior: create/update/find/dispose y
 * avatar.root (Object3D de posición) + avatar.setOptions.
 */
export class AvatarFactory {
  /**
   * @param {THREE.Scene} [scene] Si se pasa, el grupo se añade solo.
   * @param {object} [opts] { maxAvatars } (≤150).
   */
  constructor(scene = null, opts = {}) {
    this.max = Math.min(MAX_AVATARS, Math.max(1, opts.maxAvatars ?? MAX_AVATARS));
    this.group = new THREE.Group();
    this.group.name = 'JoyAvatarCrowd';
    this.avatars = [];
    this._geo = buildGeometries();
    this._mat = new THREE.MeshLambertMaterial({ flatShading: true });
    this._parts = new Map(); // clave -> {mesh, slots:Map(slot->instancia)}
    this._addPart('head', this._geo.head);
    this._geo.torsos.forEach((geo, i) => this._addPart(`torso${i}`, geo));
    this._geo.hairs.forEach((geo, i) => this._addPart(`hair${i}`, geo));
    this._addPart('hairBack', this._geo.hairBack);
    this._addPart('hairTail', this._geo.hairTail);
    this._addPart('hairBun', this._geo.hairBun);
    this._geo.glasses.forEach((geo, i) => this._addPart(`glasses${i}`, geo, true));
    this._addPart('armL', this._geo.arm);
    this._addPart('armR', this._geo.arm);
    this._addPart('legL', this._geo.leg);
    this._addPart('legR', this._geo.leg);
    this.labels = new LabelAtlas();
    this.group.add(this.labels.mesh);
    // Halo + haz vertical del usuario (2 draw calls, siempre visibles).
    this._halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.78, 0.05, 6, 32),
      new THREE.MeshBasicMaterial({ color: 0xe8c97a, transparent: true, opacity: 0.95 }),
    );
    this._halo.rotation.x = Math.PI / 2;
    this._halo.visible = false;
    const beamGeo = new THREE.CylinderGeometry(0.16, 0.55, 7, 12, 1, true);
    beamGeo.translate(0, 3.5, 0);
    this._beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({
      color: 0xe8c97a, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    this._beam.visible = false;
    this._beam.renderOrder = 9;
    this.group.add(this._halo, this._beam);
    this._userSlot = -1;
    this._labelTimer = 0;
    this._screen = []; // {slot, x, y, dist, prio} reutilizado
    if (scene) { try { scene.add(this.group); } catch (err) { console.error('[AvatarFactory] scene.add', err); } }
  }

  /**
   * Registra un InstancedMesh de pieza con capacidad total.
   * @param {string} key Clave de pieza.
   * @param {THREE.BufferGeometry} geo Geometría compartida.
   * @param {boolean} [dark] Material oscuro fijo (gafas de sol).
   * @returns {void}
   */
  _addPart(key, geo, dark = false) {
    try {
      const mat = dark
        ? new THREE.MeshLambertMaterial({ flatShading: true, color: 0xffffff })
        : this._mat;
      const mesh = new THREE.InstancedMesh(geo, mat, this.max);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, _c.set(0xffffff)); // crea instanceColor
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      this._parts.set(key, { mesh, used: 0 });
    } catch (err) { console.error('[AvatarFactory] _addPart', key, err); }
  }

  /**
   * Crea un avatar en la multitud.
   * @param {object} [options] username, skin, hairType, hairColor, outfit,
   *   outfitColor, glasses, glassesType, isUser, dance.
   * @returns {object} Handle {root, options, phase, dance, setOptions, slot}.
   * @throws {Error} Si la sala está llena (150) u options no es válido.
   */
  create(options = {}) {
    const o = normalizeAvatarOptions(options);
    if (this.avatars.length >= this.max) {
      throw new Error(`AvatarFactory.create: sala llena (${this.max})`);
    }
    const slot = this.avatars.length;
    const root = new THREE.Group(); // solo posición/rotación (sin meshes)
    root.name = '@' + o.username;
    const avatar = {
      root, slot, options: o, dance: o.dance,
      phase: Math.random() * Math.PI * 2,          // fase aleatoria real
      speed: 0.9 + Math.random() * 0.25,           // tempo ligeramente distinto
      label: null, halo: o.isUser ? this._halo : null,
      joints: null, // compat: la animación es instanciada, sin joints DOM
      setOptions: (next) => {
        try {
          avatar.options = normalizeAvatarOptions({ ...avatar.options, ...next, isUser: avatar.options.isUser });
          avatar.dance = avatar.options.dance;
          root.name = '@' + avatar.options.username;
          this.labels.draw(slot, avatar.options.username, avatar.options.isUser);
          this._rebuildInstances();
        } catch (err) { console.error('[AvatarFactory] setOptions', err); }
      },
    };
    this.avatars.push(avatar);
    if (o.isUser) this._userSlot = slot;
    this.labels.draw(slot, o.username, o.isUser);
    this._rebuildInstances();
    return avatar;
  }

  /**
   * Reasigna instancias por variante tras crear/editar (no por frame):
   * cada avatar ocupa 1 instancia en cabeza/brazos/piernas y en la
   * variante elegida de torso/pelo/gafas. Guarda el índice por avatar.
   * @returns {void}
   */
  _rebuildInstances() {
    try {
      for (const part of this._parts.values()) part.used = 0;
      for (const a of this.avatars) {
        const o = a.options;
        a._inst = {
          head: this._claim('head', SKINS[o.skin]),
          torso: this._claim(`torso${o.outfit}`, OUTFIT_COLORS[o.outfitColor]),
          hair: this._claim(`hair${o.hairType}`, HAIR_COLORS[o.hairColor]),
          armL: this._claim('armL', SKINS[o.skin]),
          armR: this._claim('armR', SKINS[o.skin]),
          legL: this._claim('legL', o.outfit === 2 ? SKINS[o.skin] : OUTFIT_COLORS[o.outfitColor]),
          legR: this._claim('legR', o.outfit === 2 ? SKINS[o.skin] : OUTFIT_COLORS[o.outfitColor]),
          glasses: o.glasses
            ? this._claim(`glasses${o.glassesType}`, o.glassesType === 3 ? 0x37e0c8 : 0x0a0a0a)
            : null,
          hairExtra: o.hairType === 1 ? this._claim('hairBack', HAIR_COLORS[o.hairColor])
            : o.hairType === 2 ? this._claim('hairTail', HAIR_COLORS[o.hairColor])
            : o.hairType === 4 ? this._claim('hairBun', HAIR_COLORS[o.hairColor]) : null,
        };
      }
      for (const part of this._parts.values()) {
        part.mesh.count = part.used;
        if (part.mesh.instanceColor) part.mesh.instanceColor.needsUpdate = true;
      }
      this.labels.mesh.count = this.avatars.length;
    } catch (err) { console.error('[AvatarFactory] _rebuildInstances', err); }
  }

  /**
   * Reserva la siguiente instancia de una pieza y fija su color.
   * @param {string} key Pieza.
   * @param {number} color Color hex de la instancia.
   * @returns {{key:string,index:number}} Referencia a la instancia.
   */
  _claim(key, color) {
    const part = this._parts.get(key);
    const index = part.used++;
    part.mesh.setColorAt(index, _c.set(color));
    return { key, index };
  }

  /**
   * Escribe la matriz de una instancia (sin asignar memoria).
   * @param {{key:string,index:number}|null} ref Instancia destino.
   * @param {number} x @param {number} y @param {number} z Posición mundo.
   * @param {number} rx @param {number} ry @param {number} rz Rotación.
   * @returns {void}
   */
  _write(ref, x, y, z, rx, ry, rz) {
    if (!ref) return;
    _p.set(x, y, z); _e.set(rx, ry, rz); _q.setFromEuler(_e);
    _m.compose(_p, _q, _s.set(1, 1, 1));
    this._parts.get(ref.key).mesh.setMatrixAt(ref.index, _m);
  }

  /**
   * Pose procedural de un avatar según su patrón de baile (5 patrones).
   * @param {object} a Avatar. @param {number} t Tiempo en segundos.
   * @returns {void}
   */
  _pose(a, t) {
    const p = t * 4.4 * a.speed + a.phase;
    const sin = Math.sin, cos = Math.cos;
    let bounce = 0, swayZ = 0, yaw = 0, headZ = 0, headX = 0;
    let armLz = 0.35, armRz = -0.35, armLx = 0, armRx = 0, legLx = 0, legRx = 0, knee = 0;
    switch (a.dance % 5) {
      case 0: // Bounce manos arriba
        bounce = Math.abs(sin(p)) * 0.17; knee = Math.abs(sin(p)) * 0.35;
        armLz = 2.55 + sin(p) * 0.45; armRz = -2.55 - cos(p) * 0.45;
        yaw = sin(p * 0.5) * 0.35; headX = sin(p * 2) * 0.08; break;
      case 1: // Sway elegante lateral
        bounce = Math.abs(cos(p)) * 0.07; swayZ = sin(p) * 0.12;
        armLz = 0.75 + sin(p) * 0.8; armRz = -0.75 + sin(p) * 0.8;
        headZ = sin(p) * 0.16; knee = Math.abs(cos(p)) * 0.15; break;
      case 2: // Giro y paso
        bounce = Math.abs(sin(p * 2)) * 0.10; yaw = sin(p * 0.5) * 0.95;
        armLx = sin(p) * 1.15; armRx = -sin(p) * 1.15;
        armLz = 0.5; armRz = -0.5;
        legLx = sin(p) * 0.5; legRx = -sin(p) * 0.5; break;
      case 3: // Perreo suave / cadera (twerk contenido, elegante)
        bounce = Math.abs(sin(p * 2)) * 0.09; swayZ = sin(p * 2) * 0.10;
        yaw = sin(p) * 0.28; headZ = -sin(p * 2) * 0.10;
        armLz = 1.15 + cos(p * 2) * 0.35; armRz = -1.15 - cos(p * 2) * 0.35;
        knee = 0.3 + Math.abs(sin(p * 2)) * 0.3; break;
      default: // 4: Salto con giro de brazos (molino)
        bounce = Math.abs(sin(p)) * 0.22; knee = Math.abs(sin(p)) * 0.45;
        armLx = p * 1.6 % (Math.PI * 2); armRx = armLx + Math.PI;
        armLz = 0.9; armRz = -0.9; yaw = sin(p * 0.25) * 0.6;
        headX = -0.12 + sin(p * 2) * 0.06; break;
    }
    const base = a.root.position, ry = a.root.rotation.y + yaw;
    const cy = cos(ry), sy = sin(ry);
    // Desplazamiento local -> mundo sin asignar vectores.
    const put = (ref, lx, ly, lz, rx, rz) => this._write(
      ref, base.x + lx * cy + lz * sy, base.y + ly + bounce,
      base.z - lx * sy + lz * cy, rx, ry, rz + swayZ);
    const inst = a._inst;
    put(inst.legL, -0.18, 0.86 - knee * 0.12, 0, legLx, 0.04);
    put(inst.legR, 0.18, 0.86 - knee * 0.12, 0, legRx, -0.04);
    put(inst.torso, 0, -knee * 0.10, 0, 0, 0);
    put(inst.head, 0, -knee * 0.10, 0, headX, headZ);
    put(inst.hair, 0, -knee * 0.10, 0, headX, headZ);
    put(inst.hairExtra, 0, -knee * 0.10, 0, headX, headZ);
    put(inst.glasses, 0, -knee * 0.10, 0, headX, headZ);
    put(inst.armL, -0.43, 1.68 - knee * 0.10, 0, armLx, armLz);
    put(inst.armR, 0.43, 1.68 - knee * 0.10, 0, armRx, armRz);
    // Etiqueta sobre la cabeza (billboard en shader).
    _p.set(base.x, base.y + 2.78 + bounce, base.z);
    _q.identity(); _m.compose(_p, _q, _s.set(1, 1, 1));
    this.labels.mesh.setMatrixAt(a.slot, _m);
  }

  /**
   * Ordena visibilidad de etiquetas: proyecta a pantalla, prioriza
   * usuario > cercanía y oculta las que se solapan (rejilla de celdas).
   * @param {THREE.Camera} camera Cámara activa.
   * @returns {void}
   */
  _orderLabels(camera) {
    try {
      const items = this._screen;
      items.length = 0;
      for (const a of this.avatars) {
        _v.copy(a.root.position); _v.y += 2.78;
        const dist = camera.position.distanceTo(_v);
        _v2.copy(_v).project(camera);
        const behind = _v2.z > 1 || _v2.z < -1;
        items.push({
          slot: a.slot, x: _v2.x, y: _v2.y, dist,
          prio: a.options.isUser ? -1e9 : dist, behind,
        });
      }
      items.sort((u, v) => u.prio - v.prio);
      const occupied = new Set();
      let shown = 0;
      for (const it of items) {
        let show = !it.behind && Math.abs(it.x) < 1.05 && Math.abs(it.y) < 1.05;
        if (show && it.prio > -1e8) { // el usuario siempre se ve
          const cell = `${Math.round(it.x * 7)}:${Math.round(it.y * 11)}`;
          if (occupied.has(cell) || shown >= 64) show = false;
          else { occupied.add(cell); shown++; }
        }
        this.labels.setVisible(it.slot, show);
      }
    } catch (err) { console.error('[AvatarFactory] _orderLabels', err); }
  }

  /**
   * Actualiza animación, halo/haz y etiquetas. Sin asignaciones/frame.
   * @param {number} t Tiempo acumulado en segundos.
   * @param {THREE.Camera} [camera] Para ordenar etiquetas (recomendado).
   * @returns {void}
   */
  update(t, camera = null) {
    try {
      for (const a of this.avatars) this._pose(a, t);
      for (const part of this._parts.values()) {
        if (part.used > 0) part.mesh.instanceMatrix.needsUpdate = true;
      }
      if (this.avatars.length) this.labels.mesh.instanceMatrix.needsUpdate = true;
      if (this._userSlot >= 0 && this.avatars[this._userSlot]) {
        const u = this.avatars[this._userSlot].root.position;
        const pulse = 1 + Math.sin(t * 3) * 0.09;
        this._halo.visible = true; this._beam.visible = true;
        this._halo.position.set(u.x, u.y + 0.07, u.z);
        this._halo.scale.set(pulse, pulse, 1);
        this._beam.position.set(u.x, u.y, u.z);
        this._beam.material.opacity = 0.13 + Math.sin(t * 2.2) * 0.045;
      }
      if (camera && t - this._labelTimer > 0.15) {
        this._labelTimer = t;
        this._orderLabels(camera);
      }
    } catch (err) { console.error('[AvatarFactory] update', err); }
  }

  /**
   * Busca un avatar por @.
   * @param {string} username Nombre con o sin @.
   * @returns {object|null} Avatar encontrado o null.
   */
  find(username) {
    try {
      if (!username) return null;
      const q = String(username).replace(/^@/, '').toLowerCase();
      return this.avatars.find((a) => a.options.username.toLowerCase() === q) || null;
    } catch (err) { console.error('[AvatarFactory] find', err); return null; }
  }

  /**
   * Estadísticas para verificar presupuesto de render en consola.
   * @returns {{avatars:number,drawCalls:number,labelTextures:number}}
   */
  stats() {
    let drawCalls = 2; // atlas etiquetas + halo/haz (si hay usuario)
    for (const part of this._parts.values()) if (part.used > 0) drawCalls++;
    return { avatars: this.avatars.length, drawCalls, labelTextures: 1 };
  }

  /** Libera geometrías, materiales, atlas y vacía la multitud. @returns {void} */
  dispose() {
    try {
      for (const part of this._parts.values()) {
        part.mesh.geometry.dispose();
        if (part.mesh.material !== this._mat) part.mesh.material.dispose();
        this.group.remove(part.mesh);
      }
      this._parts.clear();
      this._mat.dispose();
      this.labels.dispose();
      this._halo.geometry.dispose(); this._halo.material.dispose();
      this._beam.geometry.dispose(); this._beam.material.dispose();
      this.group.clear();
      this.avatars.length = 0;
      this._userSlot = -1;
    } catch (err) { console.error('[AvatarFactory] dispose', err); }
  }
}

/**
 * Compatibilidad con la API anterior (dispose de un avatar suelto):
 * en el sistema instanciado no hay recursos por avatar que liberar.
 * @param {object} _avatar Avatar (ignorado).
 * @returns {void}
 */
export function disposeAvatar(_avatar) { /* sin recursos por avatar */ }

export default AvatarFactory;
