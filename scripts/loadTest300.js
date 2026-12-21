#!/usr/bin/env node
/** Carga sintética 300 clientes contra RPC join_room/search/leave.
 * Uso: SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/loadTest300.js --clients=300 --session=bellaqueo
 * Sin claves: dry-run local, no toca red. Nunca service_role aquí. */
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v = "true"] = a.replace(/^--/, "").split("="); return [k, v];
}));
const clients = Math.min(1000, Math.max(1, Number(args.clients || 300)));
const session = args.session || "bellaqueo";
const zones = ["pista", "reservado", "palco"];
const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const anon = process.env.SUPABASE_ANON_KEY || "";
const percentile = (values, p) => values.length
  ? [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] : 0;
async function rpc(name, body) {
  const started = performance.now();
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: anon, Authorization: `Bearer ${anon}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data, ms: performance.now() - started };
}
async function client(i) {
  const handle = `carga${Date.now().toString(36)}_${i}`;
  const join = await rpc("join_room", {
    p_handle: handle, p_session_slug: session, p_zone: zones[i % 3],
    p_appearance: { skin: i % 6, hairType: "corto", outfit: "camisa", glasses: i % 4 === 0 },
    p_dance: i % 5,
  });
  const row = Array.isArray(join.data) ? join.data[0] : join.data;
  let searchMs = 0, leaveOk = false;
  if (join.ok) {
    const search = await rpc("search_handles", { p_session_slug: session, p_query: handle.slice(0, 8), p_limit: 8 });
    searchMs = search.ms;
    if (row?.avatar_id && row?.client_token) {
      leaveOk = (await rpc("leave_room", { p_avatar_id: row.avatar_id, p_client_token: row.client_token })).ok;
    }
  }
  return { ok: join.ok, status: join.status, joinMs: join.ms, searchMs, leaveOk };
}
if (!url || !anon) {
  console.log(JSON.stringify({ dryRun: true, clients, session,
    note: "Define SUPABASE_URL y SUPABASE_ANON_KEY para carga real; no se tocó red." }, null, 2));
  process.exit(0);
}
const started = Date.now();
const results = await Promise.all(Array.from({ length: clients }, (_, i) => client(i)
  .catch((error) => ({ ok: false, status: 0, joinMs: 0, searchMs: 0, leaveOk: false, error: String(error) }))));
const ok = results.filter((r) => r.ok);
console.log(JSON.stringify({
  clients, session, ok: ok.length, failed: clients - ok.length,
  leaveOk: results.filter((r) => r.leaveOk).length,
  joinP50Ms: Math.round(percentile(ok.map((r) => r.joinMs), .5)),
  joinP95Ms: Math.round(percentile(ok.map((r) => r.joinMs), .95)),
  searchP95Ms: Math.round(percentile(ok.map((r) => r.searchMs), .95)),
  totalMs: Date.now() - started,
  statuses: Object.fromEntries([...new Set(results.map((r) => r.status))]
    .map((s) => [s, results.filter((r) => r.status === s).length])),
}, null, 2));
process.exit(ok.length === clients ? 0 : 1);
