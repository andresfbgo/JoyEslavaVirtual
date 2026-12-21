import { corsHeaders, json, rpc } from "../_shared/joy.ts";
/** Limpieza programada; exige secreto cron, nunca público. */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const expected = Deno.env.get("JOY_CRON_SECRET");
  if (!expected || req.headers.get("x-joy-cron-secret") !== expected) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  try { return json(await rpc("cleanup_joy_presence", {})); }
  catch { return json({ ok: false, error: "cleanup_failed" }, 500); }
});
