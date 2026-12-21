/** Atribución UTM de Reels/web principal, saneada y persistida en sesión. */
const KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ref"];
const clean = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 80);
/** Lee UTM de la URL y las guarda solo en sessionStorage. */
export function readAttribution(search = location.search) {
  const params = new URLSearchParams(search);
  const found = {};
  for (const key of KEYS) { const value = clean(params.get(key)); if (value) found[key] = value; }
  try {
    if (Object.keys(found).length) sessionStorage.setItem("joy-attribution", JSON.stringify(found));
    return { ...JSON.parse(sessionStorage.getItem("joy-attribution") || "{}"), ...found };
  } catch { return found; }
}
/** Añade UTM a un enlace saliente sin pisar parámetros existentes. */
export function withAttribution(url, attribution = {}) {
  try {
    const target = new URL(url, location.href);
    for (const key of KEYS) if (attribution[key] && !target.searchParams.has(key)) {
      target.searchParams.set(key, attribution[key]);
    }
    if (!target.searchParams.has("utm_source")) target.searchParams.set("utm_source", "joy_virtual");
    if (!target.searchParams.has("utm_medium")) target.searchParams.set("utm_medium", "virtual_room");
    return target.toString();
  } catch { return url; }
}
/** Referencia corta para mensaje WhatsApp: qué reel convirtió. */
export function attributionRef(attribution = {}) {
  return [attribution.utm_campaign, attribution.utm_content, attribution.ref]
    .filter(Boolean).join("/") || "joy-virtual";
}
