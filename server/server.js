// server/server.js
import dotenv from "dotenv";
dotenv.config();

import express from "express";
import path from "node:path";
import fsp from "node:fs/promises";
import { fileURLToPath } from "url";
import http from "node:http";
import app from "./app.js";
import { initSocket } from "./socket.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function start() {
  const port = Number(process.env.PORT) || 4000;
  const isProd = process.env.NODE_ENV === "production";
  const projectRoot = path.resolve(__dirname, "..");

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      root: projectRoot,
      server: { middlewareMode: true },
      appType: "custom",
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.originalUrl.startsWith("/api")) return next();
      try {
        const indexPath = path.join(projectRoot, "index.html");
        let html = await fsp.readFile(indexPath, "utf-8");
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).setHeader("Content-Type", "text/html").end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e);
        next(e);
      }
    });
  } else {
    const dist = path.join(projectRoot, "dist");
    app.use(express.static(dist));
    app.get(/^\/(?!api).*/, (_req, res) => {
      res.sendFile(path.join(dist, "index.html"));
    });
  }

  const server = http.createServer(app);
  initSocket(server);

  server.listen(port, () => {
    console.log(`✅ App (API + UI + Socket.IO) on http://localhost:${port}`);
  });
}

start();