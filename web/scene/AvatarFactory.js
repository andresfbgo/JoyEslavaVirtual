// Joy Eslava Virtual — avatares 3D low-poly editables, 3 bailes desfasados,
// etiqueta @ en sprite de canvas (1 textura por avatar, sin DOM por frame).
import * as THREE from 'three';

export const SKINS = [0xf2c9a4, 0xe0ac82, 0xc68642, 0x8d5524, 0x5c3836];
export const HAIR_COLORS = [0x14100c, 0x3a2415, 0x7a4a21, 0xc9a24b, 0xd8d8d8, 0x8a2be2];
export const OUTFIT_COLORS = [0x111116, 0x7a1020, 0xc9a24b, 0x1c3a6e, 0x0e5a4a, 0xe8e0d0, 0xb03060];
export const HAIR_TYPES = ['corto', 'largo', 'coleta', 'rapado'];
export const OUTFITS = ['camisa', 'vestido', 'traje', 'top'];

const lam = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
const GEO = {
  head: new THREE.IcosahedronGeometry(0.34, 0),
  torso: new THREE.CylinderGeometry(0.30, 0.42, 0.95, 7),
  skirt: new THREE.CylinderGeometry(0.34, 0.62, 0.8, 8),
  arm: new THREE.CylinderGeometry(0.11, 0.09, 0.78, 6),
  leg: new THREE.CylinderGeometry(0.14, 0.11, 0.85, 6),
  hairCap: new THREE.IcosahedronGeometry(0.37, 0),
  hairLong: new THREE.BoxGeometry(0.62, 0.95, 0.24),
  glasses: new THREE.BoxGeometry(0.56, 0.16, 0.1),
  halo: new THREE.TorusGeometry(0.75, 0.05, 6, 28),
};

const GLASSES_MAT = lam(0x0a0a0a);
/** Libera materiales/texturas propios de un avatar (geometrías GEO compartidas: no). */
export function disposeAvatar(avatar){try{avatar?.root?.traverse(o=>{if(o.isSprite){o.material?.map?.dispose();o.material?.dispose();}else if(o.material&&o.material!==GLASSES_MAT){o.material.map?.dispose?.();o.material.dispose?.();}});}catch(e){console.error('[AvatarFactory] dispose',e);}}
function labelSprite(username, isUser) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 80;
  const g = c.getContext('2d');
  const text = '@' + String(username || 'invitado').replace(/^@/, '').slice(0, 24);
  g.font = '700 40px system-ui, sans-serif';
  const w = Math.min(368, g.measureText(text).width + 36);
  g.fillStyle = isUser ? 'rgba(90,64,8,.92)' : 'rgba(8,8,14,.78)';
  g.beginPath(); g.roundRect((384 - w) / 2, 12, w, 56, 28); g.fill();
  g.strokeStyle = isUser ? '#e8c97a' : 'rgba(232,201,122,.45)'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 192, 42);
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 2;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(1.9, 0.4, 1); s.position.y = 2.55;
  return s;
}

/** Fábrica de avatares low-poly editables con etiqueta @ y 3 bailes. */
export class AvatarFactory {
  constructor() { this.avatars = []; }
  /**
   * Crea un avatar editable.
   * @param {object} [options] username, skin, hairType, hairColor, outfit, outfitColor, glasses, isUser, dance.
   * @returns {object} Avatar con root, joints, label y setOptions.
   * @throws {Error} Si options no es un objeto.
   */
  create(options = {}) {
    if (!options || typeof options !== 'object') throw new Error('AvatarFactory.create: options no válido');
    const o = Object.assign({
      username: 'invitado', skin: 1, hairType: 'corto', hairColor: 0,
      outfit: 'camisa', outfitColor: 0, glasses: false, isUser: false, dance: 0,
    }, options);
    const root = new THREE.Group();
    const body = new THREE.Group(); root.add(body);
    const skinMat = lam(SKINS[o.skin % SKINS.length]);
    const hairMat = lam(HAIR_COLORS[o.hairColor % HAIR_COLORS.length]);
    const outfitMat = lam(OUTFIT_COLORS[o.outfitColor % OUTFIT_COLORS.length]);
    const parts = { skinMat, hairMat, outfitMat };
    const legL = new THREE.Mesh(GEO.leg, outfitMat); legL.position.set(-0.18, 0.43, 0);
    const legR = legL.clone(); legR.position.x = 0.18;
    const torso = new THREE.Mesh(o.outfit === 'vestido' ? GEO.skirt : GEO.torso, outfitMat);
    torso.position.y = o.outfit === 'vestido' ? 1.05 : 1.32;
    const head = new THREE.Mesh(GEO.head, skinMat); head.position.y = 2.08; head.scale.y = 1.12;
    const armL = new THREE.Group(); armL.position.set(-0.42, 1.68, 0);
    const armLm = new THREE.Mesh(GEO.arm, skinMat); armLm.position.y = -0.36; armL.add(armLm);
    const armR = armL.clone(); armR.position.x = 0.42;
    const hair = new THREE.Group(); hair.position.y = 2.22;
    if (o.hairType !== 'rapado') {
      const cap = new THREE.Mesh(GEO.hairCap, hairMat);
      cap.scale.set(1, 0.72, 1); cap.position.y = 0.1; hair.add(cap);
      if (o.hairType === 'largo') {
        const back = new THREE.Mesh(GEO.hairLong, hairMat);
        back.position.set(0, -0.42, -0.24); hair.add(back);
      }
      if (o.hairType === 'coleta') {
        const tail = new THREE.Mesh(GEO.hairLong, hairMat);
        tail.scale.set(0.4, 0.8, 0.5); tail.position.set(0, -0.3, -0.36);
        tail.rotation.x = 0.35; hair.add(tail);
      }
    }
    const glasses = new THREE.Mesh(GEO.glasses, GLASSES_MAT);
    glasses.position.set(0, 2.12, 0.3); glasses.visible = !!o.glasses;
    body.add(legL, legR, torso, head, armL, armR, hair, glasses);
    let halo = null;
    if (o.isUser) {
      halo = new THREE.Mesh(GEO.halo, new THREE.MeshBasicMaterial({ color: 0xe8c97a }));
      halo.rotation.x = Math.PI / 2; halo.position.y = 0.06; root.add(halo);
    }
    const label = labelSprite(o.username, o.isUser); root.add(label);
    const avatar = {
      root, body, label, halo, options: o,
      joints: { armL, armR, legL, legR, head, torso },
      phase: (this.avatars.length * 0.618) % (Math.PI * 2),
      dance: o.dance % 3,
      setOptions(next) { // reconstruye solo lo editable, conserva posición
        const pos = root.position.clone(), ry = root.rotation.y;
        const fresh = new AvatarFactory().create({ ...o, ...next, isUser: o.isUser });
        disposeAvatar(avatar); root.clear(); root.add(...fresh.root.children);
        root.position.copy(pos); root.rotation.y = ry;
        Object.assign(avatar, { body: fresh.body, label: fresh.label, halo: fresh.halo, joints: fresh.joints, options: fresh.options });
      },
    };
    this.avatars.push(avatar);
    return avatar;
  }
  // dt en segundos, t acumulado. Sin asignaciones por frame.
  /** @param {number} t Tiempo acumulado en segundos. */
  update(t) {
    for (const a of this.avatars) {
      const p = t * 4.4 + a.phase, j = a.joints;
      if (a.dance === 0) {           // bounce con brazos arriba
        a.body.position.y = Math.abs(Math.sin(p)) * 0.16;
        j.armL.rotation.z = 2.5 + Math.sin(p) * 0.5;
        j.armR.rotation.z = -2.5 - Math.cos(p) * 0.5;
        a.body.rotation.y = Math.sin(p * 0.5) * 0.35;
      } else if (a.dance === 1) {    // sway lateral elegante
        a.body.position.y = Math.abs(Math.cos(p)) * 0.07;
        a.body.rotation.z = Math.sin(p) * 0.12;
        j.armL.rotation.z = 0.7 + Math.sin(p) * 0.8;
        j.armR.rotation.z = -0.7 + Math.sin(p) * 0.8;
        j.head.rotation.z = Math.sin(p) * 0.15;
      } else {                        // giro y paso
        a.body.position.y = Math.abs(Math.sin(p * 2)) * 0.1;
        a.body.rotation.y = Math.sin(p * 0.5) * 0.9;
        j.armL.rotation.x = Math.sin(p) * 1.1;
        j.armR.rotation.x = -Math.sin(p) * 1.1;
        j.legL.rotation.x = Math.sin(p) * 0.45;
        j.legR.rotation.x = -Math.sin(p) * 0.45;
      }
      if (a.halo) { const s = 1 + Math.sin(t * 3) * 0.08; a.halo.scale.set(s, s, 1); }
    }
  }
  /**
   * Busca un avatar por @.
   * @param {string} username Nombre con o sin @.
   * @returns {object|null} Avatar encontrado o null.
   */
  /** Libera todos los avatares y vacía la lista. */
  dispose(){this.avatars.forEach(disposeAvatar);this.avatars.length=0;}
  find(username) {
    if (!username) return null;
    const q = String(username).replace(/^@/, '').toLowerCase();
    return this.avatars.find(a => a.options.username.toLowerCase() === q) || null;
  }
}
export default AvatarFactory;
