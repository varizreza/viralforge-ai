import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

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
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { admin, user } = await userAndAdmin(req);
    if (req.method === "GET") {
      const { data, error } = await admin.from("ai_connections")
        .select("id,type,label,model,base_url,free_only,created_at")
        .eq("user_id", user.id).order("created_at", { ascending: true });
      if (error) throw error;
      return json({ connections: data || [] });
    }
    if (req.method === "POST") {
      const body = await req.json();
      const type = String(body.type || "");
      const label = String(body.label || "").trim();
      const model = String(body.model || "").trim();
      const apiKey = String(body.apiKey || "").trim();
      if (!["gemini", "groq", "openrouter", "custom"].includes(type)) return json({ error: "Unsupported provider type." }, 400);
      if (!label || !model || !apiKey || apiKey.length > 1024) return json({ error: "Label, model and API key are required." }, 400);
      if (type !== "gemini" && !String(body.baseUrl || "").startsWith("https://")) return json({ error: "Provider base URL must use HTTPS." }, 400);
      const encrypted = await encryptSecret(apiKey);
      const row = {
        user_id: user.id, type, label, model,
        base_url: type === "gemini" ? "" : String(body.baseUrl).replace(/\/$/, ""),
        free_only: Boolean(body.freeOnly), ...encrypted,
      };
      const { data, error } = await admin.from("ai_connections").insert(row)
        .select("id,type,label,model,base_url,free_only,created_at").single();
      if (error) throw error;
      return json(data, 201);
    }
    if (req.method === "DELETE") {
      const body = await req.json();
      const { error } = await admin.from("ai_connections").delete().eq("id", body.id).eq("user_id", user.id);
      if (error) throw error;
      return json({ success: true });
    }
    return json({ error: "Method not allowed." }, 405);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected server error." }, 400);
  }
});
