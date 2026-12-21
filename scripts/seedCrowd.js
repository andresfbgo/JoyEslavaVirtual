/**
 * Joy Eslava Virtual — multitud semilla (80 avatares) para que la sala
 * nunca parezca vacía el día 1. Distribución con lógica real:
 * 52 en pista con densidad frente a cabina DJ, 16 en reservados y 12 en palcos.
 *
 * Uso navegador/cliente (fallback local):
 *   import { generateSeedCrowd } from '../../scripts/seedCrowd.js';
 *
 * Uso servidor (insertar en Supabase, SOLO con service_role fuera del cliente):
 *   SUPABASE_URL=https://TU-PROYECTO.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=... \
 *   node scripts/seedCrowd.js --insert --session=bellaqueo
 *
 * Sin claves reales en el repo. Joy Eslava, nunca EnJoy. Cero precios.
 */

const FIRST = [
  'marta', 'lucia', 'sofia', 'carmen', 'alba', 'nerea', 'paula', 'laura',
  'diego', 'hugo', 'pablo', 'marcos', 'alvaro', 'sergio', 'ruben', 'ivan',
  'claudia', 'andrea', 'beatriz', 'cristina', 'daniel', 'jorge', 'raul', 'oscar',
  'irene', 'noelia', 'silvia', 'raquel', 'fernando', 'gonzalo', 'adrian', 'victor',
];
const LAST = [
  'madrid', 'gomez', 'lopez', 'martin', 'ruiz', 'diaz', 'sanz', 'vega',
  'rios', 'mora', 'leon', 'paz', 'soler', 'cano', 'rey', 'gil',
];
const HAIR_TYPES = ['corto', 'largo', 'coleta', 'rapado'];
const OUTFITS = ['camisa', 'vestido', 'traje', 'top'];

/**
 * PRNG determinista (mulberry32) para que la semilla sea estable entre cargas.
 * @param {number} seed Semilla entera.
 * @returns {() => number} Función que devuelve [0,1).
 * @throws {Error} Si la semilla no es un número finito.
 */
export function mulberry32(seed) {
  if (!Number.isFinite(seed)) throw new Error('seedCrowd: semilla no válida');
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Genera un handle semilla único y con formato Instagram válido.
 * @param {() => number} rnd PRNG.
 * @param {Set<string>} used Handles ya usados.
 * @param {number} index Índice del avatar.
 * @returns {string} Handle sin @.
 * @throws {Error} Si no logra un handle único en 100 intentos.
 */
export function seedHandle(rnd, used, index) {
  if (typeof rnd !== 'function' || !(used instanceof Set)) {
    throw new Error('seedCrowd.seedHandle: argumentos no válidos');
  }
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const first = FIRST[Math.floor(rnd() * FIRST.length)];
    const last = LAST[Math.floor(rnd() * LAST.length)];
    const sep = rnd() < 0.55 ? '.' : '_';
    const suffix = rnd() < 0.35 ? String(Math.floor(rnd() * 90) + 10) : '';
    const handle = `${first}${sep}${last}${suffix}`.slice(0, 30);
    if (!used.has(handle)) { used.add(handle); return handle; }
  }
  const fallback = `invitado.joy${index}`;
  used.add(fallback);
  return fallback;
}

/**
 * Apariencia variada dentro de los rangos del editor (AvatarFactory).
 * @param {() => number} rnd PRNG.
 * @returns {object} Apariencia sanitizable por el backend.
 * @throws {Error} Si rnd no es función.
 */
export function seedAppearance(rnd) {
  if (typeof rnd !== 'function') throw new Error('seedCrowd.seedAppearance: rnd no válido');
  return {
    skin: Math.floor(rnd() * 5),
    hairType: HAIR_TYPES[Math.floor(rnd() * HAIR_TYPES.length)],
    hairColor: Math.floor(rnd() * 6),
    outfit: OUTFITS[Math.floor(rnd() * OUTFITS.length)],
    outfitColor: Math.floor(rnd() * 7),
    glasses: rnd() < 0.22,
  };
}

/**
 * Posición de pista con densidad frente a cabina DJ (z=-11.2):
 * el radio se sesga hacia z bajo con una distribución cuadrática.
 * @param {() => number} rnd PRNG.
 * @returns {{x:number,y:number,z:number,spotId:string}} Posición y sitio.
 * @throws {Error} Si rnd no es función.
 */
export function pistaPosition(rnd) {
  if (typeof rnd !== 'function') throw new Error('seedCrowd.pistaPosition: rnd no válido');
  const angle = rnd() * Math.PI * 2;
  const radius = Math.sqrt(rnd());
  const x = Math.cos(angle) * radius * 10.5;
  // Sesgo a cabina: mezcla la z elíptica con una z frontal (-4..2).
  const zEllipse = 2 + Math.sin(angle) * radius * 6.8;
  const zFront = -4.5 + Math.pow(rnd(), 1.6) * 6.5;
  const z = zEllipse * 0.35 + zFront * 0.65;
  const spotIndex = 1 + Math.floor(rnd() * 600);
  return { x, y: 0, z, spotId: `pista-${String(spotIndex).padStart(3, '0')}` };
}

/**
 * Posición en reservado (9 mesas en arco, como TheatreGeometry).
 * @param {() => number} rnd PRNG.
 * @param {number} index Índice dentro de reservados.
 * @returns {{x:number,y:number,z:number,spotId:string}} Posición y sitio.
 * @throws {Error} Si los argumentos no son válidos.
 */
export function reservadoPosition(rnd, index) {
  if (typeof rnd !== 'function' || !Number.isFinite(index)) {
    throw new Error('seedCrowd.reservadoPosition: argumentos no válidos');
  }
  const mesa = 1 + (index % 9);
  const sitio = 1 + Math.floor(index / 9) % 6;
  const ang = Math.PI * (0.12 + ((mesa - 1) / 8) * 0.76);
  return {
    x: Math.cos(ang) * 16.5 + Math.cos(ang + Math.PI / 2) * (sitio - 3.5) * 0.55,
    y: 0,
    z: 2 + Math.sin(ang) * 10.5 - 1.6 + Math.sin(ang + Math.PI / 2) * (sitio - 3.5) * 0.55,
    spotId: `reservado-${mesa}-${sitio}`,
  };
}

/**
 * Posición en palco (2 lados x 2 alturas x 4 palcos, como TheatreGeometry).
 * @param {() => number} rnd PRNG (reservado para jitter futuro estable).
 * @param {number} index Índice dentro de palcos.
 * @returns {{x:number,y:number,z:number,spotId:string}} Posición y sitio.
 * @throws {Error} Si los argumentos no son válidos.
 */
export function palcoPosition(rnd, index) {
  if (typeof rnd !== 'function' || !Number.isFinite(index)) {
    throw new Error('seedCrowd.palcoPosition: argumentos no válidos');
  }
  const lado = index % 2 === 0 ? 'izq' : 'der';
  const nivel = Math.floor(index / 2) % 2;
  const palco = 1 + (Math.floor(index / 4) % 4);
  const sitio = 1 + (Math.floor(index / 16) % 6);
  return {
    x: (lado === 'izq' ? -1 : 1) * 18.0,
    y: 3.38 + nivel * 3.1,
    z: -7 + (palco - 1) * 4.6 + (sitio - 3.5) * 0.55,
    spotId: `palco-${lado}-${nivel}-${palco}-${sitio}`,
  };
}

/**
 * Genera la multitud semilla completa.
 * @param {object} [options] Opciones.
 * @param {number} [options.count=80] Total de avatares.
 * @param {number} [options.seed=20261221] Semilla determinista.
 * @param {string} [options.sessionSlug='bellaqueo'] Sesión destino.
 * @returns {Array<object>} Avatares semilla listos para cliente o inserción.
 * @throws {Error} Si count no está entre 1 y 750.
 */
export function generateSeedCrowd(options = {}) {
  const { count = 80, seed = 20261221, sessionSlug = 'bellaqueo' } = options || {};
  if (!Number.isInteger(count) || count < 1 || count > 750) {
    throw new Error('seedCrowd: count debe estar entre 1 y 750');
  }
  const rnd = mulberry32(seed);
  const usedHandles = new Set();
  const usedSpots = new Set();
  // Proporción realista: 65% pista, 20% reservado, 15% palco.
  const nPista = Math.round(count * 0.65);
  const nReservado = Math.round(count * 0.20);
  const crowd = [];

  for (let i = 0; i < count; i += 1) {
    const zone = i < nPista ? 'pista'
      : i < nPista + nReservado ? 'reservado' : 'palco';
    const zoneIndex = zone === 'pista' ? i
      : zone === 'reservado' ? i - nPista : i - nPista - nReservado;
    let pos = zone === 'pista' ? pistaPosition(rnd)
      : zone === 'reservado' ? reservadoPosition(rnd, zoneIndex)
        : palcoPosition(rnd, zoneIndex);
    // Sitio único: si colisiona, avanza el índice de pista hasta hueco libre.
    let guard = 0;
    while (usedSpots.has(pos.spotId) && guard < 600) {
      guard += 1;
      if (zone === 'pista') pos = pistaPosition(rnd);
      else if (zone === 'reservado') pos = reservadoPosition(rnd, zoneIndex + guard);
      else pos = palcoPosition(rnd, zoneIndex + guard);
    }
    usedSpots.add(pos.spotId);
    crowd.push({
      handle: seedHandle(rnd, usedHandles, i),
      sessionSlug,
      zone,
      spotId: pos.spotId,
      x: Number(pos.x.toFixed(3)),
      y: Number(pos.y.toFixed(3)),
      z: Number(pos.z.toFixed(3)),
      appearance: seedAppearance(rnd),
      dance: i % 3,
      isSeed: true,
    });
  }
  return crowd;
}

/**
 * Inserta la semilla en Supabase vía REST (solo servidor, service_role).
 * @param {Array<object>} crowd Avatares de generateSeedCrowd.
 * @param {object} config {url, serviceRoleKey, sessionSlug}.
 * @returns {Promise<number>} Filas insertadas.
 * @throws {Error} Si falta configuración o Supabase rechaza la inserción.
 */
export async function insertSeedCrowd(crowd, config) {
  const { url, serviceRoleKey, sessionSlug = 'bellaqueo' } = config || {};
  if (!Array.isArray(crowd) || !url || !serviceRoleKey) {
    throw new Error('seedCrowd.insert: falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  }
  const headers = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
    Prefer: 'resolution=ignore-duplicates,return=minimal',
  };
  const sessionRes = await fetch(
    `${url}/rest/v1/sessions?slug=eq.${encodeURIComponent(sessionSlug)}&select=id`,
    { headers },
  );
  if (!sessionRes.ok) throw new Error(`seedCrowd: sesiones HTTP ${sessionRes.status}`);
  const sessions = await sessionRes.json();
  if (!sessions.length) throw new Error(`seedCrowd: sesión desconocida "${sessionSlug}"`);
  const expires = new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString();
  const rows = crowd.map((a) => ({
    handle: a.handle,
    session_id: sessions[0].id,
    spot_id: a.spotId,
    appearance: a.appearance,
    dance: a.dance,
    is_seed: true,
    expires_at: expires,
  }));
  const res = await fetch(`${url}/rest/v1/avatars`, {
    method: 'POST', headers, body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`seedCrowd: inserción HTTP ${res.status} ${detail.slice(0, 200)}`);
  }
  return rows.length;
}

/**
 * CLI: sin --insert imprime JSON; con --insert escribe en Supabase.
 * @param {string[]} argv Argumentos.
 * @returns {Promise<void>}
 * @throws {Error} Si los argumentos o la inserción fallan.
 */
export async function main(argv = []) {
  const sessionArg = argv.find((a) => a.startsWith('--session='));
  const sessionSlug = sessionArg ? sessionArg.split('=')[1] : 'bellaqueo';
  const crowd = generateSeedCrowd({ count: 80, sessionSlug });
  if (argv.includes('--insert')) {
    const inserted = await insertSeedCrowd(crowd, {
      url: process.env.SUPABASE_URL,
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      sessionSlug,
    });
    console.log(`seedCrowd: ${inserted} avatares semilla en sesión ${sessionSlug}`);
  } else {
    console.log(JSON.stringify(crowd, null, 2));
  }
}

const isNodeCli = typeof process !== 'undefined'
  && Array.isArray(process.argv)
  && process.argv[1]
  && import.meta.url.endsWith(process.argv[1].split('/').pop());

if (isNodeCli) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

export default generateSeedCrowd;
