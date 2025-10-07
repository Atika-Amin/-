import { Server } from "socket.io";

export function initSocket(server) {
  const io = new Server(server, {
    path: "/ws",
    transports: ["websocket", "polling"],
    cors: {
      origin: [
        "http://localhost:4000",
        "http://127.0.0.1:4000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
      ],
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    console.log("[SOCKET] client connected:", socket.id);
    socket.on("auth", ({ type, id } = {}) => {
      if (!type || id == null) return;
      const key = `${String(type)}:${String(id)}`;
      socket.join(key);
      socket.data.userKey = key;
      socket.emit("authed", { key });
    });
    socket.on("disconnect", (reason) => {
      console.log("[SOCKET] disconnected:", socket.id, "reason:", reason);
    });
  });

  global._io = io;
}
