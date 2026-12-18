// Household Deals — shared house sync worker
// One KV key holds the whole household state (essentials, house list,
// price book, buy-at prices). The page merges states before saving.
// Binding needed: HOUSEHOLD_KV (KV namespace)
//
// State lives behind a keyed path: /s/<HOUSE_KEY>/state
// The legacy open /state route was closed 2026-12-17 once the updated
// page went live.

const KEY = "household-v1";
const HL_KEY = "highlights-v1";
const HOUSE_KEY = "c096b88245b05fb423dbaa79";
const CORS = {
  "Access-Control-Allow-Origin": "https://s6ggrpgrzf-droid.github.io",
  "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

async function handleState(request, env) {
  if (!env.HOUSEHOLD_KV) {
    return new Response(JSON.stringify({ error: "KV not bound" }), { status: 500, headers: { ...CORS, "Content-Type": "application/json" } });
  }
  if (request.method === "GET") {
    const raw = await env.HOUSEHOLD_KV.get(KEY);
    return new Response(raw || "{}", { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  if (request.method === "PUT" || request.method === "POST") {
    const body = await request.text();
    if (body.length > 200000) {
      return new Response(JSON.stringify({ error: "too large" }), { status: 413, headers: { ...CORS, "Content-Type": "application/json" } });
    }
    try { JSON.parse(body); } catch (e) {
      return new Response(JSON.stringify({ error: "bad json" }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
    }
    await env.HOUSEHOLD_KV.put(KEY, body);
    return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
  }
  return new Response("method not allowed", { status: 405, headers: CORS });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS });
    }
    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response("household-deals ok", { headers: { ...CORS, "Content-Type": "text/plain" } });
    }
    if (url.pathname === "/s/" + HOUSE_KEY + "/state") {
      return handleState(request, env);
    }
    const imgMatch = url.pathname.match(new RegExp("^/s/" + HOUSE_KEY + "/img/([a-z0-9-]+\.(?:webp|jpg|jpeg|png))$"));
    if (imgMatch) {
      if (!env.HOUSEHOLD_KV) {
        return new Response(JSON.stringify({ error: "KV not bound" }), { status: 500, headers: { ...CORS, "Content-Type": "application/json" } });
      }
      const imgKey = "img:" + imgMatch[1];
      if (request.method === "GET") {
        const buf = await env.HOUSEHOLD_KV.get(imgKey, "arrayBuffer");
        if (!buf) return new Response("not found", { status: 404, headers: CORS });
        const type = imgMatch[1].endsWith(".webp") ? "image/webp" : imgMatch[1].endsWith(".png") ? "image/png" : "image/jpeg";
        return new Response(buf, { headers: { ...CORS, "Content-Type": type, "Cache-Control": "public, max-age=604800" } });
      }
      if (request.method === "PUT" || request.method === "POST") {
        const buf = await request.arrayBuffer();
        if (!buf.byteLength || buf.byteLength > 5000000) {
          return new Response(JSON.stringify({ error: "bad size" }), { status: 413, headers: { ...CORS, "Content-Type": "application/json" } });
        }
        await env.HOUSEHOLD_KV.put(imgKey, buf);
        return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
      }
      return new Response("method not allowed", { status: 405, headers: CORS });
    }
    if (url.pathname === "/s/" + HOUSE_KEY + "/highlights") {
      if (!env.HOUSEHOLD_KV) {
        return new Response(JSON.stringify({ error: "KV not bound" }), { status: 500, headers: { ...CORS, "Content-Type": "application/json" } });
      }
      if (request.method === "GET") {
        const raw = await env.HOUSEHOLD_KV.get(HL_KEY);
        return new Response(raw || "{}", { headers: { ...CORS, "Content-Type": "application/json" } });
      }
      if (request.method === "PUT" || request.method === "POST") {
        const body = await request.text();
        if (body.length > 50000) {
          return new Response(JSON.stringify({ error: "too large" }), { status: 413, headers: { ...CORS, "Content-Type": "application/json" } });
        }
        try { JSON.parse(body); } catch (e) {
          return new Response(JSON.stringify({ error: "bad json" }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
        }
        await env.HOUSEHOLD_KV.put(HL_KEY, body);
        return new Response(JSON.stringify({ ok: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
      }
      return new Response("method not allowed", { status: 405, headers: CORS });
    }
    return new Response("not found", { status: 404, headers: CORS });
  },
};
