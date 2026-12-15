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

const allowedGeo = new Set(["ID","US","MY","SG","PH","TH","VN","GB","IN","AU","CA","JP","KR","BR","DE","FR","NL","NZ"]);
const cache = new Map<string, { at: number; trends: unknown[] }>();
const CACHE_MS = 5 * 60 * 1000;

function decodeXml(value: string) {
  return value
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (_, code) => {
      const hex = String(code).toLowerCase().startsWith("x");
      const number = Number.parseInt(hex ? String(code).slice(1) : String(code), hex ? 16 : 10);
      try { return Number.isFinite(number) ? String.fromCodePoint(number) : ""; } catch { return ""; }
    })
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/<[^>]*>/g, "").trim();
}
function tag(block: string, name: string) {
  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(new RegExp("<" + safe + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + safe + "\\s*>", "i"));
  return match ? decodeXml(match[1]) : "";
}
function safeHttps(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch { return ""; }
}
function parseFeed(xml: string) {
  const items = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(match => {
    const block = match[1];
    const news = [...block.matchAll(/<ht:news_item\b[^>]*>([\s\S]*?)<\/ht:news_item>/gi)]
      .map(entry => {
        const n = entry[1];
        return {
          title: tag(n, "ht:news_item_title"),
          source: tag(n, "ht:news_item_source"),
          url: safeHttps(tag(n, "ht:news_item_url")),
        };
      }).filter(n => n.title && n.url).slice(0, 3);
    return {
      title: tag(block, "title"),
      approxTraffic: tag(block, "ht:approx_traffic"),
      publishedAt: tag(block, "pubDate"),
      news,
    };
  }).filter(item => item.title);
  return items.slice(0, 20);
}
async function authenticate(req: Request) {
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Login workspace diperlukan.");
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Error("Sesi tidak valid atau sudah berakhir.");
  return data.user;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "GET") return json(req, { error: "Method not allowed." }, 405);
  try {
    await authenticate(req);
    const geo = (new URL(req.url).searchParams.get("geo") || "ID").toUpperCase();
    if (!allowedGeo.has(geo)) return json(req, { error: "Kode wilayah belum didukung." }, 400);

    const cached = cache.get(geo);
    if (cached && Date.now() - cached.at < CACHE_MS) {
      return json(req, { geo, source: "Google Trends Trending Now RSS", fetchedAt: new Date(cached.at).toISOString(), cached: true, trends: cached.trends });
    }

    const response = await fetch("https://trends.google.com/trending/rss?geo=" + encodeURIComponent(geo), {
      headers: { "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8", "User-Agent": "Mozilla/5.0 (compatible; ViralForgeAI/1.0)" },
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return json(req, { error: response.status === 429 ? "Google Trends sedang membatasi permintaan. Coba lagi beberapa menit." : "Feed Google Trends gagal diambil (HTTP " + response.status + ")." }, 502);
    const xml = await response.text();
    if (!xml.includes("<rss") && !xml.includes("<feed")) return json(req, { error: "Respons sumber tren bukan RSS yang valid." }, 502);
    const trends = parseFeed(xml);
    if (!trends.length) return json(req, { error: "Belum ada tren yang bisa dibaca dari feed." }, 502);
    const at = Date.now();
    cache.set(geo, { at, trends });
    return json(req, { geo, source: "Google Trends Trending Now RSS", fetchedAt: new Date(at).toISOString(), cached: false, trends });
  } catch (error) {
    return json(req, { error: error instanceof Error ? error.message : "Gagal memuat Google Trends." }, 400);
  }
});
