// Joy Eslava Virtual — teatro oval low-poly (negro/dorado, clásico).
// Optimizado móvil: geometrías compartidas, materiales compartidos,
// InstancedMesh para columnas/luces, sin sombras dinámicas.
import * as THREE from 'three';
import { createLedWallMaterial, LED_SESSIONS, updateLedWall } from './shaders/ledWallShader.js';

const MAT = {
  black: new THREE.MeshLambertMaterial({ color: 0x0b0b10 }),
  wall: new THREE.MeshLambertMaterial({ color: 0x17141d }),
  gold: new THREE.MeshLambertMaterial({ color: 0xc9a24b, emissive: 0x332200 }),
  floor: new THREE.MeshLambertMaterial({ color: 0x141018 }),
  stage: new THREE.MeshLambertMaterial({ color: 0x1d1826 }),
  sofa: new THREE.MeshLambertMaterial({ color: 0x2a1220 }),
  table: new THREE.MeshLambertMaterial({ color: 0x201a14 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x241a08 }),
};
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);

function box(mat, sx, sy, sz, x, y, z, ry = 0) {
  const m = new THREE.Mesh(BOX, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.y = ry;
  return m;
}
function cyl(mat, r, h, x, y, z) {
  const m = new THREE.Mesh(CYL, mat);
  m.scale.set(r * 2, h, r * 2); m.position.set(x, y, z);
  return m;
}
function textSprite(text, w = 12, h = 1.6, fg = '#e8c97a') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 140;
  const g = c.getContext('2d');
  g.font = '600 84px Georgia, "Times New Roman", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg;
  g.fillText(text, 512, 74);
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 2;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(w, h, 1);
  return s;
}

/** Teatro oval de Joy Eslava: pista, escenario, DJ, palcos y reservados. */
export class TheatreGeometry {
  constructor(session = 'bellaqueo') {
    if (!LED_SESSIONS[session]) throw new Error(`TheatreGeometry: sesión desconocida "${session}"`);
    this.session = session;
    this.ledMaterial = createLedWallMaterial(session);
    this._ledFrom = null; this._ledTo = null; this._ledBlend = 1;
    this.group = new THREE.Group();
    this.group.name = 'JoyEslavaTheatre';
    this.reservadoSpots = [];
    this.palcoSpots = [];
    this.pistaSpots = [];
    this.#build();
  }
  #build() {
    const g = this.group;
    // Suelo ovalado y pista central
    const floor = cyl(MAT.floor, 1, 0.2, 0, -0.1, 0);
    floor.scale.set(44, 0.2, 30); g.add(floor);
    const pista = cyl(MAT.stage, 1, 0.06, 0, 0.03, 2);
    pista.scale.set(24, 0.06, 16); g.add(pista);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(11.6, 0.07, 6, 64), MAT.gold);
    ring.rotation.x = Math.PI / 2; ring.scale.set(1, 0.68, 1); ring.position.set(0, 0.09, 2);
    g.add(ring);
    // Pared ovalada por segmentos (clásico, sin geometría pesada)
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const x = Math.cos(a) * 21.5, z = Math.sin(a) * 14.5;
      if (z < -11 && Math.abs(x) < 9) continue; // hueco escenario
      g.add(box(MAT.wall, 4.1, 11, 0.5, x, 5.5, z, -a + Math.PI / 2));
      g.add(box(MAT.gold, 4.1, 0.18, 0.56, x, 8.6, z, -a + Math.PI / 2));
      g.add(box(MAT.gold, 4.1, 0.14, 0.56, x, 3.4, z, -a + Math.PI / 2));
    }
    // Columnas doradas instanciadas
    const cols = new THREE.InstancedMesh(CYL, MAT.gold, 16);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      m4.makeScale(0.7, 10, 0.7).setPosition(Math.cos(a) * 20.4, 5, Math.sin(a) * 13.6);
      cols.setMatrixAt(i, m4);
    }
    g.add(cols);
    // Escenario + arco + pantalla + cabina DJ elevada
    g.add(box(MAT.stage, 17, 1.1, 6, 0, 0.55, -11.5));
    g.add(box(MAT.gold, 17.4, 0.22, 6.2, 0, 1.16, -11.5));
    const arch = new THREE.Mesh(new THREE.TorusGeometry(8.4, 0.32, 8, 40, Math.PI), MAT.gold);
    arch.position.set(0, 1.2, -13.6); g.add(arch);
    g.add(box(MAT.screen, 13, 5.4, 0.3, 0, 5.2, -14.2));
    // Pantalla LED: plano listo para ledWallShader (sustituir material).
    this.ledWall = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 5.1), this.ledMaterial);
    this.ledWall.position.set(0, 5.2, -14.0); this.ledWall.name = 'ledWall'; g.add(this.ledWall);
    const sign = textSprite('JOY  ESLAVA', 12, 1.7); sign.position.set(0, 8.6, -13.8); g.add(sign);
    g.add(box(MAT.black, 5.4, 1.5, 2.2, 0, 1.85, -11.2));           // cabina
    g.add(box(MAT.gold, 5.6, 0.16, 2.4, 0, 2.66, -11.2));
    g.add(box(MAT.black, 1.1, 3.4, 1.1, -7.4, 2.8, -11.6));        // torres sonido
    g.add(box(MAT.black, 1.1, 3.4, 1.1, 7.4, 2.8, -11.6));
    // Bola de espejos
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1),
      new THREE.MeshLambertMaterial({ color: 0xd8d8e8, emissive: 0x222233, flatShading: true }));
    ball.position.set(0, 9.4, 1); ball.name = 'mirrorBall'; g.add(ball);
    this.mirrorBall = ball;
    // Palcos laterales en dos alturas
    for (const side of [-1, 1]) for (const level of [0, 1]) {
      const y = 3.2 + level * 3.1;
      for (let i = 0; i < 4; i++) {
        const z = -7 + i * 4.6, x = side * 18.6;
        g.add(box(MAT.wall, 3.4, 0.35, 4.2, x, y, z));
        g.add(box(MAT.gold, 0.22, 1.0, 4.2, x - side * 1.7, y + 0.65, z)); // barandilla
        g.add(box(MAT.sofa, 1.1, 0.9, 3.2, x + side * 0.7, y + 0.6, z));
        this.palcoSpots.push(new THREE.Vector3(x - side * 0.6, y + 0.18, z));
      }
    }
    // Reservados con mesa, sofá y botella
    const bottleGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.55, 8);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.12 + (i / 8) * 0.76); // arco frontal/lateral
      const x = Math.cos(a) * 16.5, z = 2 + Math.sin(a) * 10.5;
      const ry = Math.atan2(-x, 2 - z);
      const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry;
      grp.add(box(MAT.sofa, 3.2, 0.9, 1.1, 0, 0.45, 1.1));
      grp.add(box(MAT.sofa, 3.2, 1.1, 0.35, 0, 0.95, 1.55));
      grp.add(cyl(MAT.table, 0.85, 0.75, 0, 0.38, 0));
      grp.add(cyl(MAT.gold, 0.9, 0.07, 0, 0.79, 0));
      const bottle = new THREE.Mesh(bottleGeo, MAT.gold); bottle.position.set(0.25, 1.1, 0.1);
      grp.add(bottle); g.add(grp);
      this.reservadoSpots.push(new THREE.Vector3(x, 0, z - 1.6));
    }

    // --- Detalle premium: capiteles, molduras, escaleras, balaustres,
    // cubiteras con botellas y cordones de terciopelo (geometrías compartidas).
    const velvet = new THREE.MeshLambertMaterial({ color: 0x5a0f1e, emissive: 0x1a0208 });
    const ice = new THREE.MeshLambertMaterial({ color: 0xb8c8d8, emissive: 0x111820, flatShading: true });
    for (let i = 0; i < 16; i++) { // capiteles y basas de columnas
      const a = (i / 16) * Math.PI * 2, x = Math.cos(a) * 20.4, z = Math.sin(a) * 13.6;
      g.add(box(MAT.gold, 1.1, 0.35, 1.1, x, 9.9, z, -a));
      g.add(box(MAT.gold, 1.1, 0.35, 1.1, x, 0.25, z, -a));
    }
    for (const side of [-1, 1]) {
      // Escaleras laterales a palcos (8 peldaños con pasamanos dorado)
      for (let i = 0; i < 8; i++)
        g.add(box(MAT.stage, 2.2, 0.22, 0.9, side * 17.8, 0.35 + i * 0.4, 10.5 - i * 0.85));
      const rail = cyl(MAT.gold, 0.05, 7.6, side * 16.8, 2.2, 7.4);
      rail.rotation.x = 1.08; g.add(rail);
      // Balaustres de barandilla de palcos, instanciados
      const bal = new THREE.InstancedMesh(CYL, MAT.gold, 64);
      const m4b = new THREE.Matrix4(); let bi = 0;
      for (const level of [0, 1]) for (let i = 0; i < 32; i++) {
        m4b.makeScale(0.09, 0.95, 0.09).setPosition(side * 16.9, 3.85 + level * 3.1, -9 + i * 0.58);
        bal.setMatrixAt(bi++, m4b);
      }
      g.add(bal);
      // Moldura corrida dorada bajo cada nivel de palco
      g.add(box(MAT.gold, 0.3, 0.18, 19, side * 16.85, 3.05, 0));
      g.add(box(MAT.gold, 0.3, 0.18, 19, side * 16.85, 6.15, 0));
    }
    // Cubiteras con hielo y botellas + cordón de terciopelo por reservado
    const bucketGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.42, 10);
    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.95, 8);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.12 + (i / 8) * 0.76);
      const x = Math.cos(a) * 16.5, z = 2 + Math.sin(a) * 10.5;
      const bucket = new THREE.Mesh(bucketGeo, ice); bucket.position.set(x - 0.45, 1.03, z); g.add(bucket);
      for (const dx of [-1.7, 1.7]) { // postes dorados del cordón
        const post = new THREE.Mesh(postGeo, MAT.gold);
        post.position.set(x + dx, 0.48, z - 1.9); g.add(post);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), MAT.gold);
        knob.position.set(x + dx, 0.99, z - 1.9); g.add(knob);
      }
      // Cordón: curva catenaria aproximada con tubo
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(x - 1.7, 0.92, z - 1.9),
        new THREE.Vector3(x, 0.55, z - 1.9),
        new THREE.Vector3(x + 1.7, 0.92, z - 1.9));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.045, 6), velvet));
    }
    // Sitios de pista (rejilla con jitter determinista)
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd());
      this.pistaSpots.push(new THREE.Vector3(Math.cos(a) * r * 10.5, 0, 2 + Math.sin(a) * r * 6.8));
    }
  }
  /**
   * Sitio libre por zona.
   * @param {string} zone pista|reservado|palco
   * @param {number} [index=0] Índice del sitio.
   * @returns {THREE.Vector3} Posición del sitio.
   * @throws {Error} Si la zona no existe.
   */
  spotFor(zone, index = 0) {
    if (!['pista','reservado','palco'].includes(zone)) throw new Error(`TheatreGeometry: zona desconocida "${zone}"`);
    const list = zone === 'palco' ? this.palcoSpots
      : zone === 'reservado' ? this.reservadoSpots : this.pistaSpots;
    return list[Math.abs(index) % list.length].clone();
  }
  /** Cambia sesión LED con transición suave de color/velocidad. @param {string} session */
  setSession(session) {
    const cfg = LED_SESSIONS[session];
    if (!cfg) throw new Error(`TheatreGeometry: sesión desconocida "${session}"`);
    const u = this.ledMaterial.uniforms;
    this._ledFrom = { a: u.uA.value.clone(), b: u.uB.value.clone(), speed: u.uSpeed.value, pattern: u.uPattern.value };
    this._ledTo = cfg; this._ledBlend = 0; this.session = session;
  }
  /** @param {number} t Segundos acumulados. @param {number} [dt] Delta. */
  update(t, dt = 0.016) {
    if (this.mirrorBall) this.mirrorBall.rotation.y = t * 0.35;
    if (this._ledBlend < 1 && this._ledFrom && this._ledTo) {
      this._ledBlend = Math.min(1, this._ledBlend + Math.min(dt, 0.05) / 1.6);
      const k = this._ledBlend * this._ledBlend * (3 - 2 * this._ledBlend);
      const u = this.ledMaterial.uniforms;
      u.uA.value.copy(this._ledFrom.a).lerp(this._ledTo.a, k);
      u.uB.value.copy(this._ledFrom.b).lerp(this._ledTo.b, k);
      u.uSpeed.value = this._ledFrom.speed + (this._ledTo.speed - this._ledFrom.speed) * k;
      if (this._ledBlend >= 0.5) u.uPattern.value = this._ledTo.pattern;
    }
    updateLedWall(this.ledMaterial, t);
  }
  /** Libera geometrías/materiales/texturas propios; BOX/CYL y MAT compartidos se conservan para reutilizar la escena. */
  dispose() {
    try {
      this.group.traverse(o => {
        if (o.geometry && o.geometry !== BOX && o.geometry !== CYL) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        mats.forEach(m => { if (!Object.values(MAT).includes(m)) { m.map?.dispose?.(); m.dispose?.(); } });
        if (o.isInstancedMesh) o.dispose?.();
      });
      this.group.removeFromParent(); this.group.clear();
    } catch (e) { console.error('[TheatreGeometry] dispose', e); }
  }
}
export default TheatreGeometry;
