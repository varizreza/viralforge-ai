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
function decodeB64(value: string) { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
async function decryptSecret(ciphertext: string, ivText: string) {
  const secret = Deno.env.get("AI_KEYS_ENCRYPTION_SECRET");
  if (!secret || secret.length < 32) throw new Error("Encryption secret is not configured.");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decodeB64(ivText) }, key, decodeB64(ciphertext));
  return new TextDecoder().decode(plain);
}
async function authenticate(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Login session required.");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Error("Invalid or expired login session.");
  return { admin, user: data.user };
}
async function callGemini(model: string, apiKey: string, systemPrompt: string, prompt: string) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
  }) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `Gemini request failed (${response.status}).`);
  const output = (data.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("\n");
  if (!output) throw new Error("Gemini returned an empty response.");
  return output;
}
async function callOpenAICompatible(baseUrl: string, model: string, apiKey: string, systemPrompt: string, prompt: string, type: string) {
  const root = baseUrl.replace(/\/$/, "");
  const response = await fetch(`${root}/chat/completions`, { method: "POST", headers: {
    "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json",
    ...(type === "openrouter" ? { "HTTP-Referer": "https://varizreza.github.io/viralforge-ai/", "X-Title": "ViralForge AI" } : {}),
  }, body: JSON.stringify({ model, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: prompt }], temperature: 0.7, max_tokens: 4096 }) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || `Provider request failed (${response.status}).`);
  const content = data.choices?.[0]?.message?.content;
  const output = typeof content === "string" ? content : Array.isArray(content) ? content.map((x: { text?: string }) => x.text || "").join("\n") : "";
  if (!output) throw new Error("Provider returned an empty response.");
  return output;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "Method not allowed." }, 405);
  try {
    const { admin, user } = await authenticate(req);
    const body = await req.json(req, );
    const connectionId = String(body.providerConnectionId || "");
    const model = String(body.model || "").trim();
    const systemPrompt = String(body.systemPrompt || "You are a helpful assistant.");
    const prompt = String(body.prompt || "");
    if (!connectionId || !model || !prompt) return json(req, { error: "Provider, model and prompt are required." }, 400);
    if (prompt.length > 50000 || systemPrompt.length > 12000) return json(req, { error: "Prompt is too long." }, 413);
    const { data: connection, error } = await admin.from("ai_connections").select("type,base_url,key_ciphertext,key_iv,model")
      .eq("id", connectionId).eq("user_id", user.id).single();
    if (error || !connection) return json(req, { error: "AI connection not found for this account." }, 404);
    const apiKey = await decryptSecret(connection.key_ciphertext, connection.key_iv);
    const output = connection.type === "gemini"
      ? await callGemini(model, apiKey, systemPrompt, prompt)
      : await callOpenAICompatible(connection.base_url, model, apiKey, systemPrompt, prompt, connection.type);
    return json(req, { output, provider: connection.type, model });
  } catch (error) {
    return json(req, { error: error instanceof Error ? error.message : "Unexpected server error." }, 400);
  }
});
