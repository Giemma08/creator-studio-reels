// =====================================================================
// AI is Female Creator Studio – TOOL "REELS SCHNEIDEN" (Worker + Container)
// Oberfläche unter /tools/reels, Daten unter /api/reels, Werkstatt im Container.
// Wird vom Studio-Kern über das Service Binding "REELS" aufgerufen.
// Bereitstellung über GitHub Actions (siehe README.md).
// =====================================================================
import { Container, getContainer } from "@cloudflare/containers";
import UI from "./ui.js";
import SOUNDS from "./sounds.js";

export class ReelRenderer extends Container {
  defaultPort = 8080;
  sleepAfter = "5m";
  enableInternet = true;
}

const LANG_NAMES = { de: "Deutsch", en: "English", fr: "Français", it: "Italiano", es: "Español", pt: "Português", nl: "Nederlands", sv: "Svenska", ca: "Català" };
const MAX_BYTES = 4 * 1024 * 1024 * 1024;
const OUT_NAMES = ["thumb.jpg", "final.mp4", "final.jpg", "check.jpg", "preview.mp4"];
const IMG_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

export default {
  // Täglich: hochgeladene Rohvideos und Aufnahmen nach 30 Tagen löschen (fertige Reels bleiben)
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const cutoff = new Date(Date.now() - 30 * 86400000).toISOString();
      const old = await db(env, "reel_jobs?input_deleted=eq.false&created_at=lt." + cutoff + "&status=in.(done,ready,error)&select=id&limit=200") || [];
      for (const j of old) { try { await env.REELS_BUCKET.delete(keyOf(j.id, "input")); await env.REELS_BUCKET.delete(keyOf(j.id, "preview.mp4")); } catch (e) {} await patchJob(env, j.id, { input_deleted: true }); }
    })().catch(e => console.log("Aufräumen", e && e.message)));
  },
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      const p = url.pathname, m = request.method;
      if (p === "/tools/reels" || p === "/tools/reels/") {
        const html = UI.split("__SUPABASE_URL__").join(env.SUPABASE_URL || "").split("__SUPABASE_ANON_KEY__").join(env.SUPABASE_ANON_KEY || ""); // 2.19.2: alle Stellen ersetzen, nicht nur die erste
        return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
      }
      if (p.startsWith("/tools/reels/sound/")) {
        const name = p.split("/").pop();
        if (!SOUNDS[name]) return new Response("", { status: 404 });
        return new Response(b64ToBytes(SOUNDS[name]), { headers: { "content-type": "audio/wav", "cache-control": "public, max-age=86400" } });
      }
      if (p.startsWith("/internal/reels/")) return await routeInternal(request, env, url);
      if (p.startsWith("/api/reels/media/")) return await routeMedia(request, env, url);
      const missing = ["OPENAI_API_KEY", "SUPABASE_URL", "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_KEY", "INTERNAL_SECRET"].filter(k => !env[k]);
      if (missing.length) { console.log("Fehlende Einstellungen:", missing.join(", ")); return json({ error: "config" }, 500); }
      if (p === "/api/reels" && m === "GET") return await routeList(request, env, url);
      if (p === "/api/reels" && m === "DELETE") return await routeDelete(request, env, url);
        if (p === "/api/reels/start" && m === "POST") return await routeStart(request, env);
      if (p === "/api/reels/from-url" && m === "POST") return await routeFromUrl(request, env, url);
      if (p === "/api/reels/search" && m === "GET") return await routeSearch(request, env, url);
      if (p === "/api/reels/clips/make" && m === "POST") return await routeClipsMake(request, env, url);
      if (p === "/api/reels/clips/save" && m === "POST") return await routeClipsSave(request, env);
      if (p === "/api/reels/clips/ask" && m === "POST") return await routeClipsAsk(request, env);
      if (p === "/api/reels/clips/captions" && m === "POST") return await routeClipsCaptions(request, env);
      if (p === "/api/reels/part" && m === "PUT") return await routePart(request, env, url);
      if (p === "/api/reels/complete" && m === "POST") return await routeComplete(request, env, url);
      if (p === "/api/reels/save" && m === "POST") return await routeSave(request, env);
      if (p === "/api/reels/varianten" && m === "POST") return await routeVarianten(request, env); // 2.84: Test-Reels mit anderen Hooks
      if (p === "/api/reels/gifs" && m === "GET") return await routeGifs(request, env, url);
      if (p === "/api/reels/notes" && m === "POST") return await routeNotes(request, env, url);
      if (p === "/api/reels/cmd" && m === "POST") return await routeCmd(request, env);
      if (p === "/api/reels/prefs") return await routePrefs(request, env, m);
      if (p === "/api/reels/pip" && m === "PUT") return await routePip(request, env, url);
      if (p === "/api/reels/caption" && m === "POST") return await routeCaption(request, env);
      if (p === "/api/reels/stock" && m === "GET") return await routeStock(request, env, url);
      if (p === "/api/reels/broll") return await routeBroll(request, env, url, m);
      if (p === "/api/reels/broll/poster" && m === "POST") return await routeBrollPoster(request, env, url);
      if (p === "/api/reels/music") return await routeMusic(request, env, url, m);
      if (p === "/api/reels/music/use" && m === "POST") return await routeMusicUse(request, env);
      if (p === "/api/reels/mood-text" && m === "POST") return await routeMoodText(request, env);
      if (p === "/api/reels/mood" && m === "POST") return await routeMood(request, env, url);
      if (p === "/api/reels/tafel-text" && m === "POST") return await routeTafelText(request, env); // Paket 70
      if (p === "/api/reels/profil" && m === "POST") return await routeProfil(request, env, url);
      if (p === "/api/reels/render" && m === "POST") return await routeRender(request, env, url);
      if (p === "/api/reels/image" && m === "POST") return await routeImage(request, env);
      if (p === "/api/reels/raum" && (m === "GET" || m === "POST")) return await routeRaum(request, env, url, m);
      return json({ error: "not_found" }, 404);
    } catch (e) {
      console.log("Serverfehler:", e && e.stack ? e.stack : String(e));
      return json({ error: "server" }, 500);
    }
  },
};

// ---------------- Gemeinsame Grundlage (Login, Credits, Brand Brain) ----------------

async function session(request, env, needActive = true) {
  const user = await getUser(request, env);
  if (!user) return { err: json({ error: "auth" }, 401) };
  const acc = await loadAccount(env, user);
  // Marken: Mit dem Kopf „X-Brand“ arbeitet die Inhaberin in einer ihrer weiteren Marken. Daten gehören der Marke, Credits und Tarif der Inhaberin.
  const bid = String(request.headers.get("X-Brand") || "").trim().toLowerCase();
  if (bid && bid !== user.id && /^[0-9a-f-]{36}$/.test(bid)) {
    let br = null; try { br = ((await db(env, "brands?id=eq." + bid + "&owner_id=eq." + user.id + "&select=id,name")) || [])[0]; } catch (e) {}
    if (br) {
      const bacc = await loadAccount(env, { id: bid, email: user.email });
      const merged = Object.assign({}, bacc, { plans: acc.plans, plan_id: acc.plan_id, active: acc.active, monthly_credits_left: acc.monthly_credits_left, bonus_credits: acc.bonus_credits, period_end: acc.period_end, credits_month: acc.credits_month, is_admin: acc.is_admin, price_override: acc.price_override, brand_owner: user.id, brand_name: br.name });
      if (needActive && !acc.active) return { err: json({ error: "inactive" }, 403) };
      return { user: { id: bid, email: user.email }, acc: merged, owner: user.id, payer: user.id };
    }
  }
  if (needActive && !acc.active) return { err: json({ error: "inactive" }, 403) };
  return { user, acc };
}

function monthKey() {
  const d = new Date();
  return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0");
}

function creditStatus(acc) {
  const plan = acc.plans || {};
  const total = Number(plan.monthly_credits || 0);
  const now = Date.now();
  let pe = acc.period_end ? new Date(acc.period_end).getTime() : 0;
  // Abrechnungszeitraum läuft noch: Restguthaben gilt. Abgelaufen oder keiner gesetzt: volle Credits (Erneuerung beim nächsten Abbuchen).
  const running = pe > now || (!pe && acc.credits_month === monthKey());
  const monthly = running ? Number(acc.monthly_credits_left || 0) : total;
  if (!pe) { const d = new Date(); pe = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); }
  while (pe <= now) { const d = new Date(pe); d.setUTCMonth(d.getUTCMonth() + 1); pe = d.getTime(); }
  const bonus = Number(acc.bonus_credits || 0);
  return { monthly, monthly_total: total, bonus, total: monthly + bonus, renews_at: new Date(pe).toISOString() };
}

async function loadBrand(env, userId) {
  const rows = await db(env, "brand_brains?user_id=eq." + userId + "&select=data");
  return rows && rows[0] && rows[0].data ? rows[0].data : {};
}

function brandForPrompt(brand) {
  const b = Object.assign({}, brand);
  if (b.visuell) { b.visuell = Object.assign({}, b.visuell); }
  const txt = JSON.stringify(b, null, 1);
  return txt.length > 2 ? txt.slice(0, 9000) : "Noch nicht ausgefüllt.";
}

function langBlock(acc) {
  const ui = LANG_NAMES[acc.ui_lang] || "Deutsch";
  const content = LANG_NAMES[acc.content_lang] || ui;
  return "\n\n# Sprache\nErklärungen, Fragen und Rückmeldungen schreibst du auf " + ui + ". Allen Social-Media-Content (Hooks, Skripte, Posts, Slides, Captions) schreibst du auf " + content + ".";
}


// ---------------- KI-Aufruf mit Credits ----------------

async function charged(env, s, action, { instructions, input }, opts = {}) {
  const costRows = await db(env, "action_costs?action=eq." + action + "&select=*");
  const cost = costRows && costRows[0];
  if (!cost) return { err: json({ error: "server" }, 500) };
  if (typeof opts.credits === "number") cost.credits = opts.credits;
  if (opts.maxTokens) cost.max_tokens = opts.maxTokens;
  if (opts.tier) cost.tier = opts.tier;
  const status = creditStatus(s.acc);
  if (status.total < cost.credits) return { err: json({ error: "credits", need: cost.credits, have: status.total }, 402) };

  const models = await db(env, "ai_models?tier=eq." + cost.tier + "&select=*");
  const m = models && models[0];
  if (!m || !m.model_id || m.model_id.startsWith("HIER")) return { err: json({ error: "model_missing" }, 500) };

  const call = async (maxTok) => {
    const payload = { model: m.model_id, instructions, input, max_output_tokens: maxTok };
    if (m.reasoning_effort) payload.reasoning = { effort: m.reasoning_effort };
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": "Bearer " + env.OPENAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) { console.log("OpenAI Fehler", res.status, (await res.text()).slice(0, 500)); return null; }
    return await res.json();
  };
  const rate = await usdEur(env);
  // Jeden Aufruf protokollieren, auch wenn die Antwort leer oder abgebrochen ist: OpenAI berechnet die Tokens trotzdem
  const logUsage = async (data, credits, note) => {
    const us = (data && data.usage) || {};
    const inTok = us.input_tokens || 0;
    const cached = (us.input_tokens_details && us.input_tokens_details.cached_tokens) || 0;
    const outTok = us.output_tokens || 0;
    const costUsd = ((inTok - cached) * Number(m.usd_per_m_input) + cached * Number(m.usd_per_m_cached) + outTok * Number(m.usd_per_m_output)) / 1e6;
    await db(env, "usage", { method: "POST", prefer: "return=minimal", body: {
      user_id: s.user.id, action: note ? action + ":" + note : action, model_id: m.model_id, input_tokens: inTok, cached_tokens: cached, output_tokens: outTok,
      cost_eur: Math.round(costUsd * rate * 1e6) / 1e6, credits,
    } });
  };

  let data = await call(cost.max_tokens);
  if (!data) return { err: json({ error: "ai" }, 502) };
  let text = extractText(data);
  // Hat das Nachdenken das Token-Budget aufgebraucht, einmal mit doppeltem Budget wiederholen
  if (!text && data.status === "incomplete") {
    console.log("Antwort abgebrochen:", JSON.stringify(data.incomplete_details || {}), "Budget", cost.max_tokens);
    await logUsage(data, 0, "abgebrochen");
    data = await call(Math.min(cost.max_tokens * 2, 16000));
    if (!data) return { err: json({ error: "ai" }, 502) };
    text = extractText(data);
  }
  if (!text) { await logUsage(data, 0, "leer"); return { err: json({ error: "empty_reply" }, 502) }; }

  // Credits abbuchen (erst nach erfolgreicher Antwort)
  let credits = status;
  if (cost.credits > 0) {
    const spent = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: cost.credits, p_action: action } });
    const row = Array.isArray(spent) ? spent[0] : spent;
    if (row) credits = { monthly: row.monthly_left, monthly_total: status.monthly_total, bonus: row.bonus_left, total: row.monthly_left + row.bonus_left };
  }
  await logUsage(data, cost.credits, "");

  return { text, credits };
}



// ---------------- Reels: Aufträge ----------------

const keyOf = (id, name) => "jobs/" + id + "/" + name;
const validId = id => /^[0-9a-f-]{36}$/.test(String(id || ""));

async function getJob(env, s, id) {
  if (!validId(id)) return null;
  const rows = await db(env, "reel_jobs?id=eq." + id + "&user_id=eq." + s.user.id + "&select=*");
  return rows && rows[0] ? rows[0] : null;
}
async function patchJob(env, id, patch) {
  patch.updated_at = new Date().toISOString();
  await db(env, "reel_jobs?id=eq." + id, { method: "PATCH", prefer: "return=minimal", body: patch });
}

// Signierte Medien-Links (Video-Elemente können keinen Login mitschicken)
async function hmac(env, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.INTERNAL_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}
async function mediaUrl(env, origin, id, name) {
  const exp = Math.floor(Date.now() / 1000) + 6 * 3600;
  return origin + "/api/reels/media/" + id + "/" + encodeURIComponent(name) + "?exp=" + exp + "&sig=" + await hmac(env, id + "|" + name + "|" + exp);
}

async function publicJob(env, origin, j, full) {
  const out = { id: j.id, created_at: j.created_at, updated_at: j.updated_at, title: j.title, status: j.status, duration: j.duration, renders: j.renders, length: j.length, error: j.error, kind: j.kind || "reel" };
  if (j.kind === "transcript") { out.has_text = !!j.transcript; return out; }
  if (j.kind === "clips") { out.thumb = ""; if (full) { out.clips = j.clips || {}; out.input = await mediaUrl(env, origin, j.id, "input"); } return out; }
  if (j.kind === "fertig") {
    out.thumb = j.status === "done" ? await mediaUrl(env, origin, j.id, "thumb.jpg") : "";
    if (full) { out.input = await mediaUrl(env, origin, j.id, "input"); if (j.status === "done") out.final = out.input; }
    return out;
  }
  out.thumb = j.status !== "uploading" && j.status !== "analyzing" && j.status !== "error" ? await mediaUrl(env, origin, j.id, j.status === "done" ? "final.jpg" : "thumb.jpg") : "";
  if (full) {
    Object.assign(out, { words: j.words, hook_titel: j.hook_titel, bild_ideen: j.bild_ideen, style: j.style, has_audio: j.has_audio });
    const dsrc = j.clips && j.clips.draft && j.clips.source_id; out.draft = !!dsrc;
    out.input = await mediaUrl(env, origin, dsrc ? j.clips.source_id : j.id, "input");
    if (!dsrc && j.status !== "uploading" && j.status !== "analyzing") out.preview = await mediaUrl(env, origin, j.id, "preview.mp4");
    if (j.status === "done") { out.final = await mediaUrl(env, origin, j.id, "final.mp4"); out.check = await mediaUrl(env, origin, j.id, "check.jpg"); out.report = Array.isArray(j.report) ? j.report : []; }
    const imgs = {};
    for (const w of (j.words || [])) if (w && w.image && w.image.key && !imgs[w.image.key]) imgs[w.image.key] = await mediaUrl(env, origin, j.id, w.image.key.split("/").pop());
    out.images = imgs;
    const cv = j.style && j.style.cover && j.style.cover.key; if (cv) out.cover = await mediaUrl(env, origin, j.id, String(cv).split("/").pop()); // 2.24: Cover für das Posten
  }
  return out;
}

async function routeList(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const id = url.searchParams.get("id");
  if (id) { const j = await getJob(env, s, id); return j ? json({ job: await publicJob(env, url.origin, j, true) }) : json({ error: "not_found" }, 404); }
  const kindFilter = url.searchParams.get("kind") === "transcript" ? "&kind=eq.transcript" : "&kind=in.(reel,clips)";
  const rows = await db(env, "reel_jobs?user_id=eq." + s.user.id + kindFilter + "&status=neq.deleted&select=id,created_at,updated_at,title,status,duration,renders,length,error,kind&order=created_at.desc&limit=50");
  const list = [];
  for (const j of rows || []) list.push(await publicJob(env, url.origin, j, false));
  return json({ jobs: list });
}

async function routeStart(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request); if (!b) return json({ error: "server" }, 400);
  if (!(Number(b.size) > 0) || Number(b.size) > MAX_BYTES) return json({ error: "file_size" }, 400);
  const isTranscript = b.kind === "transcript", isClips = b.kind === "clips", isLong = isTranscript || isClips;
  const isFertig = b.kind === "fertig"; // fertiges Video, wird nur abgelegt und eingeplant
  const lim = tierLimits(s.acc);
  if (isLong) {
    if (Number(b.minutes) > lim.minutes) return json({ error: "too_long_plan", limit_min: lim.minutes, plan: lim.plan }, 403);
    if (Number(b.size) > lim.bytes) return json({ error: "file_size_plan", limit_gb: lim.bytes / 1073741824, plan: lim.plan }, 403);
  } else if (isFertig) {
    if (Number(b.size) > lim.bytes) return json({ error: "file_size_plan", limit_gb: lim.bytes / 1073741824, plan: lim.plan }, 403);
  } else if (Number(b.size) > 1.5 * 1024 * 1024 * 1024) return json({ error: "file_size" }, 400);
  if (!isFertig) {
    const cost = await db(env, "action_costs?action=eq." + (isClips ? "clips_min" : isTranscript ? "transcribe_min" : "reel_edit") + "&select=credits");
    const per = cost && cost[0] ? Number(cost[0].credits) : (isClips ? 2 : isLong ? 1 : 30);
    const need = isLong ? Math.ceil(Math.max(1, Math.min(240, Number(b.minutes) || 60)) * per) : per;
    const st = creditStatus(s.acc);
    if (st.total < need) return json({ error: "credits", need, have: st.total }, 402);
  }
  // Speicher des Tarifs prüfen
  try {
    const f = (s.acc.plans && s.acc.plans.features) || {};
    const limit = (Number(f.storage_gb) || (f.pro ? 30 : 10)) * 1024 * 1024 * 1024;
    const u = await db(env, "rpc/storage_usage", { method: "POST", body: { p_user: s.user.id } });
    if ((Number(Array.isArray(u) ? u[0] : u) || 0) + Number(b.size) > limit) return json({ error: "storage_full" }, 403);
  } catch (e) {}
  const rows = await db(env, "reel_jobs", { method: "POST", prefer: "return=representation", body: { user_id: s.user.id, title: String(b.name || "Reel").slice(0, 120), status: "uploading", kind: isFertig ? "fertig" : isClips ? "clips" : isTranscript ? "transcript" : "reel", input_bytes: Math.round(Number(b.size) || 0) } });
  const job = rows[0];
  const mp = await env.REELS_BUCKET.createMultipartUpload(keyOf(job.id, "input"), { httpMetadata: { contentType: String(b.type || "video/mp4").slice(0, 60) } });
  await patchJob(env, job.id, { upload_id: mp.uploadId });
  return json({ id: job.id, uploadId: mp.uploadId });
}

async function routePart(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const j = await getJob(env, s, url.searchParams.get("id"));
  if (!j || j.status !== "uploading" || !j.upload_id) return json({ error: "not_found" }, 404);
  const n = Number(url.searchParams.get("n"));
  if (!(n >= 1 && n <= 10000)) return json({ error: "server" }, 400);
  const clip = Math.max(1, Math.min(6, Number(url.searchParams.get("clip")) || 1)); // mehrere Clips (2.15)
  const mp = env.REELS_BUCKET.resumeMultipartUpload(keyOf(j.id, clip > 1 ? "input" + clip : "input"), j.upload_id);
  const part = await mp.uploadPart(n, request.body);
  return json({ partNumber: part.partNumber, etag: part.etag });
}

// Grenzen je Tarif für lange Aufnahmen (Dein Material) und Video in Reels verwandeln
function tierLimits(acc) {
  const id = String(acc.plan_id || "").toLowerCase(), feat = (acc.plans && acc.plans.features) || {};
  const pro = acc.is_admin || feat.pro || id === "pro";
  if (pro) return { minutes: 150, bytes: 4 * 1024 * 1024 * 1024, plan: "pro" };
  if (id === "standard") return { minutes: 75, bytes: 1.5 * 1024 * 1024 * 1024, plan: "standard" };
  return { minutes: 30, bytes: 1.5 * 1024 * 1024 * 1024, plan: "start" };
}
// ---------- Video in Reels verwandeln: gewählte Stellen als eigene Reels anlegen ----------
async function routeClipsMake(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request); if (!b) return json({ error: "server" }, 400);
  const src = await getJob(env, s, b.id);
  if (!src || src.kind !== "clips" || src.status !== "clips_ready") return json({ error: "not_found" }, 404);
  const dur = Number(src.duration) || 0;
  const span = v => v && typeof v === "object" && Number(v.end) - Number(v.start) >= 0.5 ? { start: Math.max(0, Number(v.start) || 0), end: Math.min(dur || 1e9, Number(v.end) || 0) } : null;
  const picks = (Array.isArray(b.picks) ? b.picks : []).slice(0, 15).map(p => { const v = span(p.vorne); return { agent: sanitizeAgent(p.agent), key: String(p.key || "").slice(0, 40), start: Math.max(0, Number(p.start) || 0), end: Math.min(dur || 1e9, Number(p.end) || 0), titel: String(p.titel || "").slice(0, 120), vorne: v && (v.end <= Number(p.start) || v.start >= Number(p.end)) ? v : null }; })
    .filter(p => { const len = p.end - p.start + (p.vorne ? p.vorne.end - p.vorne.start : 0); return p.end - p.start >= 3 && len >= 5 && len <= 180; });
  const layout = ["geteilt", "ganz", "folie", "gesicht", "folgen"].includes(b.layout) ? b.layout : "auto", retakes = b.retakes !== false, W = (src.clips && src.clips.words) || [];
  const wordsIn = sp => W.filter(x => Number(x[1]) >= sp.start - 0.1 && Number(x[2]) <= sp.end + 0.1);
  const vocab = ((await readPrefs(env, s.user.id)).dict || []).map(x => x.b).join(", ").slice(0, 800), keys = {};
  if (!picks.length) return json({ error: "server" }, 400);
  // Preise November 2026: 5 Clips pro Video sind im Durchsuchen enthalten, jedes weitere Reel kostet „clip_extra“ (20 Credits)
  const FREE = 5, old = await db(env, "reel_jobs?source_id=eq." + src.id + "&select=id") || [];
  const cost = await db(env, "action_costs?action=eq.clip_extra&select=credits"); const per = cost && cost[0] ? Number(cost[0].credits) : 20;
  const paid = Math.max(0, old.length + picks.length - FREE), need = per * paid, st = creditStatus(s.acc);
  if (need && st.total < need) return json({ error: "credits", need, have: st.total }, 402);
  const style = sanitizeStyle(b.style), made = [], srcToken = await hmac(env, "internal|" + src.id), model = await modelFor(env, "fast");
  for (let k = 0; k < picks.length; k++) {
    const p = picks[k], charge = old.length + k + 1 > FREE;
    if (charge) { const spent = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: per, p_action: "clip_extra", p_note: "Weiteres Reel aus langem Video (über 5)" } }); const row = Array.isArray(spent) ? spent[0] : spent; if (!row || row.ok === false) break; }
    const teile = p.vorne ? [p.vorne, { start: p.start, end: p.end }] : null, ws = (p.vorne ? wordsIn(p.vorne) : []).concat(wordsIn(p));
    const draft = ws.length >= 3, clipInfo = { start: p.start, end: p.end, layout, teile };
    const rows = await db(env, "reel_jobs", { method: "POST", prefer: "return=representation", body: { user_id: s.user.id, title: (p.titel || src.title || "Clip").slice(0, 120), status: "analyzing", kind: "reel", source_id: src.id, clip_start: p.start, clip_end: p.end, style: p.agent ? Object.assign({}, style, { agent: p.agent }) : style,
      clips: { draft, charged: charge, source_id: src.id, clip: clipInfo } } });
    const job = rows[0];
    try {
      if (draft) await startContainer(env, url.origin, job, "plan", { broll: b.broll !== false, openai_key: env.OPENAI_API_KEY, model, lang: s.acc.content_lang || "de", retakes, clip: clipInfo, src_id: src.id, src_token: srcToken, words: ws.map(x => ({ w: String(x[0]), s: Number(x[1]), e: Number(x[2]) })) });
      else await startContainer(env, url.origin, job, "analyze", { openai_key: env.OPENAI_API_KEY, model, lang: s.acc.content_lang || "de", max_seconds: 200, vocab, retakes, clip: Object.assign({ words: ws }, clipInfo) });
      made.push(job.id); if (p.key) keys[p.key] = job.id;
    } catch (e) { if (charge) await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: per, p_action: "reel_edit" } }); await patchJob(env, job.id, { status: "error", error: "Die Werkstatt war nicht erreichbar. Bitte versuch es gleich noch einmal." }); }
  }
  if (!made.length) return json({ error: "render_unavailable" }, 503);
  // Clip-Editor 1.0: angelegte Reels an den Clip-Karten merken
  try { const c = src.clips || {}; (c.items || []).forEach(it => { if (it && it.key && keys[it.key]) it.reel_id = keys[it.key]; }); await patchJob(env, src.id, { clips: c }); } catch (e) { console.log("Clip-Zuordnung", e.message); }
  return json({ ok: true, ids: made, keys });
}
// ---------- Clip-Editor 1.0: Karten speichern und KIRA neu fragen ----------
function clipItem(c) {
  if (!c || typeof c !== "object") return null;
  const n = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0)), str = (v, k) => String(v == null ? "" : v).replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").slice(0, k);
  const start = +n(c.start, 0, 1e6).toFixed(2), end = +n(c.end, 0, 1e6).toFixed(2); if (end - start < 3) return null;
  const score = c.score != null ? Math.round(n(c.score, 0, 100)) : Math.round(n(c.punkte, 1, 10) * 10);
  return { key: /^[a-z0-9]{3,20}$/i.test(String(c.key || "")) ? String(c.key) : Math.random().toString(36).slice(2, 10), start, end, titel: str(c.titel, 120), hook: str(c.hook, 300), warum: str(c.warum, 300), typ: str(c.typ || "wissen", 20), score,
    plan: c.plan && typeof c.plan === "object" ? { at: /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(String(c.plan.at || "")) ? String(c.plan.at).slice(0, 40) : null, caption: str(c.plan.caption, 2200).replace(/ {2,}/g, " "), hashtags: (Array.isArray(c.plan.hashtags) ? c.plan.hashtags : []).slice(0, 12).map(h => "#" + String(h).replace(/^#+/, "").replace(/\s+/g, "").slice(0, 40)), sent: !!c.plan.sent } : null,
    vorne: c.vorne && typeof c.vorne === "object" && Number(c.vorne.end) - Number(c.vorne.start) >= 0.5 ? { start: +n(c.vorne.start, 0, 1e6).toFixed(2), end: +n(c.vorne.end, 0, 1e6).toFixed(2), text: str(c.vorne.text, 300) } : null,
    agent: sanitizeAgent(c.agent),
    sel: c.sel !== false, eigen: !!c.eigen, reel_id: /^[0-9a-f-]{36}$/i.test(String(c.reel_id || "")) ? String(c.reel_id) : null };
}
async function routeClipsSave(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const j = await getJob(env, s, b.id);
  if (!j || j.kind !== "clips" || j.status !== "clips_ready") return json({ error: "not_found" }, 404);
  const c = j.clips || {}; c.items = (Array.isArray(b.items) ? b.items : []).slice(0, 40).map(clipItem).filter(Boolean);
  if (Array.isArray(b.plan_acc)) c.plan_acc = b.plan_acc.slice(0, 10).map(x => String(x).slice(0, 80));
  if (b.plan_rhythm && typeof b.plan_rhythm === "object") c.plan_rhythm = { days: (Array.isArray(b.plan_rhythm.days) ? b.plan_rhythm.days : []).filter(d => d >= 0 && d <= 6).slice(0, 7), time: /^\d\d:\d\d$/.test(b.plan_rhythm.time || "") ? b.plan_rhythm.time : "18:00" };
  await patchJob(env, j.id, { clips: c }); return json({ ok: true, items: c.items });
}
const CLIP_ASK = "Du bist KIRA, eine erfahrene Social-Media-Cutterin. Du bekommst das Transkript eines langen Videos Satz für Satz (Nummer, Zeitmarke Minute:Sekunde, Text), die bisher gewählten Clips und einen Wunsch der Nutzerin. " +
  "Erfülle den Wunsch genau: Themen (z. B. alle Stellen über Preise), Anzahl, Länge in Sekunden und Zeitbereiche (z. B. nur Minute 10 bis 25) beachten. Jeder Clip muss FÜR SICH ALLEIN als Reel funktionieren: beginnt mit einem Satz, der ohne Vorwissen neugierig macht, entwickelt einen Gedanken und endet an einem natürlichen Schluss. " +
  "Keine Begrüßung, keine Technik, keine Verweise auf Folien oder frühere Teile. Clips dürfen sich nicht überschneiden. Ohne Längenwunsch 20 bis 90 Sekunden, höchstens 180. " +
  "modus: \"ersetzen\", wenn die Nutzerin neue Vorschläge statt der bisherigen will; \"ergaenzen\", wenn sie zusätzliche Clips will (z. B. \"noch 3 mehr\"); in beiden Fällen nur neue Clips liefern, keine bisherigen wiederholen. " +
  "Antworte NUR mit JSON: {\"antwort\":\"1 bis 2 freundliche Sätze, was du gemacht hast\",\"modus\":\"ersetzen\",\"clips\":[{\"von\":0,\"bis\":0,\"titel\":\"höchstens 8 Wörter\",\"hook\":\"erster Satz\",\"warum\":\"1 Satz, warum es als Reel funktioniert\",\"typ\":\"wissen|persoenlich|autoritaet|verkauf|leadmagnet\",\"staerke\":80}]} " +
  "von und bis sind Satznummern (inklusive). staerke: 0 bis 100, Hook-Stärke der ersten 3 Sekunden, streng bewerten. Optional \"vorne\": Nummer EINES besonders starken Satzes von außerhalb des Clips (meist später im Video, gleiches Thema), der als Hook VOR den Clip gesetzt wird; nur wenn die Nutzerin das wünscht oder der Clip dadurch deutlich stärker wird, sonst weglassen. Titel, Hook und Begründung in der Sprache des Transkripts.";
function clipAskCost(d) { d = Number(d) || 0; return d <= 20 * 60 ? 1 : d <= 60 * 60 ? 2 : 3; }
// Clip-Editor 1.3: Beschreibungen für mehrere Clips auf einmal (1 Credit je angefangene 5 Clips)
async function routeClipsCaptions(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const j = await getJob(env, s, b.id); if (!j || j.kind !== "clips" || j.status !== "clips_ready") return json({ error: "not_found" }, 404);
  const S = (j.clips && j.clips.sentences) || [], items = ((j.clips && j.clips.items) || []).filter(c => (b.keys || []).includes(c.key)).slice(0, 15);
  if (!items.length) return json({ error: "server" }, 400);
  const lang = LN9[s.acc.content_lang] ? s.acc.content_lang : "de", notes = ((await readPrefs(env, s.user.id)).notes || []).join("; ");
  const textOf = c => [c.vorne, { start: c.start, end: c.end }].filter(Boolean).map(p => S.filter(x => x.s >= p.start - 0.3 && x.e <= p.end + 0.5).map(x => x.t).join(" ")).join(" … ").slice(0, 3000);
  const input = items.map((c, i) => "### Clip " + i + " – " + (c.titel || "") + "\n" + textOf(c)).join("\n\n");
  const instructions = "Du schreibst Beschreibungen (Captions) für mehrere Instagram-Reels auf " + LN9[lang] + ", je eine pro Clip. Natürlich, nahbar, kein Werbesprech, keine Floskeln. Aufbau: erste Zeile als Hook (max. 12 Wörter), dann 2 bis 3 kurze Absätze mit dem Kern, dann eine Frage oder ein Kommentar-Aufruf. Höchstens 2 Emojis. Die Clips stammen aus demselben Video: Formuliere jede Beschreibung eigenständig und abwechslungsreich, nicht mit demselben Einstieg. Dazu je 5 bis 8 passende Hashtags. Antworte NUR mit JSON: {\"clips\":[{\"nr\":0,\"caption\":\"…\",\"hashtags\":[\"…\"]}]}" + (notes ? "\nVorlieben der Nutzerin: " + notes : "");
  const r = await charged(env, s, "kira_befehl", { instructions, input }, { tier: "standard", maxTokens: 900 * items.length, credits: Math.ceil(items.length / 5) }); if (r.err) return r.err;
  let d = {}; try { const m = /\{[\s\S]*\}/.exec(String(r.text)); d = m ? JSON.parse(m[0]) : {}; } catch (e) { d = {}; }
  const out = (Array.isArray(d.clips) ? d.clips : []).map(x => items[x.nr | 0] ? { key: items[x.nr | 0].key, caption: String(x.caption || "").slice(0, 2200), hashtags: (Array.isArray(x.hashtags) ? x.hashtags : []).map(h => "#" + String(h).replace(/^#+/, "").replace(/\s+/g, "")).slice(0, 12) } : null).filter(Boolean);
  return json({ items: out, credits: r.credits });
}
async function routeClipsAsk(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const befehl = String(b.befehl || "").trim().slice(0, 600); if (!befehl) return json({ error: "cmd_empty" }, 400);
  const j = await getJob(env, s, b.id); if (!j || j.kind !== "clips" || j.status !== "clips_ready") return json({ error: "not_found" }, 404);
  const S = (j.clips && j.clips.sentences) || []; if (!S.length) return json({ error: "not_found" }, 404);
  const mm = t => { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
  const list = S.map((x, i) => i + " [" + mm(x.s) + "] " + x.t).join("\n").slice(0, 150000);
  const cur = (Array.isArray(b.items) ? b.items : (j.clips.items || [])).slice(0, 40).map(c => mm(c.start) + "–" + mm(c.end) + " " + String(c.titel || "").slice(0, 80)).join("; ");
  const LN = { de: "Deutsch", en: "Englisch", fr: "Französisch", it: "Italienisch", es: "Spanisch", pt: "Portugiesisch", nl: "Niederländisch", sv: "Schwedisch", ca: "Katalanisch" };
  const uiLang = LN[b.ui_lang] ? b.ui_lang : "de", notes = ((await readPrefs(env, s.user.id)).notes || []).join("; ");
  const instructions = CLIP_ASK + " Schreib \"antwort\" auf " + LN[uiLang] + "." + (notes ? " Gemerkte Vorlieben der Nutzerin (berücksichtigen, wenn passend): " + notes : "");
  // 2.21.1: Transkript zuerst, damit OpenAI es ab der zweiten Frage aus dem Zwischenspeicher liest; Preis nach Videolänge
  const r = await charged(env, s, "kira_befehl", { instructions, input: "Transkript:\n" + list + "\n\nVideolänge " + mm(Number(j.duration) || 0) + "\nBisherige Clips: " + (cur || "keine") + "\n\nWunsch der Nutzerin: " + befehl }, { tier: "premium", maxTokens: 4000, credits: clipAskCost(j.duration) });
  if (r.err) return r.err;
  let d = {}; try { const m = /\{[\s\S]*\}/.exec(String(r.text)); d = m ? JSON.parse(m[0]) : {}; } catch (e) { d = {}; }
  const N = S.length, items = (Array.isArray(d.clips) ? d.clips : []).slice(0, 15).map(c => {
    let a = Math.max(0, Math.min(N - 1, c.von | 0)), z = Math.max(0, Math.min(N - 1, c.bis | 0)); if (z < a) [a, z] = [z, a];
    const v = Number.isInteger(c.vorne) && S[c.vorne] && (c.vorne < a || c.vorne > z) ? S[c.vorne] : null;
    return clipItem({ start: Math.max(0, S[a].s - 0.15), end: S[z].e + 0.25, titel: c.titel, hook: v ? v.t : (c.hook || S[a].t), warum: c.warum, typ: c.typ, score: c.staerke, vorne: v ? { start: Math.max(0, v.s - 0.15), end: v.e + 0.25, text: v.t } : null });
  }).filter(c => c && c.end - c.start >= 5 && c.end - c.start <= 185);
  return json({ antwort: String(d.antwort || "").slice(0, 400), modus: d.modus === "ergaenzen" ? "ergaenzen" : "ersetzen", items, credits: r.credits });
}
// Suche über alles Gesprochene (C2): Reels und lange Videos, mit Zeitmarke und Ausschnitt
async function routeSearch(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const norm = w => String(w || "").toLocaleLowerCase("de-DE").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
  const q = String(url.searchParams.get("q") || "").trim().slice(0, 80), qs = q.split(/\s+/).map(norm).filter(Boolean);
  if (!qs.length || q.length < 3) return json({ hits: [] });
  const jobs = await db(env, "reel_jobs?user_id=eq." + s.user.id + "&kind=in.(reel,clips)&status=neq.error&select=id,title,kind,status,words,clips,created_at,source_id&order=created_at.desc&limit=80") || [];
  const hits = [];
  for (const j of jobs) {
    let W = [];
    if (j.kind === "clips" && j.clips && Array.isArray(j.clips.words)) W = j.clips.words.map(x => Array.isArray(x) ? { w: x[0], s: x[1] } : { w: x.w, s: x.s });
    else if (Array.isArray(j.words) && !j.source_id) W = j.words.map(x => ({ w: x.w, s: x.s }));
    if (!W.length) continue; const N = W.map(x => norm(x.w)); let found = 0;
    for (let i = 0; i < N.length && found < 3; i++) {
      let ok = true; for (let k = 0; k < qs.length; k++) { const t = N[i + k] || ""; if (!(k === qs.length - 1 ? t.startsWith(qs[k]) : t === qs[k])) { ok = false; break; } }
      if (!ok) continue;
      const a = Math.max(0, i - 8), b = Math.min(W.length, i + qs.length + 10);
      hits.push({ id: j.id, kind: j.kind, title: j.title || (j.kind === "clips" ? "Langes Video" : "Reel"), t: Number(W[i].s) || 0, before: W.slice(a, i).map(x => x.w).join(" "), match: W.slice(i, i + qs.length).map(x => x.w).join(" "), after: W.slice(i + qs.length, b).map(x => x.w).join(" "), at: j.created_at });
      found++; i += 25;
    }
    if (hits.length >= 40) break;
  }
  return json({ hits });
}

// Video per Link (C1): YouTube, Vimeo, Zoom-Aufzeichnung, Google Drive, Dropbox oder direkter Video-Link
async function routeFromUrl(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; let u = String(b.url || "").trim();
  if (!/^https:\/\/[^\s]{6,1500}$/.test(u)) return json({ error: "server", detail: "Bitte einen vollständigen Link mit https:// einfügen." }, 400);
  let host = ""; try { host = new URL(u).hostname.toLowerCase(); } catch (e) {}
  if (!host || /^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(host) || host.endsWith(".internal")) return json({ error: "server", detail: "Dieser Link ist nicht erlaubt." }, 400);
  const cost = await db(env, "action_costs?action=eq.clips_min&select=credits"); const per = cost && cost[0] ? Number(cost[0].credits) : 2;
  const st = creditStatus(s.acc); if (st.total < per * 5) return json({ error: "credits", need: per * 5, have: st.total }, 402);
  const lim = tierLimits(s.acc);
  const title = String(b.title || "").trim() || (/youtu/.test(host) ? "YouTube-Video" : /vimeo/.test(host) ? "Vimeo-Video" : /zoom/.test(host) ? "Zoom-Aufzeichnung" : /google/.test(host) ? "Video aus Google Drive" : /dropbox/.test(host) ? "Video aus Dropbox" : "Video per Link");
  const rows = await db(env, "reel_jobs", { method: "POST", prefer: "return=representation", body: { user_id: s.user.id, title: title.slice(0, 120), status: "analyzing", kind: "clips" } });
  const j = rows && rows[0]; if (!j) return json({ error: "server" }, 500);
  const rg = b.range && Number(b.range.to) > Number(b.range.from) ? { from: Math.max(0, Number(b.range.from) || 0), to: Number(b.range.to) } : null;
  try { await startContainer(env, url.origin, j, "clips", { source_url: u, source_pw: String(b.password || "").slice(0, 100), range: rg, vocab: ((await readPrefs(env, s.user.id)).dict || []).map(x => x.b).join(", ").slice(0, 800), befehl: String(b.befehl || "").trim().slice(0, 600), openai_key: env.OPENAI_API_KEY, model: await modelFor(env, "premium"), lang: s.acc.content_lang || "de", max_seconds: lim.minutes * 60 + 60 }); }
  catch (e) { await patchJob(env, j.id, { status: "error", error: "Die Werkstatt war nicht erreichbar. Bitte versuch es gleich noch einmal." }); return json({ error: "render_unavailable" }, 503); }
  return json({ ok: true, id: j.id });
}

async function startContainer(env, origin, job, phase, extra) {
  const c = getContainer(env.RENDERER, job.id);
  const body = Object.assign({ id: job.id, base: origin, token: await hmac(env, "internal|" + job.id) }, extra || {});
  const res = await c.fetch(new Request("http://container/" + phase, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
  if (res.status !== 202) throw new Error("Container antwortet mit " + res.status);
}

async function modelFor(env, tier) {
  const rows = await db(env, "ai_models?tier=eq." + tier + "&select=model_id");
  return rows && rows[0] ? rows[0].model_id : "gpt-6-luna";
}

async function routeComplete(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request); if (!b) return json({ error: "server" }, 400);
  const j = await getJob(env, s, b.id);
  if (!j || j.status !== "uploading" || !j.upload_id) return json({ error: "not_found" }, 404);
  const parts = (Array.isArray(b.parts) ? b.parts : []).map(x => ({ partNumber: Number(x.partNumber), etag: String(x.etag) }));
  const clip = Math.max(1, Math.min(6, Number(b.clip) || 1)), clips = Math.max(1, Math.min(6, Number(b.clips) || 1));
  const mp = env.REELS_BUCKET.resumeMultipartUpload(keyOf(j.id, clip > 1 ? "input" + clip : "input"), j.upload_id);
  await mp.complete(parts);
  // Mehrere Clips (2.15): nächsten Upload vorbereiten, erst nach dem letzten Clip geht es weiter
  if (j.kind !== "clips" && j.kind !== "transcript" && clip < clips) {
    const nx = await env.REELS_BUCKET.createMultipartUpload(keyOf(j.id, "input" + (clip + 1)));
    await patchJob(env, j.id, { upload_id: nx.uploadId });
    return json({ ok: true, next: clip + 1 });
  }
  if (j.kind === "clips") {
    await patchJob(env, j.id, { status: "analyzing", upload_id: null });
    const rg = b.range && Number(b.range.to) > Number(b.range.from) ? { from: Math.max(0, Number(b.range.from) || 0), to: Number(b.range.to) } : null;
    try { await startContainer(env, url.origin, j, "clips", { range: rg, vocab: ((await readPrefs(env, s.user.id)).dict || []).map(x => x.b).join(", ").slice(0, 800), befehl: String(b.befehl || "").trim().slice(0, 600), openai_key: env.OPENAI_API_KEY, model: await modelFor(env, "premium"), lang: s.acc.content_lang || "de", max_seconds: tierLimits(s.acc).minutes * 60 + 60 }); }
    catch (e) { await patchJob(env, j.id, { status: "error", error: "Die Werkstatt war nicht erreichbar. Bitte versuch es gleich noch einmal." }); return json({ error: "render_unavailable" }, 503); }
    return json({ ok: true });
  }
  if (j.kind === "transcript") {
    // Lange Aufnahme: nur in Text umwandeln, Credits nach der tatsächlichen Länge
    await patchJob(env, j.id, { status: "analyzing", upload_id: null });
    try { await startContainer(env, url.origin, j, "transcribe", { openai_key: env.OPENAI_API_KEY, lang: s.acc.content_lang || "de", max_seconds: tierLimits(s.acc).minutes * 60 + 60 }); }
    catch (e) { await patchJob(env, j.id, { status: "error", error: "Die Werkstatt war nicht erreichbar. Bitte versuch es gleich noch einmal." }); return json({ error: "render_unavailable" }, 503); }
    return json({ ok: true });
  }
  // Fertiges Video: nichts schneiden, nichts berechnen, direkt bereit zum Einplanen
  if (j.kind === "fertig") {
    await patchJob(env, j.id, { status: "done", upload_id: null, length: Math.max(0, Math.min(36000, Math.round(Number(b.length) || 0))), error: null });
    return json({ ok: true, fertig: true });
  }
  // Credits abbuchen
  const cost = await db(env, "action_costs?action=eq.reel_edit&select=credits");
  const need = cost && cost[0] ? Number(cost[0].credits) : 30;
  const spent = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: need, p_action: "reel_edit" } });
  const row = Array.isArray(spent) ? spent[0] : spent;
  if (!row || row.ok === false) return json({ error: "credits", need, have: creditStatus(s.acc).total }, 402);
  const style = sanitizeStyle(b.style);
  await patchJob(env, j.id, { status: "analyzing", upload_id: null, style });
  try {
    await startContainer(env, url.origin, j, "analyze", { openai_key: env.OPENAI_API_KEY, model: await modelFor(env, "fast"), lang: s.acc.content_lang || "de", max_seconds: 185, clips: clips, vocab: ((await readPrefs(env, s.user.id)).dict || []).map(x => x.b).join(", ").slice(0, 800) });
  } catch (e) {
    console.log("Werkstatt nicht erreichbar:", e && e.message);
    await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: need, p_action: "reel_edit" } });
    await patchJob(env, j.id, { status: "error", error: "Die Werkstatt war nicht erreichbar. Deine Credits wurden zurückgebucht." });
    return json({ error: "render_unavailable" }, 503);
  }
  const st = creditStatus(s.acc);
  return json({ ok: true, credits: { monthly: row.monthly_left, monthly_total: st.monthly_total, bonus: row.bonus_left, total: row.monthly_left + row.bonus_left } });
}

const BRAND_FONTS = ["Playfair Display", "Inter", "Outfit", "DM Sans", "Lora", "Montserrat", "Poppins", "Cormorant Garamond", "Space Grotesk", "Syne", "DM Serif Display", "Caveat", "Caveat Brush", "Kalam", "Indie Flower", "Shadows Into Light", "Dancing Script", "Amatic SC", "Quicksand", "Josefin Sans", "Instrument Serif", "Nothing You Could Do", "Archivo Black", "Tinos", "Poppins SemiBold", "Poppins Medium", "Poppins Black"];
const CAPTION_STYLES = ["zeig", "klartext", "rosa", "hand", "brust", "farbbalken", "einwort", "marke", "klar", "box", "elegant", "leise", "gross", "plakat", "handschrift", "kino", "pop", "karaoke", "neon", "editorial", "mono", "pastell", "kontur", "magazin"];
const LOOKS = ["business", "warm", "editorial", "energie", "kino", "magazin"];
const CAP_FONTS = ["Poppins", "Montserrat", "Inter", "DM Sans", "Outfit", "Space Grotesk", "Syne", "Anton", "Bebas Neue", "Archivo Black", "Playfair Display", "DM Serif Display", "Lora", "Cormorant Garamond", "Abril Fatface", "Caveat Brush", "Pacifico", "Space Mono", "Caveat", "Dancing Script", "Amatic SC", "Kalam", "Shadows Into Light", "Indie Flower", "Josefin Sans", "Quicksand", "Instrument Serif", "Nothing You Could Do"];
const FX_TYPES = ["checkliste", "zahl", "kommentar", "karte", "zitat", "kapitel", "diagramm", "vergleich", "nachricht", "emoji", "gif", "hinter", "spotlight", "greenscreen", "popout", "lichtaus", "bildwand", "raum"];
const CUTOUT_TYPES = ["hinter", "spotlight", "greenscreen", "popout", "lichtaus", "bildwand", "raum"];
function sanitizeEffects(list) {
  const s = (v, n) => String(v == null ? "" : v).replace(/[<>]/g, "").slice(0, n);
  const i = v => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n < 3000 ? n : undefined; };
  return (Array.isArray(list) ? list : []).filter(x => x && FX_TYPES.includes(x.type)).slice(0, 8).map(x => {
    const o = { type: x.type, von: i(x.von), bis: i(x.bis), wort: i(x.wort) };
    if (x.type === "checkliste") { o.titel = s(x.titel, 40); o.punkte = (Array.isArray(x.punkte) ? x.punkte : []).slice(0, 4).map(p => ({ text: s(p && p.text, 40), wort: i(p && p.wort) })).filter(p => p.text); }
    if (x.type === "zahl") { o.wert = s(x.wert, 16); o.praefix = s(x.praefix, 4); o.suffix = s(x.suffix, 6); o.label = s(x.label, 40); }
    if (x.type === "kommentar") { o.stichwort = s(x.stichwort, 24); o.antwort = s(x.antwort, 60); }
    if (x.type === "karte") { o.titel = s(x.titel, 30); o.text = s(x.text, 80); }
    if (x.type === "zitat") { o.text = s(x.text, 120); o.titel = s(x.titel, 30); }
    if (x.type === "kapitel") { o.nummer = s(x.nummer, 3); o.titel = s(x.titel, 40); }
    if (x.type === "diagramm") { o.titel = s(x.titel, 30); o.wert = s(x.wert, 16); }
    if (x.type === "vergleich") { o.vorher = s(x.vorher, 50); o.nachher = s(x.nachher, 50); }
    if (x.type === "nachricht") { o.nachrichten = (Array.isArray(x.nachrichten) ? x.nachrichten : []).slice(0, 3).map(m => s(m, 70)).filter(Boolean); }
    if (x.type === "emoji") { o.emoji = Array.from(String(x.emoji || "")).slice(0, 8).join(""); if (x.esize != null && isFinite(Number(x.esize))) o.esize = Math.max(100, Math.min(500, Math.round(Number(x.esize)))); }
    if ((x.type === "emoji" || x.type === "gif") && x.gy != null && x.gy !== "" && isFinite(Number(x.gy))) o.gy = Math.max(8, Math.min(85, Math.round(Number(x.gy))));
    if (x.type === "hinter") { o.woerter = (Array.isArray(x.woerter) ? x.woerter : []).slice(0, 3).map(w => ({ text: s(w && w.text, 12), wort: i(w && w.wort) })).filter(w => w.text); }
    if (x.type === "spotlight") { o.text = s(x.text, 30); }
    if (x.type === "greenscreen") { o.titel = s(x.titel, 50); o.text = s(x.text, 60); }
    if (x.type === "popout") { o.titel = s(x.titel, 40); }
    if (x.type === "bildwand") { o.bild = /^jobs\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,80}$/.test(String(x.bild || "")) ? String(x.bild) : ""; o.vorschau = /^https:\/\//.test(String(x.vorschau || "")) ? String(x.vorschau).slice(0, 600) : ""; }
    if (x.type === "raum") { o.bild = /^jobs\/[0-9a-f-]{36}\/img-[A-Za-z0-9._-]{1,80}$/.test(String(x.bild || "")) ? String(x.bild) : ""; o.vorschau = /^https:\/\//.test(String(x.vorschau || "")) ? String(x.vorschau).slice(0, 600) : ""; o.name = s(x.name, 40); }
    if (x.type === "lichtaus") { o.text = s(x.text, 12); }
    if (x.type === "gif") {
      const giphy = u => /^https:\/\/media\d?\.giphy\.com\/[A-Za-z0-9_\/.?=&-]+$/.test(String(u || "")) ? String(u) : "";
      o.suche = s(x.suche, 40); o.gif_id = /^[A-Za-z0-9]{1,40}$/.test(String(x.gif_id || "")) ? String(x.gif_id) : "";
      o.mp4 = giphy(x.mp4); o.src = giphy(x.src); o.art = x.art === "sticker" ? "sticker" : "gif"; o.preview = giphy(x.preview); o.titel = s(x.titel, 60);
      if (x.gw != null && isFinite(Number(x.gw))) o.gw = Math.max(240, Math.min(1000, Math.round(Number(x.gw))));
      o.w = Math.max(1, Math.min(2000, Number(x.w) || 480)); o.h = Math.max(1, Math.min(2000, Number(x.h) || 270));
    }
    if (x.off) o.off = true;
    return o;
  }).filter(o => o.von !== undefined || o.wort !== undefined);
}


// ---------------- Änderungen per Satz ----------------
// Die Kundin schreibt, was anders sein soll. Die KI übersetzt das in erlaubte Änderungen, der Server prüft und speichert sie.
async function routeNotes(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {};
  const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  if (!["ready", "done"].includes(j.status)) return json({ error: "busy" }, 409);
  const note = String(b.text || "").trim().slice(0, 600); if (!note) return json({ error: "server" }, 400);
  const st = j.style || {}; const words = (j.words || []).map(w => Object.assign({}, w));
  const state = { untertitel_stil: st.caption_style, look: st.look, groesse: st.size, position: st.position, hook_titel: j.hook_titel, hook_an: st.hook !== false, untertitel_an: st.captions !== false,
    logo_an: !!st.logo_on, zoom: st.zoom_scale == null ? 1 : st.zoom_scale, toene_an: !st.sounds_off,
    effekte: (st.effects || []).map((e, i) => ({ i, typ: e.type, aus: !!e.off, text: e.text || e.titel || e.label || e.stichwort || e.wert || (e.punkte || e.woerter || []).map(x => x.text).join(" / ") || "" })) };
  const transcript = words.slice(0, 1500).map((w, i) => i + ":" + w.w + (w.cut ? "[weg]" : "") + (w.emph ? "[betont]" : "")).join(" ");
  const instructions = "Du bist die Schnitt-Assistentin im AI is Female Creator Studio. Eine Kundin beschreibt, was an ihrem Reel anders sein soll. Übersetze ihren Wunsch in Änderungen. Antworte NUR mit JSON in diesem Format: " +
    "{\"antwort\":\"ein freundlicher Satz, was du änderst\",\"einstellungen\":{\"untertitel_stil\":\"klar|box|elegant|leise|gross|plakat|handschrift|kino|pop|karaoke|neon|editorial|mono|pastell|kontur|magazin|marke\",\"look\":\"business|warm|editorial|energie|kino|magazin|keiner\",\"groesse\":\"klein|mittel|gross\",\"position\":\"auto|unten|mitte|oben\",\"hook_an\":true,\"untertitel_an\":true,\"logo_an\":true,\"zoom\":1,\"toene_an\":true},\"hook_titel\":\"\",\"effekte\":[{\"i\":0,\"aus\":true,\"entfernen\":false,\"text\":\"\"}],\"woerter\":[{\"von\":0,\"bis\":0,\"aktion\":\"schneiden|behalten|betonen|nicht_betonen|zoom|kein_zoom\"}]}. " +
    "Lass alles weg, was sich nicht ändern soll. zoom ist eine Zahl von 0 (aus) bis 2 (stark). Wortnummern stehen im Text vor jedem Wort. Wenn ein Wunsch nicht umsetzbar ist, sag es in antwort ehrlich und ändere dazu nichts. Erfinde keine Inhalte." + langBlock(s.acc);
  const input = "Aktuelle Einstellungen: " + JSON.stringify(state) + "\n\nText des Reels mit Wortnummern: " + transcript + "\n\nWunsch der Kundin: " + note;
  const r = await charged(env, s, "reel_note", { instructions, input }, { credits: 1, maxTokens: 1500, tier: "standard" });
  if (r.err) return r.err;
  let d = {}; try { d = JSON.parse(String(r.text).replace(/^```json|```$/g, "").trim()); } catch (e) { return json({ error: "ai" }, 502); }
  const e = d.einstellungen || {}, ns = Object.assign({}, st), changed = [];
  const setIf = (k, v, ok) => { if (v !== undefined && ok) { ns[k] = v; changed.push(k); } };
  setIf("caption_style", e.untertitel_stil, CAPTION_STYLES.includes(e.untertitel_stil));
  if (e.look !== undefined) { if (e.look === "keiner") { ns.look = null; changed.push("look"); } else setIf("look", e.look, LOOKS.includes(e.look)); }
  setIf("size", e.groesse, ["klein", "mittel", "gross"].includes(e.groesse));
  setIf("position", e.position, ["auto", "unten", "mitte", "oben"].includes(e.position));
  if (typeof e.hook_an === "boolean") { ns.hook = e.hook_an; changed.push("hook"); }
  if (typeof e.untertitel_an === "boolean") { ns.captions = e.untertitel_an; changed.push("captions"); }
  if (typeof e.logo_an === "boolean") { ns.logo_on = e.logo_an && !!ns.logo; changed.push("logo"); }
  if (typeof e.zoom === "number") { ns.zoom_scale = Math.max(0, Math.min(2, e.zoom)); changed.push("zoom"); }
  if (typeof e.toene_an === "boolean") { ns.sounds_off = !e.toene_an; changed.push("toene"); }
  const fx = (ns.effects || []).map(x => Object.assign({}, x)); const drop = new Set();
  for (const c of Array.isArray(d.effekte) ? d.effekte.slice(0, 6) : []) {
    const x = fx[Number(c && c.i)]; if (!x) continue;
    if (c.entfernen) { drop.add(Number(c.i)); continue; }
    if (typeof c.aus === "boolean") x.off = c.aus;
    if (typeof c.text === "string" && c.text.trim()) { const k = ["zitat", "karte", "spotlight", "lichtaus"].includes(x.type) ? "text" : ["kapitel", "greenscreen", "diagramm", "popout"].includes(x.type) ? "titel" : x.type === "kommentar" ? "stichwort" : null; if (k) x[k] = c.text.trim().slice(0, 80); }
    changed.push("effekt");
  }
  ns.effects = fx.filter((x, i) => !drop.has(i));
  let hook = j.hook_titel;
  if (typeof d.hook_titel === "string" && d.hook_titel.trim()) { hook = d.hook_titel.trim().slice(0, 120); changed.push("hook_titel"); }
  for (const w of Array.isArray(d.woerter) ? d.woerter.slice(0, 20) : []) {
    const a = Math.max(0, Number(w && w.von) || 0), z = Math.min(words.length - 1, Number(w && w.bis != null ? w.bis : w.von) || a);
    if (!(z >= a) || z - a > 300) continue;
    for (let k = a; k <= z; k++) { const x = words[k]; if (!x) continue;
      if (w.aktion === "schneiden") x.cut = true; else if (w.aktion === "behalten") delete x.cut;
      else if (w.aktion === "betonen") x.emph = true; else if (w.aktion === "nicht_betonen") delete x.emph;
      else if (w.aktion === "zoom" && k === a) x.zoom = true; else if (w.aktion === "kein_zoom") delete x.zoom; }
    changed.push("woerter");
  }
  if (!words.some(w => !w.cut)) return json({ error: "nothing_left" }, 400);
  await patchJob(env, j.id, { style: sanitizeStyle(ns), words: sanitizeWords(words), hook_titel: hook });
  const fresh = await getJob(env, s, j.id);
  return json({ antwort: String(d.antwort || "").slice(0, 400), changed: [...new Set(changed)], job: await publicJob(env, url.origin, fresh, true), credits: r.credits });
}

// ---------------- Eigene Einstellungen (2.18): Wörterbuch und eigene Reel-Stile ----------------
const prefsKey = uid => "users/" + uid + "/reel-prefs.json";
async function readPrefs(env, uid) { try { const o = await env.REELS_BUCKET.get(prefsKey(uid)); return o ? JSON.parse(await o.text()) : {}; } catch (e) { return {}; } }
async function routePrefs(request, env, m) {
  const s = await session(request, env); if (s.err) return s.err;
  if (m === "GET") { const p = await readPrefs(env, s.user.id); return json({ dict: p.dict || [], styles: p.styles || [], notes: p.notes || [] }); }
  if (m !== "POST") return json({ error: "server" }, 405);
  const b = await readJson(request) || {}, cur = await readPrefs(env, s.user.id), str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  if (Array.isArray(b.notes)) cur.notes = b.notes.map(x => str(x, 160)).filter(Boolean).slice(0, 30);
  if (Array.isArray(b.dict)) cur.dict = b.dict.map(x => ({ a: str(x && x.a, 60), b: str(x && x.b, 60) })).filter(x => x.a && x.b).slice(0, 200);
  if (Array.isArray(b.styles)) cur.styles = b.styles.map(x => ({ name: str(x && x.name, 40), style: sanitizeStyle(x && x.style || {}) })).filter(x => x.name).slice(0, 20).map(x => { ["texts", "cover", "split", "titelkarte"].forEach(k => delete x.style[k]); if (x.style.ende) delete x.style.ende.freebie_key; return x; });
  await env.REELS_BUCKET.put(prefsKey(s.user.id), JSON.stringify(cur), { httpMetadata: { contentType: "application/json" } });
  return json({ ok: true, dict: cur.dict || [], styles: cur.styles || [], notes: cur.notes || [] });
}

// ---------------- Bild-in-Bild, Beschreibung, Reel-Profil (2.19) ----------------
async function routePip(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const j = await getJob(env, s, url.searchParams.get("id")); if (!j) return json({ error: "not_found" }, 404);
  const ct = request.headers.get("content-type") || "", ext = /quicktime/.test(ct) ? "mov" : /webm/.test(ct) ? "webm" : "mp4";
  if (!/^video\//.test(ct)) return json({ error: "file_type" }, 400);
  if (Number(request.headers.get("content-length") || 0) > 95 * 1024 * 1024) return json({ error: "file_size" }, 400);
  const name = "pip-" + crypto.randomUUID().slice(0, 8) + "." + ext;
  await env.REELS_BUCKET.put(keyOf(j.id, name), request.body, { httpMetadata: { contentType: ct } });
  return json({ key: keyOf(j.id, name), url: await mediaUrl(env, new URL(request.url).origin, j.id, name) });
}
const LN9 = { de: "Deutsch", en: "Englisch", fr: "Französisch", it: "Italienisch", es: "Spanisch", pt: "Portugiesisch", nl: "Niederländisch", sv: "Schwedisch", ca: "Katalanisch" };
async function routeCaption(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  const lang = LN9[s.acc.content_lang] ? s.acc.content_lang : "de", notes = ((await readPrefs(env, s.user.id)).notes || []).join("; ");
  const text = (Array.isArray(j.words) ? j.words : []).filter(w => !w.cut).map(w => w.w).join(" ").slice(0, 8000) || String(b.stimmung || "").slice(0, 2000);
  if (b.gedicht) { const r0 = await charged(env, s, "kira_befehl", { instructions: "Du schreibst den Text für ein Stimmungs-Reel ohne Sprechen auf " + LN9[lang] + ": 5 bis 8 kurze, poetische Zeilen (je höchstens 7 Wörter), ruhig und bildhaft, passend zum Thema. Markiere in 2 bis 3 Zeilen ein Schlüsselwort mit *Sternchen*. Antworte NUR mit JSON: {\"zeilen\":[\"…\"]}" + (notes ? "\nVorlieben: " + notes : ""), input: "Thema: " + String(b.gedicht).slice(0, 300) }, { tier: "standard", maxTokens: 1000 }); if (r0.err) return r0.err;
    let d0 = {}; try { d0 = JSON.parse(String(r0.text).replace(/^```(json)?|```$/g, "").trim()); } catch (e) { const m = /\{[\s\S]*\}/.exec(String(r0.text)); try { d0 = m ? JSON.parse(m[0]) : {}; } catch (e2) {} }
    return json({ zeilen: (Array.isArray(d0.zeilen) ? d0.zeilen : []).map(x => String(x).slice(0, 80)).slice(0, 10), credits: r0.credits }); }
  const instructions = "Du schreibst die Beschreibung (Caption) für ein Instagram-Reel auf " + LN9[lang] + ". Natürlich, nahbar, kein Werbesprech, keine Floskeln. Aufbau: erste Zeile als Hook (max. 12 Wörter), dann 2 bis 4 kurze Absätze mit dem Kern, dann eine Frage oder ein Kommentar-Aufruf" + (b.stichwort ? " mit dem Stichwort " + String(b.stichwort).slice(0, 24) : "") + ". Höchstens 2 Emojis. Danach 5 bis 8 passende Hashtags (Mischung aus Nische und breiter). Antworte NUR mit JSON: {\"caption\":\"…\",\"hashtags\":[\"#…\"]}" + (notes ? "\nVorlieben der Nutzerin: " + notes : "");
  const r = await charged(env, s, "kira_befehl", { instructions, input: "Überschrift: " + (j.hook_titel || "") + "\nTranskript: " + text }, { tier: "standard", maxTokens: 1500 }); if (r.err) return r.err;
  let d = {}; try { d = JSON.parse(String(r.text).replace(/^```(json)?|```$/g, "").trim()); } catch (e) { const m = /\{[\s\S]*\}/.exec(String(r.text)); try { d = m ? JSON.parse(m[0]) : {}; } catch (e2) {} }
  return json({ caption: String(d.caption || "").slice(0, 2200), hashtags: (Array.isArray(d.hashtags) ? d.hashtags : []).map(h => "#" + String(h).replace(/^#+/, "").replace(/\s+/g, "")).slice(0, 12), credits: r.credits });
}
// ---------- Stimmungs-Reel aus Naturvideos: Text, Pexels-Clips, automatisch zusammensetzen ----------
async function routeStock(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  if (!env.PEXELS_API_KEY && !env.PIXABAY_API_KEY) return json({ error: "server", detail: "Die Videosuche ist noch nicht eingerichtet (PIXABAY_API_KEY fehlt beim Reels-Worker)." }, 400);
  const q = String(url.searchParams.get("q") || "").trim().slice(0, 100); if (!q) return json({ error: "server", detail: "Bitte gib einen Suchbegriff ein." }, 400);
  const page = Math.max(1, Math.min(10, Number(url.searchParams.get("page")) || 1));
  let r;
  // Pixabay (Standard): kostenlos, kommerziell nutzbar, Schlüssel sofort nach Anmeldung
  if (env.PIXABAY_API_KEY) {
    // Pixabay verlangt, Suchergebnisse 24 Stunden zwischenzuspeichern
    const ck = new Request("https://kira-cache.internal/pixabay?q=" + encodeURIComponent(q.toLowerCase()) + "&page=" + page), cache = typeof caches !== "undefined" ? caches.default : null;
    const hit = cache ? await cache.match(ck).catch(() => null) : null;
    if (hit) r = hit;
    else { try { r = await fetch("https://pixabay.com/api/videos/?key=" + encodeURIComponent(String(env.PIXABAY_API_KEY).trim()) + "&q=" + encodeURIComponent(q.slice(0, 95)) + "&per_page=40&page=" + page + "&safesearch=true&video_type=film", { signal: AbortSignal.timeout(15000) }); }
      catch (e) { console.log("Pixabay", e && e.message); return json({ error: "server", detail: "Pixabay antwortet gerade nicht. Bitte versuch es gleich noch einmal." }, 504); }
      if (r.status === 429) return json({ error: "server", detail: "Gerade wurden sehr viele Videos gesucht. Bitte versuch es in einer Minute noch einmal." }, 429);
      if (r.ok && cache) { const body = await r.text(); r = new Response(body, { status: 200, headers: { "content-type": "application/json", "cache-control": "public, max-age=86400" } }); await cache.put(ck, r.clone()).catch(() => {}); } }
    if (r.status === 400 || r.status === 401 || r.status === 403) { const t = (await r.text()).slice(0, 120); console.log("Pixabay", r.status, t); return json({ error: "server", detail: /key/i.test(t) ? "Der Pixabay-Schlüssel wird nicht akzeptiert. Bitte prüf PIXABAY_API_KEY beim Reels-Worker." : "Die Videosuche hat nicht geklappt (" + r.status + ")." }, 502); }
    if (!r.ok) return json({ error: "server", detail: "Die Videosuche hat nicht geklappt (" + r.status + ")." }, 502);
    const d = await r.json().catch(() => ({}));
    const vids = (d.hits || []).map(h => { const v = h.videos || {}; const sizes = ["large", "medium", "small"].map(k => v[k]).filter(x => x && x.url);
        const pick = sizes.filter(x => Math.max(x.width, x.height) >= 1000 && Math.max(x.width, x.height) <= 2000)[0] || sizes[0]; const prev = v.tiny && v.tiny.url ? v.tiny : (v.small || pick);
        if (!pick) return null; const poster = (prev && prev.thumbnail) || (pick && pick.thumbnail) || "";
        return { id: "px" + h.id, dur: h.duration, url: pick.url, preview: prev && prev.url, poster, by: h.user || "", page: h.pageURL, portrait: pick.height >= pick.width }; }).filter(Boolean)
      .sort((a, b) => ((b.portrait ? 1 : 0) - (a.portrait ? 1 : 0)) || ((a.dur > 25 ? 1 : 0) - (b.dur > 25 ? 1 : 0)) || (a.dur - b.dur)).slice(0, 24);
    return json({ videos: vids, source: "Pixabay" });
  }
  try { r = await fetch("https://api.pexels.com/videos/search?orientation=portrait&size=medium&per_page=15&page=" + page + "&query=" + encodeURIComponent(q), { headers: { Authorization: String(env.PEXELS_API_KEY).trim() }, signal: AbortSignal.timeout(15000) }); }
  catch (e) { console.log("Pexels", e && e.message); return json({ error: "server", detail: "Pexels antwortet gerade nicht. Bitte versuch es gleich noch einmal." }, 504); }
  if (r.status === 401 || r.status === 403) return json({ error: "server", detail: "Der Pexels-Schlüssel wird nicht akzeptiert. Bitte prüf PEXELS_API_KEY beim Reels-Worker." }, 502);
  if (!r.ok) return json({ error: "server", detail: "Die Videosuche hat nicht geklappt (" + r.status + ")." }, 502);
  const d = await r.json().catch(() => ({}));
  const vids = (d.videos || []).map(v => { const files = (v.video_files || []).filter(f => f.file_type === "video/mp4" && f.link && f.height >= f.width);
      const pick = files.filter(f => f.height >= 1000 && f.height <= 2000).sort((a, b) => a.height - b.height)[0] || files.sort((a, b) => b.height - a.height)[0];
      const prev = files.filter(f => f.height <= 960).sort((a, b) => b.height - a.height)[0] || pick;
      return pick ? { id: v.id, dur: v.duration, url: pick.link, preview: prev && prev.link, poster: v.image, by: (v.user && v.user.name) || "", page: v.url, portrait: true } : null; }).filter(Boolean);
  return json({ videos: vids, source: "Pexels" });
}
async function routeMoodText(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const thema = String(b.thema || "").trim().slice(0, 600); if (!thema) return json({ error: "server", detail: "Bitte gib ein Thema ein." }, 400);
  const strom = b.variante !== "satz", lang = LN9[s.acc.content_lang] ? s.acc.content_lang : "de", notes = ((await readPrefs(env, s.user.id)).notes || []).join("; ");
  const instructions = "Du schreibst den Text für ein ruhiges Stimmungs-Reel auf " + LN9[lang] + ": Naturvideo im Hintergrund, Text darauf, ruhige Musik, dazu eine Caption. Ton: persönlich, nahbar, nachdenklich, kein Werbesprech, keine Floskeln, keine Emojis im Reel-Text." +
    (strom ? "\n\nVariante GEDANKENSTROM: ein zusammenhängender Gedanke in 3 bis 5 Abschnitten (je 8 bis 22 Wörter). Abschnitt 1 ist der Hook mit Aha-Moment. Bei jedem Abschnitt wechselt das Bild. Die Caption besteht aus genau diesem Text als Fließtext, danach eine Frage zum Mitreden." : "\n\nVariante EIN SATZ: genau eine Aussage mit Aha-Moment und Wiedererkennung (12 bis 28 Wörter), sie steht das ganze Reel über im Bild. Die Caption ist ein eigener, ergänzender Text: Einordnung, Erklärung, persönliche Note, 80 bis 160 Wörter, am Ende eine Frage zum Mitreden.") +
    "\n\nAußerdem: 3 kurze englische Suchbegriffe für passende ruhige Naturvideos im Hochformat (z. B. ‚ocean waves dark‘, ‚sunlight forest‘, ‚clouds mountains‘), passend zur Stimmung, und 5 bis 8 Hashtags." + (notes ? "\n\nMerksätze der Nutzerin: " + notes.slice(0, 800) : "") +
    "\n\nAntworte NUR mit JSON: {\"abschnitte\":[\"\"],\"caption\":\"\",\"hashtags\":[\"\"],\"suche\":[\"\"]}";
  const r = await charged(env, s, "mood_text", { instructions, input: "Thema: " + thema }, { tier: "premium", maxTokens: 2500 }); if (r.err) return r.err;
  let d = {}; try { d = JSON.parse(String(r.text).replace(/^```(json)?|```$/g, "").trim()); } catch (e) { const mm = /\{[\s\S]*\}/.exec(String(r.text)); try { d = mm ? JSON.parse(mm[0]) : {}; } catch (e2) {} }
  const ab = (Array.isArray(d.abschnitte) ? d.abschnitte : []).map(x => String(x).trim().slice(0, 240)).filter(Boolean).slice(0, strom ? 5 : 1);
  if (!ab.length) return json({ error: "empty_reply" }, 502);
  return json({ abschnitte: ab, caption: String(d.caption || "").slice(0, 2200), hashtags: (Array.isArray(d.hashtags) ? d.hashtags : []).map(h => "#" + String(h).replace(/^#+/, "").replace(/\s+/g, "")).slice(0, 10), suche: (Array.isArray(d.suche) ? d.suche : []).map(x => String(x).slice(0, 40)).slice(0, 3), credits: r.credits });
}
// Paket 70: Text für Text-Tafel-Reels, auf Wunsch gleich 6 Varianten für eine Test-Serie
async function routeTafelText(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const thema = String(b.thema || "").trim().slice(0, 600); if (!thema) return json({ error: "server", detail: "Bitte gib ein Thema ein." }, 400);
  const n = Math.max(1, Math.min(6, Math.round(Number(b.anzahl) || 6))), lang = LN9[s.acc.content_lang] ? s.acc.content_lang : "de", notes = ((await readPrefs(env, s.user.id)).notes || []).join("; ");
  let marke = ""; try { const br = await loadBrand(env, s.user.id), bz = br.business || {}, st = br.stimme || {}; marke = [bz.positionierung && "Positionierung: " + bz.positionierung, bz.zielgruppe && "Zielgruppe: " + bz.zielgruppe, bz.angebot && "Angebot: " + bz.angebot, st.ton && "Ton: " + st.ton, st.beispiele && "Beispiele ihrer Texte (nur für den Ton): " + String(st.beispiele).slice(0, 1500)].filter(Boolean).map(x => String(x).slice(0, 1800)).join("\n"); } catch (e) {}
  const instructions = "Du schreibst Text-Tafel-Reels auf " + LN9[lang] + ". Aufbau eines Reels: B-Roll-Video ohne Sprechen, darauf fest stehend 1) eine KOPFZEILE (Großbuchstaben, max. 8 Wörter, z. B. ‚WAS COACHINNEN OHNE KUNDINNEN HEIMLICH DENKEN:‘), 2) eine LISTE mit 3 bis 5 kurzen Punkten (je max. 8 Wörter, oft wörtliche Gedanken oder Sätze der Zielgruppe in Anführungszeichen), 3) ein KERNSATZ (max. 12 Wörter, die Wende, z. B. ‚Dir fehlt kein Talent. Dir fehlt ein System.‘). Dazu eine Caption: Einstieg, der an das Reel anknüpft, eine kurze persönliche Geschichte oder Einordnung in Ich-Form ohne erfundene Fakten, eine Frage zum Mitmachen (z. B. ‚Welcher Satz ist bei dir am lautesten? Die Nummer reicht.‘), dann ein Aufruf." +
    (n > 1 ? "\n\nSchreibe " + n + " VARIANTEN zum selben Thema für eine Test-Serie. Jede Variante hat einen anderen Einstieg (Kopfzeile) mit anderem Hook-Typ: Frage, Provokation, Zahl, Gedanken der Zielgruppe, typischer Fehler, Ergebnis/Wende. Die Varianten unterscheiden sich deutlich, damit Instagram sie nicht als gleichen Inhalt erkennt." : "") +
    "\n\nKein Werbesprech, keine Floskeln, keine Emojis in Kopfzeile und Liste. Schreib so, wie die Person selbst spricht." + (marke ? "\n\nÜber die Person:\n" + marke : "") + (notes ? "\n\nMerksätze der Nutzerin: " + notes.slice(0, 800) : "") +
    "\n\nAußerdem 3 kurze englische Suchbegriffe für passende B-Roll-Videos im Hochformat und 5 bis 8 Hashtags.\n\nAntworte NUR mit JSON: {\"varianten\":[{\"hook_typ\":\"\",\"kopf\":\"\",\"punkte\":[\"\"],\"kern\":\"\",\"caption\":\"\"}],\"hashtags\":[\"\"],\"suche\":[\"\"]}";
  const r = await charged(env, s, "mood_text", { instructions, input: "Thema: " + thema + (b.aufruf ? "\nAufruf am Ende der Caption: " + String(b.aufruf).slice(0, 300) : "") }, { tier: "premium", maxTokens: 5000 }); if (r.err) return r.err;
  let d = {}; try { d = JSON.parse(String(r.text).replace(/^```(json)?|```$/g, "").trim()); } catch (e) { const mm = /\{[\s\S]*\}/.exec(String(r.text)); try { d = mm ? JSON.parse(mm[0]) : {}; } catch (e2) {} }
  const v = (Array.isArray(d.varianten) ? d.varianten : []).map(x => ({ hook_typ: String(x.hook_typ || "").slice(0, 40), kopf: String(x.kopf || "").trim().slice(0, 120), punkte: (Array.isArray(x.punkte) ? x.punkte : []).map(p => String(p).trim().slice(0, 90)).filter(Boolean).slice(0, 6), kern: String(x.kern || "").trim().slice(0, 160), caption: String(x.caption || "").slice(0, 2200) })).filter(x => x.kopf || x.punkte.length).slice(0, n);
  if (!v.length) return json({ error: "empty_reply" }, 502);
  return json({ varianten: v, hashtags: (Array.isArray(d.hashtags) ? d.hashtags : []).map(h => "#" + String(h).replace(/^#+/, "").replace(/\s+/g, "")).slice(0, 10), suche: (Array.isArray(d.suche) ? d.suche : []).map(x => String(x).slice(0, 40)).slice(0, 3), credits: r.credits });
}
// ---------- Eigene Clips (B-Roll) für Stimmungs-Reels ----------
const BROLL_MAX = 40, BROLL_BYTES = 95 * 1024 * 1024;
const brollKey = (uid, cid, ext) => keyOf(uid, "broll-" + cid + "." + ext);
async function routeBroll(request, env, url, m) {
  const s = await session(request, env); if (s.err) return s.err; const uid = s.user.id;
  if (m === "GET") {
    const list = await env.REELS_BUCKET.list({ prefix: keyOf(uid, "broll-"), include: ["customMetadata"], limit: 200 });
    const jpgs = new Set((list.objects || []).filter(o => /\.jpg$/.test(o.key)).map(o => o.key));
    const vids = (list.objects || []).filter(o => /\.mp4$/.test(o.key)).sort((a, b) => (b.uploaded || 0) - (a.uploaded || 0)).slice(0, BROLL_MAX);
    const clips = []; for (const o of vids) { const cid = /broll-([a-z0-9]+)\.mp4$/.exec(o.key)[1], md = o.customMetadata || {};
      clips.push({ id: "b" + cid, broll: cid, dur: Number(md.dur) || 10, name: md.name || "", url: await mediaUrl(env, url.origin, uid, "broll-" + cid + ".mp4"), preview: await mediaUrl(env, url.origin, uid, "broll-" + cid + ".mp4"), poster: jpgs.has(brollKey(uid, cid, "jpg")) ? await mediaUrl(env, url.origin, uid, "broll-" + cid + ".jpg") : "", portrait: Number(md.h) >= Number(md.w), own: true }); }
    return json({ clips });
  }
  if (m === "DELETE") { const cid = String(url.searchParams.get("id") || ""); if (!/^[a-z0-9]{6,24}$/.test(cid)) return json({ error: "server" }, 400);
    await env.REELS_BUCKET.delete(brollKey(uid, cid, "mp4")); await env.REELS_BUCKET.delete(brollKey(uid, cid, "jpg")); return json({ ok: true }); }
  if (m === "POST") {
    const type = String(request.headers.get("content-type") || ""), size = Number(request.headers.get("content-length") || 0);
    if (!/^video\/(mp4|quicktime|webm|x-m4v)/.test(type)) return json({ error: "server", detail: "Bitte ein Video (MP4, MOV oder WebM)." }, 400);
    if (size > BROLL_BYTES) return json({ error: "server", detail: "Das Video ist zu groß (höchstens 95 MB). Kürze es oder speichere es kleiner." }, 400);
    const list = await env.REELS_BUCKET.list({ prefix: keyOf(uid, "broll-"), limit: 200 }); if ((list.objects || []).filter(o => /\.mp4$/.test(o.key)).length >= BROLL_MAX) return json({ error: "server", detail: "Deine Clip-Sammlung ist voll (" + BROLL_MAX + " Clips). Lösche zuerst ein paar." }, 400);
    const cid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const md = { dur: String(Math.max(1, Math.min(600, Number(url.searchParams.get("dur")) || 10))), name: String(url.searchParams.get("name") || "").slice(0, 80), w: String(Number(url.searchParams.get("w")) || 0), h: String(Number(url.searchParams.get("h")) || 0) };
    const buf = await request.arrayBuffer(); if (buf.byteLength > BROLL_BYTES) return json({ error: "server", detail: "Das Video ist zu groß (höchstens 95 MB)." }, 400);
    await env.REELS_BUCKET.put(brollKey(uid, cid, "mp4"), buf, { httpMetadata: { contentType: type.split(";")[0] }, customMetadata: md });
    return json({ ok: true, id: cid });
  }
  return json({ error: "not_found" }, 404);
}
async function routeBrollPoster(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err; const uid = s.user.id, cid = String(url.searchParams.get("id") || "");
  if (!/^[a-z0-9]{6,24}$/.test(cid)) return json({ error: "server" }, 400);
  const head = await env.REELS_BUCKET.head(brollKey(uid, cid, "mp4")); if (!head) return json({ error: "not_found" }, 404);
  const buf = await request.arrayBuffer(); if (buf.byteLength > 600000) return json({ error: "server" }, 400);
  await env.REELS_BUCKET.put(brollKey(uid, cid, "jpg"), buf, { httpMetadata: { contentType: "image/jpeg" } });
  return json({ ok: true });
}
// ---------- Eigene Musik (lizenzfrei, z. B. Pixabay Music) ----------
const MUSIC_MAX = 30, MUSIC_BYTES = 20 * 1024 * 1024;
const musicKey = (uid, mid) => keyOf(uid, "music-" + mid + ".audio");
// Paket 70: KIRA-Musikbibliothek (von der Admin einmal befüllt, für alle Kundinnen). IDs beginnen mit „bib“.
const BIB = "00000000-0000-4000-8000-00000000b1b1", BIB_KATS = ["ruhig", "beat", "motivierend", "lofi", "feierlich", "sonstiges"];
async function routeMusicBib(request, env, url, m, s) {
  if (m === "GET") { const list = await env.REELS_BUCKET.list({ prefix: keyOf(BIB, "music-"), include: ["customMetadata"], limit: 500 }); const out = [];
    for (const o of (list.objects || [])) { const mid = /music-(bib[a-z0-9]+)\.audio$/.exec(o.key); if (!mid) continue; const md = o.customMetadata || {};
      out.push({ id: mid[1], name: md.name || "Musik", dur: Number(md.dur) || 0, kat: md.kat || "sonstiges", gesang: md.gesang === "1", url: await mediaUrl(env, url.origin, BIB, "music-" + mid[1] + ".audio") }); }
    out.sort((a, b) => a.kat.localeCompare(b.kat) || a.name.localeCompare(b.name)); return json({ tracks: out, admin: !!s.acc.is_admin, kats: BIB_KATS }); }
  if (!s.acc.is_admin) return json({ error: "forbidden" }, 403);
  if (m === "DELETE") { const mid = String(url.searchParams.get("id") || ""); if (!/^bib[a-z0-9]{3,21}$/.test(mid)) return json({ error: "server" }, 400); await env.REELS_BUCKET.delete(musicKey(BIB, mid)); return json({ ok: true }); }
  if (m === "POST") { const type = String(request.headers.get("content-type") || "");
    if (!/^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|ogg)/.test(type)) return json({ error: "server", detail: "Bitte eine Musikdatei (MP3, M4A, WAV oder OGG)." }, 400);
    const buf = await request.arrayBuffer(); if (buf.byteLength > MUSIC_BYTES) return json({ error: "server", detail: "Die Datei ist zu groß (höchstens 20 MB)." }, 400);
    const mid = "bib" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kat = BIB_KATS.includes(url.searchParams.get("kat")) ? url.searchParams.get("kat") : "sonstiges";
    await env.REELS_BUCKET.put(musicKey(BIB, mid), buf, { httpMetadata: { contentType: type.split(";")[0] }, customMetadata: { name: String(url.searchParams.get("name") || "Musik").slice(0, 80), dur: String(Math.max(0, Math.min(1800, Number(url.searchParams.get("dur")) || 0))), kat, gesang: url.searchParams.get("gesang") === "1" ? "1" : "0" } });
    return json({ ok: true, id: mid }); }
  return json({ error: "not_found" }, 404);
}
async function routeMusic(request, env, url, m) {
  const s = await session(request, env); if (s.err) return s.err; const uid = s.user.id;
  if (url.searchParams.get("bib") === "1") return await routeMusicBib(request, env, url, m, s);
  if (m === "GET") { const list = await env.REELS_BUCKET.list({ prefix: keyOf(uid, "music-"), include: ["customMetadata"], limit: 100 });
    const out = []; for (const o of (list.objects || []).sort((a, b) => (b.uploaded || 0) - (a.uploaded || 0)).slice(0, MUSIC_MAX)) { const mid = /music-([a-z0-9]+)\.audio$/.exec(o.key); if (!mid) continue; const md = o.customMetadata || {};
      out.push({ id: mid[1], name: md.name || "Musik", dur: Number(md.dur) || 0, url: await mediaUrl(env, url.origin, uid, "music-" + mid[1] + ".audio") }); }
    return json({ tracks: out }); }
  if (m === "DELETE") { const mid = String(url.searchParams.get("id") || ""); if (!/^[a-z0-9]{6,24}$/.test(mid)) return json({ error: "server" }, 400); await env.REELS_BUCKET.delete(musicKey(uid, mid)); return json({ ok: true }); }
  if (m === "POST") { const type = String(request.headers.get("content-type") || "");
    if (!/^audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|ogg)/.test(type)) return json({ error: "server", detail: "Bitte eine Musikdatei (MP3, M4A, WAV oder OGG)." }, 400);
    const buf = await request.arrayBuffer(); if (buf.byteLength > MUSIC_BYTES) return json({ error: "server", detail: "Die Datei ist zu groß (höchstens 20 MB)." }, 400);
    const list = await env.REELS_BUCKET.list({ prefix: keyOf(uid, "music-"), limit: 100 }); if ((list.objects || []).length >= MUSIC_MAX) return json({ error: "server", detail: "Deine Musiksammlung ist voll (" + MUSIC_MAX + " Stücke). Lösche zuerst ein paar." }, 400);
    const mid = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await env.REELS_BUCKET.put(musicKey(uid, mid), buf, { httpMetadata: { contentType: type.split(";")[0] }, customMetadata: { name: String(url.searchParams.get("name") || "Musik").slice(0, 80), dur: String(Math.max(0, Math.min(1800, Number(url.searchParams.get("dur")) || 0))) } });
    return json({ ok: true, id: mid }); }
  return json({ error: "not_found" }, 404);
}
// Musik einem Reel zuordnen (kopiert die Datei zum Reel) oder entfernen
async function attachMusic(env, uid, jobId, mid) {
  if (!mid) { await env.REELS_BUCKET.delete(keyOf(jobId, "music")); return true; }
  const obj = await env.REELS_BUCKET.get(musicKey(/^bib/.test(mid) ? BIB : uid, mid)); if (!obj) return false;
  await env.REELS_BUCKET.put(keyOf(jobId, "music"), obj.body, { httpMetadata: obj.httpMetadata }); return true;
}
async function routeMusicUse(request, env) {
  const s = await session(request, env); if (s.err) return s.err; const b = await readJson(request) || {};
  const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  const mid = b.music ? String(b.music) : ""; if (mid && !/^[a-z0-9]{6,24}$/.test(mid)) return json({ error: "server" }, 400);
  if (!(await attachMusic(env, s.user.id, j.id, mid))) return json({ error: "server", detail: "Das Musikstück wurde nicht gefunden." }, 404);
  const st = Object.assign({}, j.style || {}, { music: mid ? { on: true, id: mid, name: String(b.name || "").slice(0, 80), vol: ["leise", "mittel", "kraeftig"].includes(b.vol) ? b.vol : "mittel" } : null });
  await patchJob(env, j.id, { style: sanitizeStyle(st) }); return json({ ok: true, music: st.music });
}
function moodSecs(t) { const w = String(t).split(/\s+/).filter(Boolean).length; return Math.max(3.5, Math.min(9, w / 2.4 + 1.6)); }
function moodSize(t, k) { const n = String(t).length; return Math.round((n > 150 ? 58 : n > 110 ? 64 : n > 70 ? 72 : n > 40 ? 82 : 92) * (k || 1)); }
async function routeMood(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const tafel = b.variante === "tafel" && b.tafel && typeof b.tafel === "object"; const strom = b.variante !== "satz" && !tafel;
  // Paket 70: Text-Tafel. Kopfzeile, Liste und Kernsatz stehen das ganze Reel über fest im Bild (wie bei Test-Reels üblich)
  const TF = tafel ? { kopf: String(b.tafel.kopf || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120), punkte: (Array.isArray(b.tafel.punkte) ? b.tafel.punkte : []).map(x => String(x || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 90)).filter(Boolean).slice(0, 6), kern: String(b.tafel.kern || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 160), zeichen: ["x", "punkt", "zahl"].includes(b.tafel.zeichen) ? b.tafel.zeichen : "x" } : null;
  if (tafel) b.abschnitte = [[TF.kopf].concat(TF.punkte, [TF.kern]).filter(Boolean).join(" ")];
  const lines = (Array.isArray(b.abschnitte) ? b.abschnitte : []).map(x => String(x || "").replace(/[\u0000-\u001f]/g, " ").trim().replace(/^(?:[*•·\-–—]|\d+[.)])\s+/, "").trim().slice(0, 240)).filter(Boolean).slice(0, strom ? 16 : 1);
  if (!lines.length) return json({ error: "server", detail: "Bitte schreib zuerst den Text." }, 400);
  const clips = (Array.isArray(b.clips) ? b.clips : []).filter(c => c && (/^[a-z0-9]{6,24}$/.test(String(c.broll || "")) || /^https:\/\/([a-z0-9-]+\.)*(pexels\.com|pixabay\.com)\//i.test(String(c.url || "")))).slice(0, 8).map(c => ({ url: String(c.url || ""), broll: c.broll ? String(c.broll) : "", dur: Math.max(1, Number(c.dur) || 10) }));
  if (!clips.length) return json({ error: "server", detail: "Bitte wähl mindestens ein Video." }, 400);
  // Zeitplan: Gedankenstrom = jeder Abschnitt seine Zeit, Bilder wechseln mit den Gedanken; Ein Satz = eine Aussage über das ganze Reel
  const secs = strom ? lines.map(moodSecs) : tafel ? [Math.max(Number(b.dauer) > 0 ? Math.min(30, Number(b.dauer)) : 0, Math.max(8, Math.min(20, String(lines[0]).split(/\s+/).length / 3 + 3)))] : [Math.max(7, Math.min(15, moodSecs(lines[0]) + 3.5))];
  const per = clips.map(() => []); if (strom) lines.forEach((_, i) => per[Math.min(clips.length - 1, Math.floor(i * clips.length / lines.length))].push(i)); else per[0].push(0);
  let trims = clips.map((c, k) => { const want = strom ? per[k].reduce((a, i) => a + secs[i], 0) : secs[0] / clips.length; return Math.max(2.5, Math.min(c.dur - 0.1, want || 4)); });
  if (strom && clips.length > lines.length) trims = trims.slice(0, lines.length);
  const used = clips.slice(0, trims.length);
  const ACT = tafel ? "tafel_reel" : "mood_reel"; const cost = await db(env, "action_costs?action=eq." + ACT + "&select=credits"); const need = cost && cost[0] ? Number(cost[0].credits) : (tafel ? 8 : 20);
  if (creditStatus(s.acc).total < need) return json({ error: "credits", need, have: creditStatus(s.acc).total }, 402);
  // Texte zeitlich verteilen
  const SC = Math.max(0.7, Math.min(1.6, Number(b.scale) || 1));
  const texts = []; let t = 0;
  if (strom) { let k0 = 0, acc = 0; lines.forEach((l, i) => { const k = per.findIndex(a => a.includes(i)); if (k !== k0) { t = trims.slice(0, k).reduce((a, x) => a + x, 0); k0 = k; }
      const share = per[k].length ? trims[k] * (secs[i] / per[k].reduce((a, j) => a + secs[j], 0)) : secs[i];
      texts.push({ id: "m" + i + Date.now().toString(36), art: "poesie", text: l, von: 0, at: i === 0 ? 0 : Math.round((t + 0.2) * 100) / 100, dur: Math.round(Math.max(1.5, share - (i === 0 ? 0.3 : 0.5)) * 100) / 100, anim: "einblenden", y: 40, font: CAP_FONTS.includes(b.font) ? b.font : undefined, size: moodSize(l, SC) }); t += share; }); }
  else if (tafel) { const total = trims.reduce((a, x) => a + x, 0), hx = c => /^#[0-9a-f]{6}$/i.test(String(c || "")) ? String(c) : undefined, fb = b.tafel.farben || {};
    texts.push({ id: "tf" + Date.now().toString(36), art: "tafel", text: TF.kopf, items: TF.punkte, kern: TF.kern, zeichen: TF.zeichen, von: 0, at: 0, dur: Math.round(Math.max(3, total - 0.1) * 100) / 100, anim: "einblenden", y: Math.max(8, Math.min(40, Number(b.tafel.y) || 14)), c1: hx(fb.kopf), c2: hx(fb.kern), c3: hx(fb.text) }); }
  else { const total = trims.reduce((a, x) => a + x, 0); texts.push({ id: "m0" + Date.now().toString(36), art: "poesie", text: lines[0], von: 0, at: 0, dur: Math.round(Math.max(3, total - 0.3) * 100) / 100, anim: "einblenden", y: 40, font: CAP_FONTS.includes(b.font) ? b.font : undefined, size: moodSize(lines[0], SC) }); }
  const HANDLE = String(b.handle || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40), TOTAL = trims.reduce((a, x) => a + x, 0);
  if (HANDLE) texts.push({ id: "hd" + Date.now().toString(36), art: "poesie", text: HANDLE, von: 0, at: 0, dur: Math.round(Math.max(2, TOTAL - 0.4) * 100) / 100, anim: "einblenden", y: 79, font: "Montserrat", size: 44 });
  const prefs = await readPrefs(env, s.user.id);
  const style = sanitizeStyle(Object.assign({}, prefs.style || {}, { captions: false, hook: false, mood: true, tafel: tafel || undefined, ...(b.logo && /^https:\/\//.test(String(b.logo)) ? { logo: String(b.logo).slice(0, 500), logo_on: true, logo_pos: "unten" } : { logo_on: false }), abdunkeln: Math.max(0, Math.min(4, Math.round(Number(b.dunkel)) || 0)), ...(b.stimmung === "moody" ? { saettigung: -2, kontrast: 1, vignette: true, filter: "kuehl" } : b.stimmung === "warm" ? { filter: "warm", vignette: true } : b.stimmung === "sw" ? { filter: "sw", vignette: true } : {}), texts, caption: String(b.caption || "").slice(0, 2200), hashtags: Array.isArray(b.hashtags) ? b.hashtags : [] }));
  const rows = await db(env, "reel_jobs", { method: "POST", prefer: "return=representation", body: { user_id: s.user.id, title: ((tafel ? "📋 " + (TF.kopf || TF.kern) : "🌿 " + lines[0]) + (b.serie ? " · Test " + String(b.serie).slice(0, 6) : "")).slice(0, 120), status: "analyzing", kind: "reel", input_bytes: 0, style } });
  const job = rows && rows[0]; if (!job) return json({ error: "server" }, 500);
  let bytes = 0;
  try { for (let k = 0; k < used.length; k++) { const dest = keyOf(job.id, k ? "input" + (k + 1) : "input");
      if (used[k].broll) { const obj = await env.REELS_BUCKET.get(brollKey(s.user.id, used[k].broll, "mp4")); if (!obj) throw new Error("broll fehlt"); bytes += obj.size; await env.REELS_BUCKET.put(dest, obj.body, { httpMetadata: { contentType: (obj.httpMetadata && obj.httpMetadata.contentType) || "video/mp4" } }); continue; }
      const r = await fetch(used[k].url); if (!r.ok) throw new Error("clip " + r.status); const buf = await r.arrayBuffer(); bytes += buf.byteLength; await env.REELS_BUCKET.put(dest, buf, { httpMetadata: { contentType: "video/mp4" } }); } }
  catch (e) { await patchJob(env, job.id, { status: "error", error: "Ein Video konnte nicht geladen werden. Bitte wähl ein anderes." }); return json({ error: "server", detail: "Ein Video konnte nicht geladen werden. Bitte wähl ein anderes." }, 502); }
  const spent = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: need, p_action: ACT } });
  const row = Array.isArray(spent) ? spent[0] : spent; if (!row || row.ok === false) { await patchJob(env, job.id, { status: "error", error: "Nicht genug Credits." }); return json({ error: "credits", need, have: creditStatus(s.acc).total }, 402); }
  await patchJob(env, job.id, { input_bytes: bytes });
  if (b.music && /^[a-z0-9]{6,24}$/.test(String(b.music))) { if (await attachMusic(env, s.user.id, job.id, String(b.music))) await patchJob(env, job.id, { style: sanitizeStyle(Object.assign({}, style, { music: { on: true, id: String(b.music), name: String(b.music_name || "").slice(0, 80), vol: ["leise", "mittel", "kraeftig"].includes(b.music_vol) ? b.music_vol : "mittel" } })) }); }
  try { await startContainer(env, url.origin, job, "analyze", { openai_key: env.OPENAI_API_KEY, model: await modelFor(env, "fast"), lang: s.acc.content_lang || "de", max_seconds: 185, clips: used.length, trims, vocab: "", mood: true }); }
  catch (e) { await patchJob(env, job.id, { status: "error", error: "Die Werkstatt war nicht erreichbar. Bitte versuch es gleich noch einmal." }); return json({ error: "render_unavailable" }, 503); }
  return json({ ok: true, id: job.id });
}
// Reel-Profil aus Vorbild-Reels: Standbilder ansehen und daraus Stil-Vorschläge und Notizen ableiten
async function routeProfil(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {}; const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  const keys = (Array.isArray(b.keys) ? b.keys : []).filter(k => typeof k === "string" && k.startsWith("jobs/" + j.id + "/img-")).slice(0, 3); if (!keys.length) return json({ error: "server" }, 400);
  const content = [{ type: "input_text", text: "Das sind Standbilder aus Reels, die der Nutzerin gefallen." + (b.hinweis ? " Ihr Hinweis: " + String(b.hinweis).slice(0, 300) : "") }];
  for (const k of keys) content.push({ type: "input_image", image_url: await mediaUrl(env, url.origin, j.id, k.split("/").pop()) });
  const instructions = "Analysiere den Stil der Reels (Untertitel, Schrift, Farben, Kästen, Position, Textmenge, Bewegung, Bildlook). Übersetze ihn in Einstellungen für einen Reel-Editor und kurze Merksätze. Antworte NUR mit JSON: {\"stil\":{\"caption_style\":\"klar|box|elegant|leise|gross|plakat|handschrift|kino|pop|karaoke|neon|editorial|mono|pastell|kontur|magazin\",\"cap_font\":\"Poppins|Montserrat|Inter|DM Sans|Outfit|Anton|Bebas Neue|Playfair Display|DM Serif Display|Lora|Caveat Brush\",\"cap_color\":\"#RRGGBB\",\"cap_box\":\"none|dark|light|accent|custom\",\"cap_box_bg\":\"#RRGGBB\",\"cap_n\":1,\"cap_case\":\"upper|normal\",\"position\":\"auto|oben|mitte|unten\",\"hook_box\":\"accent|black|white|none|custom\",\"hook_bg\":\"#RRGGBB\",\"hook_font\":\"Poppins|Playfair Display|Lora|DM Sans\",\"filter\":\"warm|kuehl|hell|kontrast|sw|vintage\",\"tempo\":1.05,\"dauerzoom\":true},\"merksaetze\":[\"kurz, z. B. viel Bewegung, wenig Text\"],\"zusammenfassung\":\"ein Satz auf Deutsch\"}. Nur Felder, die du wirklich erkennst.";
  const r = await charged(env, s, "kira_befehl", { instructions, input: [{ role: "user", content }] }, { tier: "standard", maxTokens: 2000 }); if (r.err) return r.err;
  let d = {}; try { d = JSON.parse(String(r.text).replace(/^```(json)?|```$/g, "").trim()); } catch (e) { const m = /\{[\s\S]*\}/.exec(String(r.text)); try { d = m ? JSON.parse(m[0]) : {}; } catch (e2) {} }
  const stil = sanitizeStyle(Object.assign({}, d.stil || {})), want = Object.keys(d.stil || {}), out = {}; want.forEach(k => { if (stil[k] != null) out[k] = stil[k]; });
  return json({ stil: out, merksaetze: (Array.isArray(d.merksaetze) ? d.merksaetze : []).map(x => String(x).slice(0, 160)).slice(0, 6), zusammenfassung: String(d.zusammenfassung || "").slice(0, 300), credits: r.credits });
}

// ---------------- KIRA-Befehle im Reel-Editor (2.13) ----------------
// KIRA übersetzt einen Wunsch in Handgriffe. Der Editor führt sie sofort aus, die Kundin sieht das Ergebnis in der Vorschau und kann es rückgängig machen.
const CMD_REEL = `Du steuerst einen Reel-Editor. Die Nutzerin beschreibt, was sich an ihrem Reel ändern soll. Übersetze ihren Wunsch in Handgriffe. Ändere nur, was sie verlangt.
Das Transkript steht mit Wortnummern vor jedem Wort, z. B. 12:Hallo. Markierungen: [weg] = herausgeschnitten, [betont] = farbig hervorgehoben, [zoom], [ton]. Sätze findest du über ihren Inhalt, nicht über die genaue Formulierung. Bezieht sich der Wunsch auf „das hier“, „das Markierte“ oder „diese Wörter“, nimm die markierten Wörter.
Farben gibst du als #RRGGBB an. Farbnamen übersetzt du NIE in grelle Standard-Webfarben, sondern in diese gedeckten Designfarben:
gold #C9A227, champagner #E8D9B5, creme #F7F1E8, beige #E9DCC9, sand #D8C3A5, navy/marineblau/dunkelblau #1F2A44, blau #2F5D8A, hellblau #A9C7E3, petrol #1F5F6B, türkis #2A9D8F, mint #BFE3D0, salbei #A3B18A, grün #3A7D44, smaragd #1F7A5C, rot #B83A3A, bordeaux/weinrot #7A1F33, rosa #F2C4CE, altrosa #D8A7A7, pink #E0457B, beere #8E2C58, lila/violett #6C4C9E, lavendel #C9B8E6, orange #E07A3F, terrakotta #C66B4B, apricot #F4B183, gelb #F2C94C, senf #D1A52B, braun #7A5640, grau #8A8F98, anthrazit #2E3138, schwarz #141414, weiß #FFFFFF.
Erlaubte Handgriffe:
{"op":"untertitel","stil":"marke|klar|box|elegant|leise|gross|plakat|handschrift|kino|pop|karaoke|neon|editorial|mono|pastell|kontur|magazin"}
{"op":"untertitel","schrift":"Poppins|Montserrat|Inter|DM Sans|Outfit|Space Grotesk|Syne|Anton|Bebas Neue|Archivo Black|Playfair Display|DM Serif Display|Lora|Cormorant Garamond|Abril Fatface|Caveat Brush|Pacifico|Space Mono|stil"}
{"op":"untertitel","farbe":"#F2C94C"}   (Textfarbe der Untertitel, "stil" = wie der Stil)
{"op":"untertitel","hervorhebung":"#F2C94C"}   (Farbe des gesprochenen und der betonten Wörter, "marke" = Markenfarbe)
{"op":"untertitel","groesse":1.2}   (Faktor zur aktuellen Größe: größer 1.15 bis 1.4, kleiner 0.75 bis 0.9)
{"op":"untertitel","position":"auto|oben|mitte|unten"}  oder  {"op":"untertitel","hoehe":40}   (Oberkante in Prozent von oben, 8 bis 85; für „etwas höher“ ändere die aktuelle Höhe um 5 bis 10)
{"op":"untertitel","unterlegung":"stil|ohne|dunkel|hell|marke|#RRGGBB"}
{"op":"untertitel","woerter":2}   (Wörter pro Einblendung 1 bis 5, "stil" = wie der Stil)
{"op":"untertitel","schreibweise":"gross|normal|stil"}
{"op":"untertitel","an":false}
{"op":"untertitel","zuruecksetzen":true}   (alle eigenen Anpassungen weg, wieder wie der Stil)
{"op":"ueberschrift","text":"…","an":true,"dauer":5,"position":"auto|oben|mitte|unten","groesse":"klein|normal|gross","unterlegung":"marke|schwarz|weiss|ohne|#RRGGBB","schrift":"Poppins|Montserrat|Playfair Display|Lora|Cormorant Garamond|DM Sans|Outfit|Space Grotesk|Syne|Inter|marke","breit":true}   (nur genannte Felder; „weiter nach oben“ heißt position oben; dauer = Sekunden am Anfang, 1 bis 60, 3600 = das ganze Video)
{"op":"woerter","von":12,"bis":18,"aktion":"schneiden|behalten|betonen|nicht_betonen|zoom|kein_zoom|ton|kein_ton","ton":"kling|ping|pop|whoosh|klick|tada"}   (zoom wirkt über den ganzen Bereich: langsam hinein, halten, langsam heraus; am besten 2 bis 6 Wörter. ton wirkt auf das erste Wort, nur mit aktion "ton")
{"op":"wort_aendern","wort":7,"neu":"richtiges Wort"}   (Tippfehler oder falsch erkannte Wörter im Untertitel korrigieren)
{"op":"fuellwoerter"}   (Ähs, Ähms und Mms herausschneiden)
{"op":"text","art":"punkt|kapitel|liste|zahl|zitat|banner|notiz|zettel|chat|sticker|gedanke|nachricht|titel|stapel|kommentar|riesig","v":"story|schlicht|hand","title":"Überschrift der Liste","pfeil":true,"text":"…","text2":"Beschriftung unter der Zahl oder Erklärsatz unter dem Kapitel","items":["Punkt 1","Punkt 2"],"von":12,"bis":30,"anim":"einblenden|hoch|pop|schreiben|marker","y":20}   (Text-Einblendung über dem Video ab Wort von bis Wort bis. punkt = Kernaussage mit Pfeil, kapitel = Kapitel-Überschrift oben, liste = laufende Checkliste (items erscheinen nacheinander), zahl = große Zahl, zitat = Zitat-Karte, banner = Stichwort-Banner, notiz = handschriftliche Notiz mit Pfeil, zettel = Papierzettel mit Handschrift (z. B. Angebot am Ende), chat = Chat-Eingabeleiste mit einem Beispiel-Prompt im text und dem Programmnamen in title (z. B. ChatGPT oder Claude), gedanke = Gedanke oder Zwischenüberschrift in Handschrift oben (für Storytime), titel = Zwischentitel in sehr fetter Großschrift, Zeilen mit | trennen, stapel = Schlüsselwörter untereinander seitlich, Zeilen mit |, kommentar = Kommentar-Karte wie bei Instagram (text = Kommentar, text2 = Name), riesig = riesiger Titel über die ganze Breite, Zeilen mit |, nachricht = Nachricht oder Kundenstimme als Screenshot-Karte (nur echte Aussagen aus dem Video), sticker = kleine Form als Hingucker (text = stern|funkeln|herz|blitz|pfeil|haken, x und y in Prozent). Varianten über v: kapitel+story = elegante Kapitelzeile mit Erklärsatz in text2, liste+schlicht = schlichte nummerierte Liste mit title, aktueller Punkt in Akzentfarbe, notiz+hand = kleine weiße Randnotiz, zitat+story = Zitat ohne Kasten. Kurz halten: höchstens 8 Wörter. y = Höhe in Prozent, nur wenn gewünscht)
{"op":"text_aendern","i":0,"text":"…","anim":"pop","y":30,"entfernen":false}   (vorhandene Text-Einblendung Nummer i ändern oder entfernen)
{"op":"woerter","von":12,"bis":14,"aktion":"zoom","art":"sanft|ruck|raus|schwenk|wackeln"}   (Zoom-Art: sanft = langsam hinein, ruck = schneller Zoom-Ruck, raus = herauszoomen, schwenk = langsamer Schwenk, wackeln = Handkamera-Wackeln)
{"op":"wort_effekt","wort":12,"effekt":"glitch|blitz|wisch|unschaerfe|kein"}   (kurzer Übergangs-Effekt genau an diesem Wort)
{"op":"bild","filter":"warm|kuehl|hell|kontrast|sw|vintage|kein","kontrast":0,"waerme":0,"saettigung":0,"schaerfe":0,"haut":0,"vignette":false,"koernung":false,"dauerzoom":false}   (nur genannte Felder; kontrast, waerme, saettigung -2 bis 2, schaerfe 0 bis 3, haut 0 bis 5)
{"op":"ende","kommentar":"GUIDE","kommentar_text":"und ich schicke dir …","freebie_titel":"…","schleife":true}   (Ende des Reels: Kommentar-Stichwort, Freebie-Titel, Schleife zum Anfang; leerer Text entfernt das Element)
{"op":"bild_karte","wort":12,"art":"foto|screenshot|logo|meme","text":"Meme-Text","position":"oben|mitte|unten","groesse":"klein|mittel|gross"}   (nur für Wörter, an denen schon ein Bild hängt)
{"op":"stimme","wert":"sanft|stark|aus"}   (Stimme verbessern: Rauschen weg, Lautstärke ausgleichen)
{"op":"versprecher"}   (Versprecher und doppelte Satzanfänge herausschneiden)
{"op":"merken","text":"mehr Bewegung, weniger Text"}   (wenn sie sagt „merk dir …“ oder eine dauerhafte Vorliebe nennt)
{"op":"tempo","wert":1.1}   (Geschwindigkeit 1 bis 1.25)
{"op":"pausen","wert":"knapp|normal"}   (knapp = auch kurze Pausen raus)
{"op":"look","wert":"business|warm|editorial|energie|kino|magazin|keiner"}
{"op":"licht","belichtung":1,"haut":2}   (belichtung -2 bis 3, haut 0 bis 3, Werte sind absolut, nur genannte)
{"op":"zoom_staerke","wert":1}   (0 aus bis 2 stark)
{"op":"toene","an":false}
{"op":"logo","an":true}
{"op":"effekt","i":0,"aus":true,"entfernen":false,"text":""}
Regeln für Einblendungen: Setze nur, was zum gesprochenen Inhalt passt, und erfinde keine Fakten. Erfinde nie ein Kommentar-Stichwort, ein Angebot oder ein Freebie: Einen Kommentar-Aufruf setzt du nur, wenn die Nutzerin ihn ausdrücklich verlangt oder im Video selbst etwas zum Zusenden anbietet, und dann ausschließlich über op ende, nie als Text-Einblendung. In den ersten 3 Sekunden steht oben die Überschrift: setze dort oben nichts anderes. Pro Bereich (oben, Mitte, unten) immer nur eine Einblendung gleichzeitig.
Antworte NUR mit JSON: {"ops":[...],"antwort":"ein kurzer, freundlicher Satz, was du gemacht hast"}. Ist der Wunsch unklar oder nicht machbar (zum Beispiel Musik, Übergänge oder Einblendungen, die es noch nicht gibt), gib "ops":[] und sag es ehrlich in "antwort". Erfinde keine Inhalte.`;

async function routeCmd(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {};
  const befehl = String(b.befehl || "").trim().slice(0, 600); if (!befehl) return json({ error: "cmd_empty" }, 400);
  const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  const st = b.stand && typeof b.stand === "object" ? b.stand : {};
  const words = Array.isArray(st.woerter) ? st.woerter.slice(0, 3000) : [];
  const transcript = words.map((w, i) => i + ":" + String(w.w || "").slice(0, 40) + (w.cut ? "[weg]" : "") + (w.emph ? "[betont]" : "") + (w.zoom ? "[zoom]" : "") + (w.sound ? "[ton]" : "")).join(" ").slice(0, 30000);
  const info = Object.assign({}, st); delete info.woerter;
  const LN = { de: "Deutsch", en: "Englisch", fr: "Französisch", it: "Italienisch", es: "Spanisch", pt: "Portugiesisch", nl: "Niederländisch", sv: "Schwedisch", ca: "Katalanisch" };
  const uiLang = LN[b.ui_lang] ? b.ui_lang : (LN[s.acc.ui_lang] ? s.acc.ui_lang : "de");
  const notes = ((await readPrefs(env, s.user.id)).notes || []).join("; ");
  const instructions = CMD_REEL + "\n\nSchreib das Feld \"antwort\" auf " + LN[uiLang] + ". Neue Überschriften und korrigierte Wörter schreibst du in der Sprache des Transkripts." + (notes ? "\nGemerkte Vorlieben der Nutzerin (berücksichtigen, wenn passend): " + notes : "");
  const input = "Aktuelle Einstellungen: " + JSON.stringify(info).slice(0, 4000) + "\n\nTranskript mit Wortnummern: " + transcript + "\n\nWunsch der Nutzerin: " + befehl;
  const r = await charged(env, s, "kira_befehl", { instructions, input }, { tier: "standard", maxTokens: 2500 });
  if (r.err) return r.err;
  let d = {}; try { d = JSON.parse(String(r.text).replace(/^```(json)?|```$/g, "").trim()); } catch (e) { const m = /\{[\s\S]*\}/.exec(String(r.text)); try { d = m ? JSON.parse(m[0]) : {}; } catch (e2) { d = {}; } }
  return json({ ops: Array.isArray(d.ops) ? d.ops.slice(0, 40) : [], antwort: String(d.antwort || "").slice(0, 400), credits: r.credits });
}

// ---------------- GIFs über Giphy (Powered by GIPHY) ----------------
async function giphyRaw(env, q, limit, art) {
  const key = String(env.GIPHY_API_KEY || "").trim();
  if (!key || !q) return { ok: false, status: 0, list: [] };
  const u = "https://api.giphy.com/v1/" + (art === "sticker" ? "stickers" : "gifs") + "/search?api_key=" + encodeURIComponent(key) + "&q=" + encodeURIComponent(q) + "&limit=" + (limit || 12) + "&rating=g";
  let r; try { r = await fetch(u); } catch (e) { console.log("Giphy nicht erreichbar", e && e.message); return { ok: false, status: 0, list: [] }; }
  if (!r.ok) { console.log("Giphy Fehler", r.status, (await r.text().catch(() => "")).slice(0, 300)); return { ok: false, status: r.status, list: [] }; }
  const d = await r.json().catch(() => ({}));
  const list = (d.data || []).map(g => {
    const im = g.images || {}; const v = im.fixed_height || im.fixed_width || im.original || {}; const pr = im.fixed_width_small || im.fixed_height_small || im.fixed_width || v;
    const mp4 = v.mp4 || (im.original && im.original.mp4) || (im.original_mp4 && im.original_mp4.mp4) || (im.fixed_width && im.fixed_width.mp4) || "";
    // Sticker haben einen durchsichtigen Hintergrund: dafür die .gif-Datei nehmen, MP4 kann keine Transparenz
    if (art === "sticker") return { gif_id: g.id, titel: String(g.title || "").slice(0, 60), art: "sticker", mp4: "", src: v.url || (im.original && im.original.url) || "", preview: pr.webp || pr.url || "", w: Number(v.width) || 480, h: Number(v.height) || 270 };
    return { gif_id: g.id, titel: String(g.title || "").slice(0, 60), art: "gif", mp4: mp4, src: "", preview: pr.webp || pr.url || "", w: Number(v.width) || 480, h: Number(v.height) || 270 };
  }).filter(g => g.mp4 || g.src);
  if (!list.length) console.log("Giphy ohne Treffer", q, "Rohdaten:", (d.data || []).length, JSON.stringify(d.meta || {}).slice(0, 200));
  return { ok: true, status: r.status, list };
}
async function giphySearch(env, q, limit) { return (await giphyRaw(env, q, limit)).list; }
async function routeGifs(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  if (!String(env.GIPHY_API_KEY || "").trim()) return json({ error: "gifs_off" }, 503);
  const q = String(url.searchParams.get("q") || "").trim().slice(0, 50);
  const r = await giphyRaw(env, q, 12, url.searchParams.get("art") === "sticker" ? "sticker" : "gif");
  if (!r.ok) return json({ error: "gifs_failed", status: r.status }, 502);
  return json({ gifs: r.list });
}
// Für KI-Vorschläge ohne Auswahl das erste passende GIF vorwählen
async function preselectGifs(env, effects) {
  for (const fx of effects || []) {
    if (fx && fx.type === "gif" && !fx.mp4 && fx.suche) { const g = (await giphySearch(env, fx.suche, 1))[0]; if (g) Object.assign(fx, g); }
  }
  return effects;
}

// Text-Einblendungen (2.14)
const TEXT_ARTS = ["punkt", "kapitel", "liste", "zahl", "zitat", "banner", "notiz", "poesie", "zettel", "chat", "sticker", "gedanke", "nachricht", "titel", "stapel", "kommentar", "riesig", "tafel"], TEXT_ANIMS = ["einblenden", "hoch", "pop", "schreiben", "marker"];
const imgKey = k => typeof k === "string" && /^jobs\/[0-9a-f-]{36}\/img-[a-z0-9]{8}\.(jpg|jpeg|png|webp)$/i.test(k);
// Ende des Reels (2.16)
// Verknüpfung mit einem Thema aus „Meine Woche“ (KIRA-Agent)
function sanitizeAgent(a) {
  if (!a || typeof a !== "object") return null; const id = v => /^[0-9a-f-]{36}$/.test(String(v || "")) ? String(v) : null;
  const o = { week: /^\d{4}-\d\d-\d\d$/.test(String(a.week || "")) ? a.week : null, topic_id: /^[a-z0-9]{4,20}$/i.test(String(a.topic_id || "")) ? String(a.topic_id) : null, item_id: id(a.item_id), titel: String(a.titel || "").slice(0, 160), applied: !!a.applied, linked: !!a.linked };
  return o.week && o.topic_id ? o : null;
}
function sanitizeEnde(e) {
  if (!e || typeof e !== "object") return null;
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  const o = { kommentar: str(e.kommentar, 24), kommentar_text: str(e.kommentar_text, 70), freebie_titel: str(e.freebie_titel, 60), freebie_key: typeof e.freebie_key === "string" && /^jobs\/[0-9a-f-]{36}\/img-[a-z0-9]{8}\.(png|jpg|jpeg|webp)$/i.test(e.freebie_key) ? e.freebie_key : "", schleife: !!e.schleife, dauer: Math.max(2, Math.min(6, Number(e.dauer) || 3.5)) };
  return (o.kommentar || o.freebie_titel || o.freebie_key || o.schleife) ? o : null;
}
function sanitizeTexts(list) {
  if (!Array.isArray(list)) return [];
  const str = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  return list.slice(0, 40).map(t => {
    if (!t || !TEXT_ARTS.includes(t.art)) return null;
    const von = Math.round(Number(t.von)); if (!isFinite(von) || von < 0) return null;
    const bis = t.bis == null || t.bis === "" || !isFinite(Number(t.bis)) ? null : Math.max(von, Math.round(Number(t.bis)));
    const poe = t.art === "poesie" || t.art === "tafel";
    const o = { id: str(t.id, 24), art: t.art, text: str(t.text, poe ? 260 : 160), at: t.at != null && isFinite(Number(t.at)) ? Math.max(0, Number(t.at)) : undefined, dur: t.dur != null && isFinite(Number(t.dur)) ? Math.max(0.5, Math.min(poe ? 180 : 10, Number(t.dur))) : undefined, text2: str(t.text2, 40), von, bis, anim: TEXT_ANIMS.includes(t.anim) ? t.anim : "einblenden", y: t.y == null || t.y === "" || !isFinite(Number(t.y)) ? null : Math.max(4, Math.min(90, Math.round(Number(t.y)))), off: !!t.off };
    if (["story", "schlicht", "hand"].includes(t.v)) o.v = t.v; if (t.title) o.title = str(t.title, 60); if (t.font === "Poppins Black") o.font = "Poppins Black"; if (t.pfeil) o.pfeil = true;
    if (t.x != null && t.x !== "" && isFinite(Number(t.x))) o.x = Math.max(2, Math.min(98, Math.round(Number(t.x))));
    if (t.art === "sticker" && isFinite(Number(t.size)) && Number(t.size) > 0) o.size = Math.max(40, Math.min(300, Math.round(Number(t.size))));
    if (t.scale != null && isFinite(Number(t.scale))) o.scale = Math.max(40, Math.min(220, Math.round(Number(t.scale)))); if (/^#[0-9a-f]{6}$/i.test(String(t.color || ""))) o.color = String(t.color);
    if (poe && CAP_FONTS.includes(t.font)) o.font = t.font;
    if (poe && isFinite(Number(t.size)) && Number(t.size) > 0) o.size = Math.max(36, Math.min(150, Math.round(Number(t.size))));
    if (t.art === "liste") o.items = (Array.isArray(t.items) ? t.items : String(t.text || "").split(/\n|;/)).map(x => str(x, 60)).filter(Boolean).slice(0, 6);
    if (t.art === "tafel") { o.text = str(t.text, 120); o.items = (Array.isArray(t.items) ? t.items : []).map(x => str(x, 90)).filter(Boolean).slice(0, 6); o.kern = str(t.kern, 160); o.zeichen = ["x", "punkt", "zahl"].includes(t.zeichen) ? t.zeichen : "x";
      ["c1", "c2", "c3"].forEach(k => { if (/^#[0-9a-f]{6}$/i.test(String(t[k] || ""))) o[k] = String(t[k]); }); return (o.text || o.items.length || o.kern) ? o : null; }
    return (o.text || (o.items && o.items.length)) ? o : null;
  }).filter(Boolean);
}
function sanitizeStyle(st) {
  st = st && typeof st === "object" ? st : {};
  const hex = v => /^#[0-9a-f]{6}$/i.test(String(v || "")) ? String(v) : undefined;
  const num = (v, a, b) => v == null || v === "" || !isFinite(Number(v)) ? null : Math.max(a, Math.min(b, Number(v)));
  return { accent: hex(st.accent) || "#E6007E", position: ["auto", "unten", "mitte", "oben", "frei"].includes(st.position) ? st.position : "auto",
    cap_font: CAP_FONTS.includes(st.cap_font) ? st.cap_font : null, cap_color: hex(st.cap_color) || null, cap_hl: hex(st.cap_hl) || null,
    cap_scale: num(st.cap_scale, 0.6, 1.6), cap_y: num(st.cap_y, 8, 85), cap_box: ["none", "dark", "light", "accent", "custom"].includes(st.cap_box) ? st.cap_box : null,
    cap_box_bg: hex(st.cap_box_bg) || null, cap_n: st.cap_n == null ? null : (Math.round(num(st.cap_n, 1, 5)) || null), cap_case: ["upper", "normal"].includes(st.cap_case) ? st.cap_case : null,
    size: ["klein", "mittel", "gross"].includes(st.size) ? st.size : "mittel", hook: st.hook !== false, captions: st.captions !== false,
    caption_style: CAPTION_STYLES.includes(st.caption_style) ? st.caption_style : "klar", look: LOOKS.includes(st.look) ? st.look : null, effects: sanitizeEffects(st.effects),
    brand_font: BRAND_FONTS.includes(st.brand_font) ? st.brand_font : null, logo_on: !!st.logo_on, mood: st.mood ? true : undefined, tafel: st.tafel ? true : undefined, frame: sanitizeFrame(st.frame), music: st.music && typeof st.music === "object" && st.music.on && /^[a-z0-9]{6,24}$/.test(String(st.music.id || "")) ? { on: true, id: String(st.music.id), name: String(st.music.name || "").slice(0, 80), vol: ["leise", "mittel", "kraeftig"].includes(st.music.vol) ? st.music.vol : "mittel" } : undefined, logo_pos: st.logo_pos === "unten" ? "unten" : undefined, hook_box: ["klar", "fein", "zeilen", "neon", "accent", "black", "white", "none", "custom"].includes(st.hook_box) ? st.hook_box : "accent", hook_bg: /^#[0-9a-fA-F]{6}$/.test(st.hook_bg || "") ? st.hook_bg : null, hook_pos: ["auto", "oben", "mitte", "unten", "frei"].includes(st.hook_pos) ? st.hook_pos : "auto", hook_y: num(st.hook_y, 2, 88), hook_size: ["klein", "normal", "gross"].includes(st.hook_size) ? st.hook_size : "normal", hook_wide: !!st.hook_wide, hook_dur: num(st.hook_dur, 1, 3600), tempo: num(st.tempo, 1, 1.25), pausen: ["knapp", "sehr"].includes(st.pausen) ? st.pausen : null, hook_scale: num(st.hook_scale, 0.5, 2.6), hook_anim: st.hook_anim === "schreiben" ? "schreiben" : null, hook_sub: st.hook_sub ? String(st.hook_sub).slice(0, 90) : null, hook_sub_y: num(st.hook_sub_y, 3, 90), cap_x: num(st.cap_x, 3, 97), ende_stil: ["hand", "gross2"].includes(st.ende_stil) ? st.ende_stil : null, ende_color: /^#[0-9a-f]{6}$/i.test(String(st.ende_color || "")) ? st.ende_color : null, hook_zwei: st.hook_zwei ? true : undefined, hook_upper: st.hook_upper ? true : undefined, hook_color: /^#[0-9a-f]{6}$/i.test(String(st.hook_color || "")) ? st.hook_color : null, hook_sub_font: st.hook_sub_font === "Poppins BoldItalic" ? "Poppins BoldItalic" : null, hook_sub_color: /^#[0-9a-f]{6}$/i.test(String(st.hook_sub_color || "")) ? st.hook_sub_color : null, hook2_color: /^#[0-9a-f]{6}$/i.test(String(st.hook2_color || "")) ? st.hook2_color : null, kw_color: /^#[0-9a-f]{6}$/i.test(String(st.kw_color || "")) ? st.kw_color : null, zoom_welle: st.zoom_welle ? true : undefined, kw_top: st.kw_top ? true : undefined, ton_vol: num(st.ton_vol, 0, 2), kontrast: num(st.kontrast, -2, 2), abdunkeln: num(st.abdunkeln, 0, 4), waerme: num(st.waerme, -2, 2), saettigung: num(st.saettigung, -2, 2), schaerfe: num(st.schaerfe, 0, 3),
    filter: ["warm", "kuehl", "hell", "kontrast", "sw", "vintage"].includes(st.filter) ? st.filter : null, vignette: !!st.vignette, koernung: !!st.koernung, dauerzoom: !!st.dauerzoom, ende: sanitizeEnde(st.ende), agent: sanitizeAgent(st.agent), cover: st.cover && typeof st.cover.key === "string" && /^jobs\/[0-9a-f-]{36}\/img-[a-z0-9]{8}\.(jpg|jpeg|png|webp)$/i.test(st.cover.key) ? { key: st.cover.key, layout: ["oben", "mitte", "unten"].includes(st.cover.layout) ? st.cover.layout : "oben", t: Number(st.cover.t) || 0, title: String(st.cover.title || "").slice(0, 80) } : null, stil_paket: ["walk", "news", "tipps", "story"].includes(st.stil_paket) ? st.stil_paket : null, stimme: ["sanft", "stark"].includes(st.stimme) ? st.stimme : null, cap_round: st.cap_round === false ? false : null, caption: typeof st.caption === "string" ? st.caption.slice(0, 2200) : null, hashtags: Array.isArray(st.hashtags) ? st.hashtags.map(h => String(h).slice(0, 40)).slice(0, 15) : null,
    split: st.split && imgKey(st.split.key) ? { key: st.split.key, dauer: Math.max(1.5, Math.min(5, Number(st.split.dauer) || 3)) } : null,
    titelkarte: st.titelkarte && typeof st.titelkarte === "object" && (String(st.titelkarte.titel || "").trim() || (Array.isArray(st.titelkarte.keys) && st.titelkarte.keys.some(imgKey))) ? { titel: String(st.titelkarte.titel || "").trim().slice(0, 60), keys: (Array.isArray(st.titelkarte.keys) ? st.titelkarte.keys : []).filter(imgKey).slice(0, 3), dauer: Math.max(1, Math.min(4, Number(st.titelkarte.dauer) || 2)) } : null, texts: sanitizeTexts(st.texts), hook_font: BRAND_FONTS.includes(st.hook_font) ? st.hook_font : null,
    zoom_scale: st.zoom_scale == null ? null : Math.max(0, Math.min(2, Number(st.zoom_scale) || 0)), sounds_off: !!st.sounds_off,
    licht: Math.max(-2, Math.min(3, Math.round(Number(st.licht) || 0))), haut: Math.max(0, Math.min(5, Math.round(Number(st.haut) || 0))), haut_hell: num(st.haut_hell, 0, 3), teint: num(st.teint, 0, 3),
    logo: /^https:\/\/[^\s"'<>]{8,500}$/.test(String(st.logo || "")) ? String(st.logo) : null };
}

function sanitizeFrame(f) {
  if (!f || typeof f !== "object" || !["folie", "gesicht", "ganz", "folgen", "geteilt"].includes(f.layout)) return undefined;
  const n = v => Math.max(0, Math.round(Number(v) || 0)), o = { layout: f.layout, w: n(f.w), h: n(f.h) }; if (!o.w || !o.h) return undefined;
  if (f.tile && typeof f.tile === "object") o.tile = { x: n(f.tile.x), y: n(f.tile.y), cw: n(f.tile.cw), ch: n(f.tile.ch) };
  if (f.cw != null) { o.cw = n(f.cw); o.cx = n(f.cx); }
  if (Array.isArray(f.two)) o.two = f.two.slice(0, 2).map(p => ({ x: +Number(p.x || 0).toFixed(3), y: +Number(p.y || 0).toFixed(3), s: +Number(p.s || 0).toFixed(3) }));
  return o;
}
function sanitizeWords(words, max) {
  return (Array.isArray(words) ? words : []).slice(0, 3000).map(w => {
    const o = { w: String(w.w || "").slice(0, 60), s: Number(w.s) || 0, e: Number(w.e) || 0 };
    if (w.cut) o.cut = true; if (w.emph) o.emph = true; if (w.zoom) o.zoom = true; if (["ruck", "raus", "schwenk", "wackeln"].includes(w.zt)) o.zt = w.zt; if (["glitch", "blitz", "wisch", "unschaerfe"].includes(w.vfx)) o.vfx = w.vfx; if (w.hide) o.hide = true; if (w.pip && /^jobs\/[0-9a-f-]{36}\/pip-[a-z0-9]{8}\.(mp4|mov|webm)$/i.test(w.pip.key || "")) o.pip = { key: w.pip.key, pos: ["oben-rechts", "oben-links", "unten-rechts", "unten-links"].includes(w.pip.pos) ? w.pip.pos : "oben-rechts", size: w.pip.size === "mittel" ? "mittel" : "klein", dur: Math.max(1, Math.min(8, Number(w.pip.dur) || 3)) };
    if (["kling", "ping", "pop", "whoosh", "klick", "tada"].includes(w.sound)) o.sound = w.sound;
    if (w.image && typeof w.image.key === "string" && w.image.key.startsWith("jobs/")) o.image = { key: w.image.key.slice(0, 200), dur: Math.min(4, Math.max(0.8, Number(w.image.dur) || 1.8)), pos: ["oben", "mitte", "unten"].includes(w.image.pos) ? w.image.pos : "oben", size: ["klein", "mittel", "gross"].includes(w.image.size) ? w.image.size : "mittel" }; if (o.image) { if (["foto", "screenshot", "logo", "meme"].includes(w.image.art)) o.image.art = w.image.art; if (w.image.text) o.image.text = String(w.image.text).slice(0, 40); }
    return o;
  }).filter(w => w.w && w.e >= w.s && (!max || w.s <= max + 1));
}

async function routeSave(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request); if (!b) return json({ error: "server" }, 400);
  const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  // Nur den Namen ändern: geht immer, auch während das Reel erstellt wird (2.13.1)
  if (b.only_title) { const t = String(b.title || "").trim().slice(0, 120); if (!t) return json({ error: "server" }, 400); await patchJob(env, j.id, { title: t }); return json({ ok: true, title: t }); }
  if (!["ready", "done", "error"].includes(j.status)) return json({ error: "busy" }, 409);
  const words = sanitizeWords(b.words, Number(j.duration) || 0);
  for (const w of words) if (w.image && !w.image.key.startsWith("jobs/" + j.id + "/")) delete w.image;
  const patch = { words, hook_titel: String(b.hook_titel || "").slice(0, 120), style: sanitizeStyle(b.style) };
  if (typeof b.title === "string" && b.title.trim()) patch.title = b.title.trim().slice(0, 120);
  await patchJob(env, j.id, patch);
  return json({ ok: true });
}

// ---------------- 2.84: Test-Reels mit anderen Hooks ----------------
// Gleiches Video, gleiche Bearbeitung, nur eine andere Überschrift. Jede Variante ist ein eigenes Reel und nutzt das Original-Video mit (kein zweites Hochladen).
async function routeVarianten(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request) || {};
  const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  if ((j.kind || "reel") !== "reel" || (j.clips && j.clips.draft)) return json({ error: "busy", detail: "Test-Reels mit anderen Hooks gehen bei Reels aus deinem eigenen Video." }, 409);
  if (!["ready", "done"].includes(j.status)) return json({ error: "busy", detail: "Das Reel ist noch nicht bereit. Bitte warte kurz." }, 409);
  const hooks = (Array.isArray(b.hooks) ? b.hooks : []).map(h => String(h || "").replace(/\s+/g, " ").trim().slice(0, 120)).filter(Boolean).slice(0, 5);
  if (!hooks.length) return json({ error: "server", detail: "Bitte mindestens einen weiteren Hook eintragen." }, 400);
  const srcId = j.source_id && validId(j.source_id) && !(await env.REELS_BUCKET.head(keyOf(j.id, "input"))) ? j.source_id : j.id;
  if (j.input_deleted || !(await env.REELS_BUCKET.head(keyOf(srcId, "input")))) return json({ error: "input_deleted", detail: "Das Original-Video ist nicht mehr gespeichert. Lade es bitte neu hoch." }, 410);
  // Preis pro Variante: in Supabase unter action_costs „reel_variante“ (ohne Eintrag kostenlos)
  const cost = await db(env, "action_costs?action=eq.reel_variante&select=credits"); const per = cost && cost[0] ? Number(cost[0].credits) || 0 : 0;
  if (per > 0) { const sp = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: per * hooks.length, p_action: "reel_variante", p_note: hooks.length + " Test-Reels" } }); const r0 = Array.isArray(sp) ? sp[0] : sp; if (!r0 || r0.ok === false) return json({ error: "credits", need: per * hooks.length, have: creditStatus(s.acc).total }, 402); }
  const pre = "jobs/" + j.id + "/", out = [];
  let files = []; try { const li = await env.REELS_BUCKET.list({ prefix: pre, limit: 1000 }); files = (li && li.objects) || []; } catch (e) {}
  files = files.filter(o => { const n = o.key.slice(pre.length); return n && !/^input\d*$/.test(n) && !["final.mp4", "final.jpg", "check.jpg", "source.mp4"].includes(n) && o.size < 60 * 1024 * 1024; });
  for (let i = 0; i < hooks.length; i++) {
    const rows = await db(env, "reel_jobs", { method: "POST", prefer: "return=representation", body: { user_id: s.user.id, title: String((j.title || "Reel").replace(/ · Test \d+$/, "") + " · Test " + (i + 2)).slice(0, 120), status: "uploading", kind: "reel", source_id: srcId, input_bytes: 0 } });
    const nj = rows && rows[0]; if (!nj) break;
    for (const o of files) { try { const g = await env.REELS_BUCKET.get(o.key); if (g) await env.REELS_BUCKET.put("jobs/" + nj.id + "/" + o.key.slice(pre.length), await g.arrayBuffer(), { httpMetadata: g.httpMetadata }); } catch (e) { console.log("Variante Datei", o.key, e && e.message); } }
    const rw = x => JSON.parse(JSON.stringify(x == null ? null : x).split(pre).join("jobs/" + nj.id + "/"));
    const style = rw(j.style || {}) || {}; if (style.agent) style.agent = Object.assign({}, style.agent, { applied: true, linked: true });
    await patchJob(env, nj.id, { status: "ready", duration: j.duration, has_audio: j.has_audio, length: j.length, words: rw(j.words || []), style, hook_titel: hooks[i], bild_ideen: j.bild_ideen || [] });
    out.push({ id: nj.id, hook: hooks[i] });
  }
  if (!out.length) return json({ error: "server", detail: "Die Varianten ließen sich nicht anlegen." }, 500);
  return json({ ok: true, varianten: out });
}

async function routeRender(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const b = await readJson(request); if (!b) return json({ error: "server" }, 400);
  const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
  if (j && j.input_deleted) return json({ error: "input_deleted" }, 410);
  if (j.kind === "fertig") return json({ error: "busy", detail: "Dieses Video wurde ohne Bearbeitung übernommen. Es kann direkt eingeplant werden." }, 409);
  const moodJob = !!(j.style && (j.style.mood || (j.style.texts || []).some(t => t && t.art === "poesie")));
  // Entwurf aus langem Video: Hängt die Vorbereitung (Titel, Zooms, Töne) länger als 90 Sekunden, trotzdem erstellen, die Wörter sind ja da
  const age = Date.now() - new Date(j.updated_at || j.created_at || 0).getTime();
  const isDraft = !!(j.clips && j.clips.source_id && (j.clips.draft || j.clips.clip));
  if (isDraft && (j.status === "ready" || j.status === "error") && !(j.words || []).length) j.status = "analyzing_fix";
  if ((j.status === "analyzing" && isDraft && age > 90000) || j.status === "analyzing_fix") {
    // Vorbereitung hängt oder hat keine Wörter geliefert: Wörter direkt aus dem langen Video übernehmen und freigeben
    let ws = j.words || [];
    if (!ws.length && j.clips.source_id) { const src = await getJob(env, s, j.clips.source_id); const W = (src && src.clips && src.clips.words) || [], c = j.clips.clip || {};
      const parts = Array.isArray(c.teile) && c.teile.length ? c.teile : [{ start: c.start, end: c.end }];
      ws = []; parts.forEach(sp => W.forEach(x => { if (Number(x[1]) >= Number(sp.start) - 0.1 && Number(x[2]) <= Number(sp.end) + 0.1) ws.push({ w: String(x[0]), s: Number(x[1]), e: Number(x[2]) }); })); }
    if (ws.length) { j.status = "ready"; j.words = sanitizeWords(ws); await patchJob(env, j.id, { status: "ready", words: j.words, has_audio: true }); }
    else if (j.status === "analyzing_fix") return json({ error: "busy", detail: "In diesem Ausschnitt habe ich keine gesprochenen Wörter gefunden. Lege den Clip im Clip-Editor bitte neu an." }, 409); }
  if (j.status === "analyzing" && isDraft) return json({ error: "busy", detail: "Der Entwurf wird noch vorbereitet (Titel, Zooms, Töne). Bitte warte noch " + Math.max(10, Math.round((90000 - age) / 1000)) + " Sekunden und klick dann noch einmal." }, 409);
  // Ein Erstellen, das seit über 6 Minuten keine Rückmeldung gibt, gilt als abgebrochen (z. B. Neustart der Werkstatt)
  if (j.status === "rendering" && age > 6 * 60000) { j.status = (j.words || []).length || moodJob ? "ready" : "error"; j.renders = Math.max(0, (Number(j.renders) || 1) - 1); await patchJob(env, j.id, { status: j.status, renders: j.renders }); }
  if (!["ready", "done", "error"].includes(j.status) || !(j.words || []).length && j.has_audio && !moodJob) return json({ error: "busy", detail: "Das Reel ist noch nicht bereit (Status: " + j.status + (!(j.words || []).length ? ", keine Wörter" : "") + "). Bitte warte kurz und versuch es noch einmal." }, 409);
  let credits = null;
  if (j.renders >= 3) {
    const cost = await db(env, "action_costs?action=eq.reel_rerender&select=credits");
    const need = cost && cost[0] ? Number(cost[0].credits) : 5;
    const spent = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: need, p_action: "reel_rerender" } });
    const row = Array.isArray(spent) ? spent[0] : spent;
    if (!row || row.ok === false) return json({ error: "credits", need, have: creditStatus(s.acc).total }, 402);
    const st = creditStatus(s.acc);
    credits = { monthly: row.monthly_left, monthly_total: st.monthly_total, bonus: row.bonus_left, total: row.monthly_left + row.bonus_left };
  }
  // Freistellungs-Effekte kosten pro Schnitt extra (Rechenzeit auf einer Grafikkarte)
  const nCut = ((j.style && j.style.effects) || []).filter(e => CUTOUT_TYPES.includes(e.type) && !e.off).length;
  let cutCredits = 0;
  if (nCut) {
    if (!env.REPLICATE_API_TOKEN) return json({ error: "cutout_off" }, 503);
    const cc = await db(env, "action_costs?action=eq.reel_cutout&select=credits"); const per = cc && cc[0] ? Number(cc[0].credits) : 8;
    const sp = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: nCut * per, p_action: "reel_cutout", p_note: nCut + " Freistellungs-Effekte" } });
    const r0 = Array.isArray(sp) ? sp[0] : sp;
    if (!r0 || r0.ok === false) {
      if (credits) { const c2 = await db(env, "action_costs?action=eq.reel_rerender&select=credits"); await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: c2 && c2[0] ? Number(c2[0].credits) : 5, p_action: "reel_rerender" } }); }
      return json({ error: "credits", need: nCut * per, have: creditStatus(s.acc).total }, 402);
    }
    cutCredits = nCut * per;
    credits = { monthly: r0.monthly_left, bonus: r0.bonus_left, total: r0.monthly_left + r0.bonus_left, monthly_total: creditStatus(s.acc).monthly_total };
  }
  await patchJob(env, j.id, { status: "rendering", renders: j.renders + 1, error: null, cutout_credits: cutCredits });
  try {
    const dr = j.clips && j.clips.draft && j.clips.source_id ? { draft: true, clip: j.clips.clip, src_id: j.clips.source_id, src_token: await hmac(env, "internal|" + j.clips.source_id) } : {};
    await startContainer(env, url.origin, j, "render", Object.assign({ lang: s.acc.content_lang || "de", words: j.words, hook_titel: j.hook_titel, style: j.style, replicate_key: nCut ? env.REPLICATE_API_TOKEN : undefined }, dr));
  } catch (e) {
    console.log("Werkstatt nicht erreichbar:", e && e.message);
    if (cutCredits) await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: cutCredits, p_action: "reel_cutout" } });
    if (credits) { const cost = await db(env, "action_costs?action=eq.reel_rerender&select=credits"); await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: s.payer || s.user.id, p_amount: cost && cost[0] ? Number(cost[0].credits) : 5, p_action: "reel_rerender" } }); }
    await patchJob(env, j.id, { status: j.status === "done" ? "done" : "ready", renders: j.renders });
    return json({ error: "render_unavailable" }, 503);
  }
  return json({ ok: true, credits });
}

// ---------------- Raum-Wechsel (2.81): Hintergründe im Markenlook für Reels ----------------
// KIRA entwirft aus dem Look der Marke feste Räume. Ein Raum wird einmal erzeugt, liegt in der Raum-Bibliothek der Nutzerin
// und kann in jedem Reel verwendet werden. Im Reel wird die Person freigestellt und vor den Raum gesetzt (Profi-Effekt).
const RAUM_SETS = [
  { id: "studio", name: "Ruhiges Studio", text: "ein ruhiger, aufgeräumter Raum: glatte Wand in {hell}, ein schlichtes Holzregal mit wenigen Büchern und einer Vase, eine große Grünpflanze am Rand, kleine Akzente in {haupt}" },
  { id: "salon", name: "Salon", text: "ein eleganter Salon: Wand in {sanft}, ein Samtsessel in {haupt}, ein großer Kunstdruck mit Farbflächen in {haupt} und {dunkel}, eine Lampe mit Messing in {highlight}" },
  { id: "arbeitsplatz", name: "Arbeitsplatz", text: "ein heller Arbeitsplatz: Schreibtisch mit aufgeklapptem Laptop, Notizbuch in {haupt}, Kaffeetasse, Pinnwand mit Karten, Fenster mit Tageslicht seitlich" },
  { id: "leseecke", name: "Leseecke", text: "eine gemütliche Leseecke: Bücherwand, weicher Teppich, Kissen in {sanft} und {haupt}, Stehlampe mit warmem Licht, eine Pflanze" },
  { id: "fenster", name: "Fensterlicht", text: "ein lichtdurchflutetes Zimmer: großes Fenster mit leichten Vorhängen, Pflanzen auf der Fensterbank, draußen unscharf Bäume, Wand in {hell}, ein Detail in {haupt}" },
];
const RAUM_FOTO = { natuerlich: "natürliches Tageslicht, echte Farben", warm: "warmes, weiches Licht, goldene Töne", kuehl: "kühles, klares Licht", hell: "hell und luftig, viel Licht", sw: "zurückhaltende, fast farblose Töne", kontrast: "kräftiger Kontrast, satte Schatten", schleier: "ruhige, zurückgenommene Farben", bunt: "kräftige, fröhliche Farben" };
function raumLibKey(uid, name) { return keyOf(uid, name); }
function raumPrompt(v, set, wunsch) {
  const hx = x => /^#[0-9a-f]{6}$/i.test(String(x || "")) ? String(x).toUpperCase() : "";
  const map = { hell: hx(v.farbe_hintergrund) || "warmem Off-White", haupt: hx(v.farbe_haupt) || "einer Akzentfarbe", sanft: hx(v.farbe_sanft) || "einem zarten Pastellton", dunkel: hx(v.farbe_akzent) || hx(v.farbe_text) || "dunklem Blau", highlight: hx(v.farbe_highlight) || "Gold" };
  const txt = (set ? set.text : "ein stimmiger Raum").replace(/\{(\w+)\}/g, (m, k) => map[k] || m);
  return "Fotorealistisches Foto im Hochformat 9:16 als Hintergrund für ein Video. Ein Raum ohne Menschen: " + txt + ". " +
    (wunsch ? "Wunsch: " + String(wunsch).slice(0, 300) + ". " : "") +
    "Kamera auf Brusthöhe, gerade Perspektive, leichte Tiefenunschärfe, als säße gleich eine Person in der Bildmitte vor der Kamera. Die Mitte bleibt ruhig (Wand oder schlichte Fläche), Details stehen links und rechts und im oberen Drittel. " +
    "Licht: " + (RAUM_FOTO[v.fotostil] || "natürliches, weiches Licht") + ". Hochwertige Interior-Fotografie, wohnlich, nicht steril. Keine Personen, kein Text, keine Buchstaben, keine Logos, keine Bildschirminhalte.";
}
async function raumLib(env, origin, uid) {
  const out = [];
  try { const l = await env.REELS_BUCKET.list({ prefix: keyOf(uid, "raum-"), limit: 40 });
    for (const o of (l.objects || []).sort((a, b) => (b.uploaded || 0) - (a.uploaded || 0))) { const name = o.key.split("/").pop(); out.push({ name, set: name.split("-")[1] || "", url: await mediaUrl(env, origin, uid, name) }); } } catch (e) {}
  return out;
}
async function routeRaum(request, env, url, m) {
  const s = await session(request, env); if (s.err) return s.err;
  const uid = s.user.id, origin = url.origin;
  if (m === "GET") {
    const brand = await loadBrand(env, uid), v = brand.visuell || {};
    return json({ sets: RAUM_SETS.map(x => ({ id: x.id, name: x.name, prompt: raumPrompt(v, x, "") })), raeume: await raumLib(env, origin, uid), hat_look: !!(v.layout || v.farbe_haupt) });
  }
  const b = await readJson(request) || {};
  if (b.action === "use") { // Raum aus der Bibliothek in einen Auftrag übernehmen
    const j = await getJob(env, s, b.id); if (!j) return json({ error: "not_found" }, 404);
    const name = String(b.name || ""); if (!/^raum-[a-z]+-[a-z0-9]{6,12}\.(png|jpg|webp)$/.test(name)) return json({ error: "server" }, 400);
    const obj = await env.REELS_BUCKET.get(raumLibKey(uid, name)); if (!obj) return json({ error: "not_found" }, 404);
    const jn = "img-" + name; await env.REELS_BUCKET.put(keyOf(j.id, jn), obj.body, { httpMetadata: { contentType: (obj.httpMetadata && obj.httpMetadata.contentType) || "image/png" } });
    return json({ key: keyOf(j.id, jn), url: await mediaUrl(env, origin, j.id, jn) });
  }
  if (b.action === "delete") { const name = String(b.name || ""); if (/^raum-[a-z]+-[a-z0-9]{6,12}\.(png|jpg|webp)$/.test(name)) await env.REELS_BUCKET.delete(raumLibKey(uid, name)); return json({ ok: true, raeume: await raumLib(env, origin, uid) }); }
  if (b.action === "make") {
    const set = RAUM_SETS.find(x => x.id === b.set) || (b.wunsch ? { id: "eigen", text: "ein Raum nach Wunsch" } : null); if (!set) return json({ error: "server" }, 400);
    const lib = await raumLib(env, origin, uid); if (lib.length >= 40) return json({ error: "server", detail: "Deine Raum-Bibliothek ist voll (40 Räume). Lösch zuerst einen." }, 400);
    const cost = await db(env, "action_costs?action=eq.ki_bild&select=credits"); const need = cost && cost[0] ? Number(cost[0].credits) : 6;
    if (creditStatus(s.acc).total < need) return json({ error: "credits", need, have: creditStatus(s.acc).total }, 402);
    const brand = await loadBrand(env, uid), v = brand.visuell || {};
    const st = await db(env, "settings?key=in.(image_model,image_quality)&select=key,value"), cfg = {}; (st || []).forEach(x => { cfg[x.key] = x.value; });
    const model = cfg.image_model && cfg.image_model !== "auto" ? cfg.image_model : "gpt-image-1";
    const res = await fetch("https://api.openai.com/v1/images/generations", { method: "POST", headers: { Authorization: "Bearer " + env.OPENAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt: raumPrompt(v, set.id === "eigen" ? null : set, b.wunsch), size: "1024x1536", quality: cfg.image_quality || "medium", n: 1 }) });
    if (!res.ok) { console.log("Raum-Bild", res.status, (await res.text()).slice(0, 300)); return json({ error: "server", detail: "Der Raum konnte gerade nicht erzeugt werden. Bitte versuch es gleich noch einmal." }, 502); }
    const out = await res.json(); const b64 = out && out.data && out.data[0] && out.data[0].b64_json; if (!b64) return json({ error: "server" }, 502);
    const bin = atob(b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const spent = await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: s.payer || uid, p_amount: need, p_action: "ki_bild", p_note: "Raum für Reels: " + set.id } });
    const row = Array.isArray(spent) ? spent[0] : spent; if (!row || row.ok === false) return json({ error: "credits", need, have: creditStatus(s.acc).total }, 402);
    const name = "raum-" + set.id + "-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8) + ".png";
    await env.REELS_BUCKET.put(raumLibKey(uid, name), bytes, { httpMetadata: { contentType: "image/png" } });
    return json({ ok: true, name, url: await mediaUrl(env, origin, uid, name), raeume: await raumLib(env, origin, uid) });
  }
  return json({ error: "server" }, 400);
}

async function routeImage(request, env) {
  const s = await session(request, env); if (s.err) return s.err;
  let form; try { form = await request.formData(); } catch { return json({ error: "server" }, 400); }
  const j = await getJob(env, s, form.get("id")); if (!j) return json({ error: "not_found" }, 404);
  const f = form.get("file");
  if (!f || typeof f === "string" || !IMG_TYPES[f.type]) return json({ error: "file_type" }, 400);
  if (f.size > 8 * 1024 * 1024) return json({ error: "file_size" }, 400);
  const name = String(form.get("as") || "") === "thumb" ? "thumb.jpg" : "img-" + crypto.randomUUID().slice(0, 8) + "." + IMG_TYPES[f.type];
  await env.REELS_BUCKET.put(keyOf(j.id, name), await f.arrayBuffer(), { httpMetadata: { contentType: f.type } });
  return json({ key: keyOf(j.id, name), url: await mediaUrl(env, new URL(request.url).origin, j.id, name) });
}

async function routeDelete(request, env, url) {
  const s = await session(request, env); if (s.err) return s.err;
  const j = await getJob(env, s, url.searchParams.get("id")); if (!j) return json({ error: "not_found" }, 404);
  if (j.kind === "clips") { const dr = await db(env, "reel_jobs?source_id=eq." + j.id + "&status=neq.done&select=id,clips") || []; if (dr.some(x => x.clips && x.clips.draft)) return json({ error: "has_drafts", detail: "Aus diesem Video gibt es noch Entwürfe, die das Video brauchen. Erstelle oder lösche sie zuerst." }, 409); }
  // 2.19.1: erst Verweise lösen (geschnittene Clips, geplante Posts), dann löschen; klappt das nicht, wird das Reel ausgeblendet
  try { await db(env, "reel_jobs?source_id=eq." + j.id, { method: "PATCH", body: { source_id: null }, prefer: "return=minimal" }); } catch (e) { console.log("Clip-Verweise", e.message); }
  let hard = true;
  try { await db(env, "reel_jobs?id=eq." + j.id, { method: "DELETE", prefer: "return=minimal" }); }
  catch (e) { hard = false; console.log("Löschen über Datenbank nicht möglich, wird ausgeblendet:", e.message);
    try { await db(env, "reel_jobs?id=eq." + j.id, { method: "PATCH", body: { status: "deleted" }, prefer: "return=minimal" }); }
    catch (e2) { console.log("Ausblenden fehlgeschlagen:", e2.message); return json({ error: "delete_failed", detail: String(e.message).slice(0, 200) }, 500); } }
  try { const list = await env.REELS_BUCKET.list({ prefix: "jobs/" + j.id + "/" }); if (list.objects.length) await env.REELS_BUCKET.delete(list.objects.map(o => o.key)); } catch (e) { console.log("Dateien löschen", e.message); }
  return json({ ok: true, hard });
}

// Medien ausliefern, mit Range-Unterstützung für Video
async function routeMedia(request, env, url) {
  const parts = url.pathname.split("/"); const id = parts[4], name = decodeURIComponent(parts[5] || "");
  const exp = Number(url.searchParams.get("exp")), sig = url.searchParams.get("sig") || "";
  if (!validId(id) || !/^[a-z0-9.\-]+$/i.test(name) || !(exp > Date.now() / 1000) || sig !== await hmac(env, id + "|" + name + "|" + exp)) return new Response("", { status: 403 });
  return await serveObject(env, keyOf(id, name), request);
}
async function serveObject(env, key, request) {
  const range = request.headers.get("range");
  let obj;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    const head = await env.REELS_BUCKET.head(key); if (!head) return new Response("", { status: 404 });
    const size = head.size, start = m && m[1] ? Number(m[1]) : 0, end = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    obj = await env.REELS_BUCKET.get(key, { range: { offset: start, length: end - start + 1 } });
    if (!obj) return new Response("", { status: 404 });
    return new Response(obj.body, { status: 206, headers: { "content-type": head.httpMetadata && head.httpMetadata.contentType || "application/octet-stream", "content-range": "bytes " + start + "-" + end + "/" + size, "content-length": String(end - start + 1), "accept-ranges": "bytes", "cache-control": "private, max-age=3600" } });
  }
  obj = await env.REELS_BUCKET.get(key); if (!obj) return new Response("", { status: 404 });
  return new Response(obj.body, { headers: { "content-type": obj.httpMetadata && obj.httpMetadata.contentType || "application/octet-stream", "content-length": String(obj.size), "accept-ranges": "bytes", "cache-control": "private, max-age=3600" } });
}

// ---------------- Schnittstelle für die Werkstatt im Container ----------------

async function routeInternal(request, env, url) {
  const parts = url.pathname.split("/"); // ["", "internal", "reels", kind, id, name]
  const kind = parts[3], id = parts[4];
  if (!validId(id) || request.headers.get("x-internal") !== await hmac(env, "internal|" + id)) return new Response("", { status: 403 });
  if (kind === "input" && request.method === "GET" && parts[5] === "music") return await serveObject(env, keyOf(id, "music"), request);
  if (kind === "input" && request.method === "GET" && /^[2-8]$/.test(parts[5] || "")) return await serveObject(env, keyOf(id, "input" + parts[5]), request);
  if (kind === "output" && request.method === "PUT" && parts[5] === "joined.mp4") { // zusammengefügte Clips ersetzen das Original
    if (!(await env.REELS_BUCKET.head(keyOf(id, "input2")))) return new Response("", { status: 403 });
    await env.REELS_BUCKET.put(keyOf(id, "input"), request.body, { httpMetadata: { contentType: "video/mp4" } });
    for (let k = 2; k <= 8; k++) await env.REELS_BUCKET.delete(keyOf(id, "input" + k));
    return new Response("ok");
  }
  if (kind === "input" && request.method === "GET") {
    if (!(await env.REELS_BUCKET.head(keyOf(id, "input")))) { const r = await db(env, "reel_jobs?id=eq." + id + "&select=source_id"); const src = r && r[0] && r[0].source_id; if (src && validId(src)) return await serveObject(env, keyOf(src, "input"), request); }
    return await serveObject(env, keyOf(id, "input"), request);
  }
  if (kind === "output" && request.method === "PUT" && parts[5] === "source.mp4") { // Video per Link: heruntergeladenes Original wird zum Original des Auftrags
    const r = await db(env, "reel_jobs?id=eq." + id + "&select=kind,status"); const jj = r && r[0];
    if (!jj || jj.kind !== "clips" || jj.status !== "analyzing" || (await env.REELS_BUCKET.head(keyOf(id, "input")))) return new Response("", { status: 403 });
    await env.REELS_BUCKET.put(keyOf(id, "input"), request.body, { httpMetadata: { contentType: "video/mp4" } });
    const h = await env.REELS_BUCKET.head(keyOf(id, "input")); if (h) await patchJob(env, id, { input_bytes: h.size });
    return new Response("ok");
  }
  if (kind === "output" && request.method === "PUT" && parts[5] === "input.mp4") { const r = await db(env, "reel_jobs?id=eq." + id + "&select=source_id"); if (!(r && r[0] && r[0].source_id)) return new Response("", { status: 403 }); await env.REELS_BUCKET.put(keyOf(id, "input"), request.body, { httpMetadata: { contentType: "video/mp4" } }); return new Response("ok"); }
  if (kind === "asset" && request.method === "GET") {
    const key = url.searchParams.get("key") || "";
    if (!key.startsWith("jobs/" + id + "/img-") && !key.startsWith("jobs/" + id + "/pip-")) return new Response("", { status: 403 });
    return await serveObject(env, key, request);
  }
  if (kind === "output" && request.method === "PUT") {
    const name = parts[5];
    if (!OUT_NAMES.includes(name)) return new Response("", { status: 403 });
    await env.REELS_BUCKET.put(keyOf(id, name), request.body, { httpMetadata: { contentType: name.endsWith(".mp4") ? "video/mp4" : "image/jpeg" } });
    return new Response("ok");
  }
  if (kind === "callback" && request.method === "POST") {
    const b = await request.json();
    const rows = await db(env, "reel_jobs?id=eq." + id + "&select=*"); const j = rows && rows[0]; if (!j) return new Response("", { status: 404 });
    if (b.phase === "clips") {
      const SRC_ERR = { source_blocked: "Die Plattform hat das Herunterladen blockiert. Lade das Video bitte selbst herunter und dann hier hoch.", source_password: "Das Video ist mit einem Passwort geschützt. Gib den Kenncode im Feld „Passwort“ mit an.", source_unsupported: "Diesen Link kann ich nicht öffnen. Funktionieren: YouTube, Vimeo, Zoom-Aufzeichnungen, Google Drive, Dropbox und direkte Video-Links.", source_not_public: "Der Link ist nicht öffentlich. Stell die Freigabe auf „Jeder mit dem Link“ und versuch es noch einmal.", source_too_big: "Das Video ist größer als 6 GB.", source_failed: "Das Video konnte über den Link nicht geladen werden. Lade es bitte direkt hoch." };
      const se = String(b.error || "").replace(/^source_http_\d+$/, "source_failed");
      if (b.status === "error" && SRC_ERR[se]) { await patchJob(env, id, { status: "error", error: SRC_ERR[se] }); return new Response("ok"); }
      if (b.status === "error") { await patchJob(env, id, { status: "error", error: b.error === "too_long" ? "Das Video ist länger, als dein Tarif erlaubt (Start 30 Minuten, Standard 1 Stunde 15, Pro 2,5 Stunden)." : String(b.error || "").slice(0, 300) }); return new Response("ok"); }
      const mins = Math.max(1, Math.ceil((Number(b.processed) || Number(b.duration) || 0) / 60));
      let items = (Array.isArray(b.clips) ? b.clips : []).slice(0, 15);
      const wl = Array.isArray(b.words) ? b.words : [];
      // Kurzes Video oder keine eigenständigen Stellen: das ganze Gesprochene als ein Clip vorschlagen
      if (!items.length && wl.length >= 8) { const st = Math.max(0, Number(wl[0][1]) - 0.2), en = Number(wl[wl.length - 1][2]) + 0.3;
        if (en - st >= 5) items = [{ key: "ganz" + Math.random().toString(36).slice(2, 6), start: st, end: Math.min(en, st + 180), titel: "Ganzes Video", hook: "", warum: "Dein Video ist kurz, deshalb schlage ich es als ein Reel vor. Du kannst Anfang und Ende anpassen oder durch Ziehen über die Wörter eigene Clips markieren.", typ: "wissen", score: 60 }]; }
      if (!items.length && wl.length < 8) { await patchJob(env, id, { status: "error", duration: Number(b.duration) || 0, error: "In diesem Video habe ich keine Sprache erkannt. Für Videos ohne Sprechen nimm „Text-Reel mit B-Roll“ (eigene Clips hochladen), für ein kurzes Video, das schon ein fertiges Reel ist, „Reel bearbeiten“." }); return new Response("ok"); }
      await patchJob(env, id, { status: items.length ? "clips_ready" : "error", duration: Number(b.duration) || 0, clips: { sentences: (b.sentences || []).slice(0, 4000), words: (Array.isArray(b.words) ? b.words : []).slice(0, 40000), items: items.map(clipItem).filter(Boolean) }, error: items.length ? null : "In diesem Video habe ich keine Stellen gefunden, die als eigenes Reel funktionieren. Am besten eignen sich Videos, in denen du frei sprichst." });
      const cost = await db(env, "action_costs?action=eq.clips_min&select=credits"); const per = cost && cost[0] ? Number(cost[0].credits) : 2;
      try { await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: j.user_id, p_amount: mins * per, p_action: "clips_min", p_note: mins + " Minuten" } }); } catch (e) {}
      const rate = await usdEur(env); const u = b.usage || {};
      await db(env, "usage", { method: "POST", prefer: "return=minimal", body: { user_id: j.user_id, action: "clips_min", model_id: "whisper-1", input_tokens: Number(u.input_tokens) || 0, cached_tokens: 0, output_tokens: Number(u.output_tokens) || 0, cost_eur: Math.round((mins * 0.006 + (Number(u.input_tokens) || 0) * 0.000002 + (Number(u.output_tokens) || 0) * 0.00001) * rate * 1e6) / 1e6, credits: mins * per } }).catch(() => {});
      return new Response("ok");
    }
    if (b.phase === "transcribe") {
      if (b.status === "error") { await patchJob(env, id, { status: "error", error: b.error === "too_long" ? "Die Aufnahme ist länger, als dein Tarif erlaubt (Start 30 Minuten, Standard 1 Stunde 15, Pro 2,5 Stunden)." : String(b.error || "").slice(0, 300) }); return new Response("ok"); }
      const mins = Math.max(1, Math.ceil((Number(b.duration) || 0) / 60));
      await patchJob(env, id, { status: "ready", duration: Number(b.duration) || 0, transcript: String(b.text || "").slice(0, 400000) });
      const cost = await db(env, "action_costs?action=eq.transcribe_min&select=credits");
      const per = cost && cost[0] ? Number(cost[0].credits) : 1;
      try { await db(env, "rpc/spend_credits", { method: "POST", body: { p_user: j.user_id, p_amount: mins * per, p_action: "transcribe_min", p_note: mins + " Minuten" } }); } catch (e) {}
      const rate = await usdEur(env);
      await db(env, "usage", { method: "POST", prefer: "return=minimal", body: { user_id: j.user_id, action: "transcribe_min", model_id: "whisper-1", input_tokens: 0, cached_tokens: 0, output_tokens: 0, cost_eur: Math.round((mins * 0.006 + (Number(b.seconds) || 0) * 0.00006) * rate * 1e6) / 1e6, credits: mins * per } });
      return new Response("ok");
    }
    if (b.status === "error") {
      if (b.phase === "render" && Number(j.cutout_credits) > 0) await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: j.user_id, p_amount: Number(j.cutout_credits), p_action: "reel_cutout" } });
      await patchJob(env, id, { status: b.phase === "analyze" ? "error" : (j.words && j.words.length || (j.style && j.style.mood) ? "ready" : "error"), error: (String(b.error || "").trim() || "Die Werkstatt hat ohne Meldung abgebrochen (" + (b.phase || "render") + ")").slice(0, 300) });
      if (b.phase === "analyze" && !(j.clips && j.clips.source_id && !j.clips.charged)) {
        const act = j.style && j.style.tafel ? "tafel_reel" : j.style && j.style.mood ? "mood_reel" : "reel_edit"; // Text-Reels kosten 5, normale Reels 30
        const cost = await db(env, "action_costs?action=eq." + act + "&select=credits");
        await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: j.user_id, p_amount: cost && cost[0] ? Number(cost[0].credits) : (act === "tafel_reel" ? 8 : act === "mood_reel" ? 20 : 30), p_action: act } });
      }
      return new Response("ok");
    }
    if (b.phase === "analyze") {
      await patchJob(env, id, { status: "ready", duration: Number(b.duration) || 0, has_audio: !!b.has_audio, words: sanitizeWords(b.words), hook_titel: String(b.hook_titel || "").slice(0, 120), bild_ideen: Array.isArray(b.bild_ideen) ? b.bild_ideen.slice(0, 5) : [],
        style: sanitizeStyle(Object.assign({}, j && j.style || {}, { effects: await preselectGifs(env, b.effekte || []) }, b.frame ? { frame: b.frame } : {},
          b.frame && (b.frame.layout === "gesicht" || b.frame.layout === "folie") ? { position: "frei", cap_y: b.frame.layout === "gesicht" ? 59.6 : 44.6, hook_pos: "oben" } : {})) });
      // Kosten protokollieren: Transkription + Schnittplan + Rechenzeit
      const rate = await usdEur(env);
      const mins = b.draft ? 0 : (Number(b.duration) || 0) / 60, u = b.usage || {};
      const usd = mins * 0.006 + ((u.input_tokens || 0) * 0.5 + (u.output_tokens || 0) * 2) / 1e6 + (Number(b.seconds) || 0) * 0.00006;
      await db(env, "usage", { method: "POST", prefer: "return=minimal", body: { user_id: j.user_id, action: "reel_edit", model_id: "whisper-1+plan", input_tokens: u.input_tokens || 0, cached_tokens: 0, output_tokens: u.output_tokens || 0, cost_eur: Math.round(usd * rate * 1e6) / 1e6, credits: 0 } });
    } else {
      let outBytes = 0; try { const hd = await env.REELS_BUCKET.head(keyOf(id, "final.mp4")); outBytes = hd ? hd.size : 0; } catch (e) {}
      const report = (Array.isArray(b.report) ? b.report : []).slice(0, 10).map(x => String(x).slice(0, 200));
      await patchJob(env, id, Object.assign({ status: "done", length: Number(b.length) || 0, error: null, output_bytes: outBytes, cutout_credits: 0, report },
        Array.isArray(b.words_new) && j.clips && j.clips.draft ? { words: sanitizeWords(b.words_new), clips: Object.assign({}, j.clips, { draft: false }) } : {}));
      const failed = Number(b.cutout_failed) || 0, charged = Number(j.cutout_credits) || 0;
      if (failed && charged) {
        const nAll = ((j.style && j.style.effects) || []).filter(e => CUTOUT_TYPES.includes(e.type) && !e.off).length || failed;
        await db(env, "rpc/refund_credits", { method: "POST", body: { p_user: j.user_id, p_amount: Math.min(charged, Math.round(charged / nAll * failed)), p_action: "reel_cutout" } });
      }
      if (charged) { // Kosten der Freistellung für den Admin protokollieren (Schätzwert pro erfolgreichem Effekt)
        const nOk = Math.max(0, (((j.style && j.style.effects) || []).filter(e => CUTOUT_TYPES.includes(e.type) && !e.off).length) - failed);
        if (nOk) { const rate2 = await usdEur(env); await db(env, "usage", { method: "POST", prefer: "return=minimal", body: { user_id: j.user_id, action: "reel_cutout", model_id: "replicate-rvm", input_tokens: 0, cached_tokens: 0, output_tokens: 0, cost_eur: Math.round(nOk * 0.06 * rate2 * 10000) / 10000 } }); }
      }
      const rate = await usdEur(env);
      await db(env, "usage", { method: "POST", prefer: "return=minimal", body: { user_id: j.user_id, action: "reel_render", model_id: "container", input_tokens: 0, cached_tokens: 0, output_tokens: 0, cost_eur: Math.round((Number(b.seconds) || 0) * 0.00006 * rate * 1e6) / 1e6, credits: 0 } });
    }
    return new Response("ok");
  }
  return new Response("", { status: 404 });
}

function b64ToBytes(b64) { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }

// ---------------- Hilfsfunktionen ----------------

async function getUser(request, env) {
  const h = request.headers.get("Authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!token) return null;
  const res = await fetch(env.SUPABASE_URL + "/auth/v1/user", { headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token } });
  if (!res.ok) return null;
  const u = await res.json();
  return u && u.id ? u : null;
}

async function loadAccount(env, user) {
  let rows = await db(env, "profiles?id=eq." + user.id + "&select=*,plans(*)");
  if (!rows || !rows.length) {
    await db(env, "profiles", { method: "POST", prefer: "return=minimal", body: { id: user.id, email: user.email } });
    rows = await db(env, "profiles?id=eq." + user.id + "&select=*,plans(*)");
  }
  return rows[0];
}

async function usdEur(env) {
  const rows = await db(env, "settings?key=eq.usd_eur&select=value");
  const v = rows && rows[0] ? Number(rows[0].value) : 0.92;
  return v > 0 ? v : 0.92;
}

function serviceHeaders(env) {
  const key = env.SUPABASE_SERVICE_KEY;
  const h = { apikey: key };
  if (!key.startsWith("sb_")) h.Authorization = "Bearer " + key;
  return h;
}

async function db(env, path, opts = {}) {
  const headers = Object.assign(serviceHeaders(env), { "Content-Type": "application/json" });
  if (opts.prefer) headers.Prefer = opts.prefer;
  const res = await fetch(env.SUPABASE_URL + "/rest/v1/" + path, {
    method: opts.method || "GET", headers, body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) throw new Error("Supabase " + res.status + ": " + (await res.text()).slice(0, 300));
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

async function storage(env, path, opts = {}) {
  const headers = Object.assign(serviceHeaders(env), { "Content-Type": "application/json" });
  const res = await fetch(env.SUPABASE_URL + "/storage/v1/" + path, {
    method: opts.method || "GET", headers, body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) { console.log("Storage Fehler", res.status, (await res.text()).slice(0, 300)); return null; }
  const txt = await res.text();
  try { return txt ? JSON.parse(txt) : null; } catch { return null; }
}

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

function extractText(data) {
  if (typeof data.output_text === "string" && data.output_text.trim()) return data.output_text.trim();
  if (!Array.isArray(data.output)) return "";
  return data.output.filter(i => i.type === "message" && Array.isArray(i.content)).flatMap(i => i.content)
    .filter(c => c.type === "output_text" && typeof c.text === "string").map(c => c.text).join("\n").trim();
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}
