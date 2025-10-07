import { io } from "socket.io-client";

// ⚠️ Do NOT use VITE_API_BASE here if it ends with /api
// Always connect sockets to the origin (Node server), not the API prefix.
const SOCKET_BASE = window.location.origin; // e.g. http://localhost:4000

export const socket = io(SOCKET_BASE, {
  path: "/ws",                       // must match server's path
  withCredentials: true,
  transports: ["websocket", "polling"],
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 500,
});

// Debug hooks (leave during dev)
socket.on("connect", () => console.log("[SOCKET] connected", socket.id));
socket.on("disconnect", (reason) => console.log("[SOCKET] disconnect", reason));
socket.on("connect_error", (err) =>
  console.error("[SOCKET] connect_error", err.message, err)
);
socket.on("error", (err) => console.error("[SOCKET] error", err));
