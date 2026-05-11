// server/app.js
import express from "express";
import cors from "cors";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "url";
import { createProxyMiddleware } from "http-proxy-middleware";

import authRoutes from "./routes/auth.routes.js";
import patientRoutes from "./routes/patient.routes.js";
import hospitalRoutes from "./routes/hospital.routes.js";
import doctorRoutes from "./routes/doctor.routes.js";
import linkingRoutes from "./routes/linking.routes.js";
import chatbotRoutes from "./routes/bot.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import pharmacyRoutes from "./routes/pharmacy.routes.js";
import medicineRoutes from "./routes/medicine.routes.js";

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

app.use("/uploads", express.static("server/uploads"));

app.use("/api", pharmacyRoutes);
app.use("/api", medicineRoutes);


app.use("/api/ai", aiRoutes);

// __dirname for ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Static uploads
const UPLOADS_ROOT = path.join(__dirname, "uploads");
fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
app.use("/uploads", express.static(UPLOADS_ROOT));

// Health
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// -------- Proxy to FastAPI chatbot (http://127.0.0.1:5001) --------
const FA = "http://127.0.0.1:8000";

// tiny helper for consistent logs
function logProxy(label, reqOrPath, extra) {
  if (typeof reqOrPath === "string") {
    console.log(`[PROXY:${label}] -> ${reqOrPath}`, extra ? extra : "");
  } else {
    console.log(`[PROXY:${label}] ${reqOrPath.method} ${reqOrPath.originalUrl}`);
  }
}

const commonProxyOpts = {
  target: FA,
  changeOrigin: true,
  xfwd: true,
  ws: true,
  logLevel: "debug",
  proxyTimeout: 300000,
  timeout: 300000,
  onProxyReq(proxyReq, req) {
    logProxy("req", req);
    logProxy("fwd-path", proxyReq.path);
    if (req.headers["content-type"]) {
      console.log("  content-type:", req.headers["content-type"]);
    }

    // ---------- ADDED: forward JSON / urlencoded body to FastAPI ----------
    try {
      const method = (req.method || "GET").toUpperCase();
      const ct = (req.headers["content-type"] || "").toLowerCase();
      const hasBody = ["POST", "PUT", "PATCH", "DELETE"].includes(method);

      if (hasBody && req.body && typeof req.body === "object") {
        let bodyData = null;

        if (ct.includes("application/json")) {
          bodyData = JSON.stringify(req.body);
          proxyReq.setHeader("Content-Type", "application/json");
        } else if (ct.includes("application/x-www-form-urlencoded")) {
          bodyData = new URLSearchParams(req.body).toString();
          proxyReq.setHeader("Content-Type", "application/x-www-form-urlencoded");
        }

        if (bodyData != null) {
          proxyReq.setHeader("Content-Length", Buffer.byteLength(bodyData));
          proxyReq.write(bodyData);
        }
      }
    } catch (e) {
      console.warn("[PROXY:onProxyReq] body forward skipped:", e.message);
    }
    // ---------------------------------------------------------------------
  },
  onProxyRes(proxyRes, req) {
    console.log(
      `[PROXY:res] ${req.method} ${req.originalUrl} -> ${proxyRes.statusCode}  (upstream ct: ${proxyRes.headers["content-type"]})`
    );
  },
  onError(err, req) {
    console.error("[PROXY:error]", err.message, "| for", req.method, req.originalUrl);
  },
};

// 🚧 Guard against accidental /upload posts from the UI
app.post("/upload", (req, res) => {
  console.warn("[EXPRESS] Unexpected POST /upload from", req.headers.referer || "(no referer)");
  return res.status(410).json({
    ok: false,
    error: "Wrong endpoint. Use POST /api/prescription/upload",
  });
});

// Also protect accidental root form submissions
app.post("/", (req, res) => {
  console.warn("[EXPRESS] Unexpected POST / from", req.headers.referer || "(no referer)");
  return res.status(410).json({ ok: false, error: "No POST / here. Use proper API route." });
});

// EXACT upload endpoint: do not rewrite the path at all
app.post(
  "/api/prescription/upload",
  createProxyMiddleware({
    target: FA,
    changeOrigin: true,
    xfwd: true,
    logLevel: "debug",
    proxyTimeout: 120000,
    timeout: 120000,
    pathRewrite: (path) => path, // keep /api/prescription/upload exactly
    onProxyReq(proxyReq, req) {
      console.log("[PROXY:upload>req]", req.method, req.originalUrl, "->", proxyReq.path);
      // multipart must pass through untouched; do not use body parsers here
      console.log("  content-type:", req.headers["content-type"]);
    },
    onProxyRes(proxyRes, req) {
      console.log("[PROXY:upload<res]", req.method, req.originalUrl, "->", proxyRes.statusCode);
    },
    onError(err, req) {
      console.error("[PROXY:upload:error]", err.message, "|", req.method, req.originalUrl);
    },
  })
);



// Bot core (these DO need rewrites)
app.use(
  "/api/bot",
  createProxyMiddleware({
    ...commonProxyOpts,
    pathRewrite: () => "/bot",
  })
);

app.post("/api/chat", async (req, res) => {
  try {
    console.log("[EXPRESS] POST /api/chat");

    const response = await fetch("http://127.0.0.1:8000/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(req.body),
    });

    const data = await response.text();

    console.log("[EXPRESS] FastAPI status:", response.status);

    res
      .status(response.status)
      .set(
        "Content-Type",
        response.headers.get("content-type") || "application/json"
      )
      .send(data);

  } catch (error) {
    console.error("[EXPRESS CHAT ERROR]", error);

    res.status(500).json({
      ok: false,
      error: "FastAPI chat server error",
    });
  }
});

app.use(
  "/api/reset",
  createProxyMiddleware({
    ...commonProxyOpts,
    pathRewrite: () => "/reset",
  })
);

// ✅ Medicine/OCR: DO NOT rewrite the path at all.
// ✅ Medicine/OCR: keep FULL path for FastAPI
app.use(
  "/api/prescription",
  createProxyMiddleware({
    ...commonProxyOpts,
    pathRewrite: (path) => `/api/prescription${path}`, // "/upload" -> "/api/prescription/upload"
  })
);


app.use(
  "/api/med",
  createProxyMiddleware({
    ...commonProxyOpts,
    pathRewrite: (path) => `/api/med${path}`, // "/search" -> "/api/med/search"
  })
);

// Optional: /ai/* -> FastAPI root (so /ai/chat -> /chat)
app.use(
  "/ai",
  createProxyMiddleware({
    ...commonProxyOpts,
    pathRewrite: (path) => path.replace(/^\/ai/, ""),
  })
);

// Simple request logger for any leftover /api routes
app.use("/api", (req, _res, next) => {
  console.log(`[EXPRESS] ${req.method} ${req.originalUrl}`);
  next();
});


// -------- App routes (Node services) --------
app.use("/api", authRoutes);
app.use("/api", patientRoutes);
app.use("/api", hospitalRoutes);
app.use("/api", doctorRoutes);
app.use("/api", linkingRoutes);
app.use("/api", chatbotRoutes);

// JSON 404 for unknown /api routes
app.use("/api", (req, res) => {
  res.status(404).json({ ok: false, error: `Not found: ${req.method} ${req.originalUrl}` });
});

// Multer + generic error handler
app.use((err, _req, res, next) => {
  if (err?.name === "MulterError") {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "Max 3MB allowed" });
    }
    return res.status(400).json({ error: err.message });
  }
  if (err?.message && /Only .* allowed/i.test(err.message)) {
    return res.status(400).json({ error: err.message });
  }
  next(err);
});

export default app;
