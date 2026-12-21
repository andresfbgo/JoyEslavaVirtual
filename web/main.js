const progress=(pct,text)=>{const f=document.querySelector('#joy-loading-fill');const t=document.querySelector('#joy-loading-text');if(f)f.style.width=pct+'%';if(t)t.textContent=`${text} ${pct}%`;};
progress(8,'Abriendo la sala…');
const THREE=await import('three'); progress(38,'Cargando el teatro…');
const [{TheatreGeometry},{AvatarFactory,HAIR_TYPES,OUTFITS,GLASSES_TYPES},{SessionLighting},{CameraDirector}]=await Promise.all([
 import('./scene/TheatreGeometry.js'),import('./scene/AvatarFactory.js'),
 import('./scene/SessionLighting.js'),import('./scene/CameraDirector.js')]);
progress(68,'Preparando avatares…');
const [{RadioJoyPlayer},{ConversionBar},{normalizeHandle},{generateSeedCrowd},{readAttribution}]=await Promise.all([
 import('./components/RadioJoyPlayer.js'),import('./components/ConversionBar.js'),
 import('./services/multiplayerSync.js'),import('../scripts/seedCrowd.js'),
 import('./services/attribution.js')]);
progress(86,'Encendiendo la sala…');
const attribution=readAttribution();

const $ = (s) => document.querySelector(s);
const canvas = $('#joy3d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.5 : 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07060a);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);
const theatre = new TheatreGeometry('bellaqueo'); scene.add(theatre.group);
const lighting = new SessionLighting(scene, 'bellaqueo');
const factory = new AvatarFactory(scene);
const director = new CameraDirector(camera, canvas, {
  findHandle: (h) => { try { return factory.find(normalizeHandle(h))?.root?.position || null; } catch { return null; } },
  onSession: (name) => document.querySelector(`[data-name="${name}"]`)?.click(),
});
// Población demo offline automática sin Supabase configurado: sala viva al abrir.
const supabaseConfigured = Boolean(globalThis.__JOY_SUPABASE_URL__ && globalThis.__JOY_SUPABASE_ANON_KEY__);
for (const person of generateSeedCrowd({ count: supabaseConfigured ? 40 : 80 })) {
  const a = factory.create({ username: person.handle, ...person.appearance });
  a.root.position.set(person.x, person.y, person.z);
}
const ledMaterial = createLedWallMaterial('bellaqueo');
if (theatre.ledWall) theatre.ledWall.material = ledMaterial;
const beams = [[-6,7,-10],[6,7,-10],[-4,7,4],[4,7,4]].map(([x,y,z]) => {
  const b = createMovingBeam(new THREE.Vector3(x,y,z), 'bellaqueo'); scene.add(b); return b; });
const floorReflection = createFloorReflection('bellaqueo'); scene.add(floorReflection);
const sync = new MultiplayerSync({ sessionSlug: 'bellaqueo' });
const story = new StoryCardGenerator({ renderer });
renderer._joyScene = scene; renderer._joyCamera = camera;
const radio = new RadioJoyPlayer($('#radio'), { session: 'BellaqueoLab' });
const conversion = new ConversionBar($('#conversion'), { session: 'BellaqueoLab', zone: 'Pista', attribution });
let me = null, sessionKey = 'bellaqueo', sessionName = 'BellaqueoLab', zone = 'pista';
const editor = new AvatarEditorModal(
  { skin: $('#skin'), hair: $('#hair'), outfit: $('#outfit'), glasses: $('#glasses') },
  (o) => { if (me) me.setOptions(o); });
const options = () => editor.options();
const spots = new SpotSelector(document);
$('#enter').addEventListener('click', () => {
  try {
    const handle = new OnboardingModal($('#handle'), () => {}).handle();
    zone = spots.zone();
    if (!me) me = factory.create({ username: handle, isUser: true, ...options() });
    else me.setOptions({ username: handle, ...options() });
    me.root.position.copy(theatre.spotFor(zone, 2));
    director.focusOn(me.root.position);
    conversion.update({ session: sessionName, zone: zone[0].toUpperCase() + zone.slice(1) });
    $('#status').textContent = `Estás dentro, @${handle}, en ${zone}.`;
    document.body.dataset.entered = 'true'; document.body.dataset.zone = zone;
    sync.join({ handle, zone, appearance: options() }).catch(() => {});
  } catch { $('#status').textContent = 'Ese @ no es válido. Usa letras, números, punto o guion bajo.'; }
});
  $('#' + id).addEventListener('change', () => { if (me) me.setOptions(options()); });
document.querySelectorAll('[data-session]').forEach((btn) => {
  btn.setAttribute('aria-pressed', String(btn.dataset.session === sessionKey));
  btn.addEventListener('click', () => {
    sessionKey = btn.dataset.session; sessionName = btn.dataset.name;
    lighting.setSession(sessionKey); theatre.setSession(sessionKey); radio.setSession(sessionName); setLedSession(ledMaterial, sessionKey); setBeamSession(beams, sessionKey); sync.setSession(sessionKey).catch(() => {}); hud.markSession(sessionKey);
    conversion.update({ session: sessionName, zone: zone[0].toUpperCase() + zone.slice(1) });
    document.querySelectorAll('[data-session]').forEach((b) =>
      b.setAttribute('aria-pressed', String(b === btn)));
    document.body.dataset.session = sessionKey;
  });
});
$('#handle').addEventListener('keydown', e => { if (e.key === 'Enter') $('#enter').click(); });
$('#search').addEventListener('keydown', e => { if (e.key === 'Enter') $('#searchBtn').click(); });
$('#searchBtn').addEventListener('click', () => { $('#searchBtn').dataset.hud = '1';
  try {
    const found = factory.find(normalizeHandle($('#search').value));
    if (!found) { $('#status').textContent = 'No está en la sala ahora.'; return; }
    director.focusOn(found.root.position);
    $('#status').textContent = `Ahí está @${found.options.username}.`;
    document.body.dataset.found = found.options.username;
  } catch { $('#status').textContent = 'Escribe un @ válido para buscar.'; }
});
const hud = new TopHud(
  { search: $('#search'), searchBtn: $('#searchBtn'), results: $('#searchResults'),
    sessionButtons: [...document.querySelectorAll('[data-session]')], shareBtn: $('#shareStory') },
  { onSearch: () => $('#searchBtn').dataset.hud !== '1' && document.querySelector('#searchBtn').click(),
    onSuggest: async (q) => { try { const rows = await sync.search(q.replace(/^@/, ''));
      hud.suggestions((rows || []).map((r) => r.handle || r).filter(Boolean),
        (h) => { $('#search').value = h; $('#searchBtn').click(); }); } catch {} },
    onSession: () => {}, onShare: () => story.share({ username: me?.options?.username || 'tu.usuario',
      zone: spots.label(zone), session: sessionName }).catch(() => {}) });
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  director.resize?.(w, h);
}
let resizeTimer = 0;
const queueResize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(resize, 80); };
addEventListener('resize', queueResize, { passive: true });
visualViewport?.addEventListener('resize', queueResize, { passive: true });
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); $('#status').textContent = 'La sala se ha pausado por memoria. Recarga para volver a entrar.'; });
resize();
const clock = new THREE.Clock(); let t = 0;
renderer.setAnimationLoop(() => {
  if (document.hidden) { clock.getDelta(); return; }
  const dt = Math.min(clock.getDelta(), 0.05); t += dt;
  theatre.update(t, dt); lighting.update(t, dt); factory.update(t, camera); director.update(t, dt); updateLedWall(ledMaterial, t); updateBeams(beams, t); updateFloorReflection(floorReflection, t);
  renderer.render(scene, camera);
});
window.__joy = { factory, camera, director, get me() { return me; },
  get session() { return sessionKey; }, get zone() { return zone; } };
progress(100,'Sala lista');document.querySelector('#joy-loading')?.classList.add('done');setTimeout(()=>document.querySelector('#joy-loading')?.remove(),600);document.body.dataset.ready = 'true';

window.__joy.loadStory = () => import('./components/StoryCardGenerator.js');
