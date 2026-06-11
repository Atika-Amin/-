// server/routes/bot.routes.js
import { Router } from "express";

// ⬇️ Base points to ROOT, not /api
const PY_BOT_BASE = process.env.PY_BOT_BASE || "http://127.0.0.1:8001";
const router = Router();

let _fetch = globalThis.fetch;
if (typeof _fetch !== "function") {
  const { default: nodeFetch } = await import("node-fetch");
  _fetch = nodeFetch;
}

function fetchWithTimeout(url, opts = {}, ms = 10000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  return _fetch(url, { ...opts, signal: ac.signal }).finally(() =>
    clearTimeout(t),
  );
}

router.get("/bot", async (_req, res) => {
  try {
    // FastAPI has GET "/" greeting
    const r = await fetchWithTimeout(`${PY_BOT_BASE}/`, { method: "GET" });
    const data = await r.json();
    res.json(data);
  } catch (e) {
    console.error("[/api/bot] upstream error:", e);
    res
      .status(502)
      .json({ error: "Python bot unreachable", detail: String(e) });
  }
});

router.post("/chat", async (req, res) => {
  try {
    // FastAPI has POST "/chat"
    const r = await fetchWithTimeout(`${PY_BOT_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: req.body?.message || "" }),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => "");
      console.error("[/api/chat] upstream non-200:", r.status, txt);
      return res.status(r.status).send(txt || "Upstream error");
    }
    const data = await r.json();
    res.json(data);
  } catch (e) {
    console.error("[/api/chat] upstream error:", e);
    res
      .status(502)
      .json({ error: "Python bot unreachable", detail: String(e) });
  }
});

router.post("/reset", async (_req, res) => {
  try {
    // FastAPI has POST "/reset"
    const r = await fetchWithTimeout(`${PY_BOT_BASE}/reset`, {
      method: "POST",
    });
    const data = await r.json();
    res.json(data);
  } catch (e) {
    console.error("[/api/reset] upstream error:", e);
    res
      .status(502)
      .json({ error: "Python bot unreachable", detail: String(e) });
  }
});

export default router;
