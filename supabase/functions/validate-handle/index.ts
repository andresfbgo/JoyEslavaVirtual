import { bucketHash, corsHeaders, json, normalizeHandle, rpc } from "../_shared/joy.ts";
/** POST {handle}: valida @, anti-spam y rate-limit IP/fingerprint. */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const allowed = await rpc("edge_rate_limit", {
      p_bucket_hash: await bucketHash(req), p_action: "validate_handle",
      p_max: 30, p_window_seconds: 60,
    });
    if (allowed !== true) return json({ ok: false, error: "rate_limited" }, 429);
    const body = await req.json().catch(() => ({}));
    const local = normalizeHandle(body.handle);
    const result = await rpc("validate_handle_edge", { p_handle: local }) as { ok?: boolean; handle?: string; error?: string };
    if (!result?.ok) return json({ ok: false, error: result?.error ?? "handle_invalid" }, 422);
    return json({ ok: true, handle: result.handle ?? local });
  } catch (error) {
    const code = error instanceof Error ? error.message : "validate_failed";
    return json({ ok: false, error: code }, code.startsWith("handle_") ? 422 : 500);
  }
});
