/** Utilidades compartidas Edge Functions Joy Eslava Virtual. */
export const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("JOY_ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-joy-fingerprint",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
export const HANDLE_REGEX = /^[a-z0-9_]([a-z0-9._]{0,28}[a-z0-9_])?$/;
const BLOCKED = ["admin","joyeslava","soporte","support","freefollowers","crypto","casino","viagra","puta","mierda","cabron","gilipollas","fuck","shit","bitch"];
/** Normaliza @handle o lanza Error con código estable. */
export function normalizeHandle(raw: unknown): string {
  const handle = String(raw ?? "").trim().replace(/^@+/, "").toLowerCase();
  if (!HANDLE_REGEX.test(handle) || handle.includes("..")) throw new Error("handle_invalid");
  if (BLOCKED.some((word) => handle.includes(word))) throw new Error("handle_blocked");
  return handle;
}
/** SHA-256 hex de IP+fingerprint+sal diaria; nunca guardar IP en claro. */
export async function bucketHash(req: Request): Promise<string> {
  const ip = (req.headers.get("x-forwarded-for") ?? req.headers.get("x-real-ip") ?? "unknown").split(",")[0].trim();
  const fingerprint = (req.headers.get("x-joy-fingerprint") ?? "none").slice(0, 128);
  const salt = Deno.env.get("JOY_RATE_LIMIT_SALT") ?? "joy";
  const day = new Date().toISOString().slice(0, 10);
  const bytes = new TextEncoder().encode(`${ip}:${fingerprint}:${salt}:${day}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** Respuesta JSON con CORS y no-store. */
export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}
/** Cliente REST mínimo service_role para RPC internas; clave solo en Edge. */
export async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("supabase_env_missing");
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`rpc_${name}_failed_${res.status}`);
  return data;
}
