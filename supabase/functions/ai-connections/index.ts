import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set(
  (Deno.env.get("VIRALFORGE_ALLOWED_ORIGINS") || "https://varizreza.github.io,http://localhost:8080")
    .split(",").map(origin => origin.trim()).filter(Boolean),
);
function cors(req: Request) {
  const origin = req.headers.get("Origin") || "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

function normalizeProviderBaseUrl(type: string, raw: string) {
  if (type === "gemini") return "";
  const value = raw.trim();
  const known: Record<string, string> = {
    groq: "https://api.groq.com/openai/v1",
    openrouter: "https://openrouter.ai/api/v1",
  };
  if (known[type]) {
    if (value.replace(/\/$/, "") !== known[type]) throw new Error("Use the official HTTPS endpoint for this provider.");
    return known[type];
  }
  if (type !== "custom") throw new Error("Unsupported provider type.");
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  const blocked = host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
    host.endsWith(".internal") || host === "metadata.google.internal" ||
    /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(host) ||
    host === "0.0.0.0" || host === "::1";
  if (url.protocol !== "https:" || blocked || url.username || url.password || url.search || url.hash || (url.port && url.port !== "443")) {
    throw new Error("Custom provider must be a public HTTPS endpoint on port 443. Local/private hosts are blocked.");
  }
  return url.toString().replace(/\/$/, "");
}

async function cryptoKey() {
  const secret = Deno.env.get("AI_KEYS_ENCRYPTION_SECRET");
  if (!secret || secret.length < 32) throw new Error("AI_KEYS_ENCRYPTION_SECRET must be at least 32 characters.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}
async function encryptSecret(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await cryptoKey();
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return { key_iv: b64(iv), key_ciphertext: b64(new Uint8Array(encrypted)) };
}
async function userAndAdmin(req: Request) {
  const auth = req.headers.get("Authorization") || "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Missing bearer token.");
  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Error("Invalid or expired login session.");
  return { admin, user: data.user };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  try {
    const { admin, user } = await userAndAdmin(req);
    if (req.method === "GET") {
      const { data, error } = await admin.from("ai_connections")
        .select("id,type,label,model,base_url,free_only,created_at")
        .eq("user_id", user.id).order("created_at", { ascending: true });
      if (error) throw error;
      return json(req, { connections: data || [] });
    }
    if (req.method === "POST") {
      const body = await req.json(req, );
      const type = String(body.type || "");
      const label = String(body.label || "").trim();
      const model = String(body.model || "").trim();
      const apiKey = String(body.apiKey || "").trim();
      if (!["gemini", "groq", "openrouter", "custom"].includes(type)) return json(req, { error: "Unsupported provider type." }, 400);
      if (!label || !model || !apiKey || apiKey.length > 1024) return json(req, { error: "Label, model and API key are required." }, 400);
      let baseUrl = "";
      try { baseUrl = normalizeProviderBaseUrl(type, String(body.baseUrl || "")); }
      catch (error) { return json(req, { error: error instanceof Error ? error.message : "Invalid provider URL." }, 400); }
      const encrypted = await encryptSecret(apiKey);
      const row = {
        user_id: user.id, type, label, model,
        base_url: baseUrl,
        free_only: Boolean(body.freeOnly), ...encrypted,
      };
      const { data, error } = await admin.from("ai_connections").insert(row)
        .select("id,type,label,model,base_url,free_only,created_at").single();
      if (error) throw error;
      return json(req, data, 201);
    }
    if (req.method === "DELETE") {
      const body = await req.json(req, );
      const { error } = await admin.from("ai_connections").delete().eq("id", body.id).eq("user_id", user.id);
      if (error) throw error;
      return json(req, { success: true });
    }
    return json(req, { error: "Method not allowed." }, 405);
  } catch (error) {
    return json(req, { error: error instanceof Error ? error.message : "Unexpected server error." }, 400);
  }
});
