const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const mongoose = require("mongoose");
const { createClient } = require("redis");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

// ─── MongoDB Connection ───────────────────────────────────────────────────────
// Values come from ConfigMap + Secret (injected as env vars in K8s)
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/chatapp";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("❌ MongoDB error:", err));

// ─── Redis Connection ─────────────────────────────────────────────────────────
const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

const redisClient = createClient({ url: REDIS_URL });
const redisSubscriber = createClient({ url: REDIS_URL });

(async () => {
  await redisClient.connect();
  await redisSubscriber.connect();
  console.log("✅ Redis connected");

  // Subscribe to chat channel — enables multi-pod message sync
  await redisSubscriber.subscribe("chat", (message) => {
    const parsed = JSON.parse(message);
    io.emit("receive_message", parsed); // Broadcast to all connected clients
  });
})();

// ─── Mongoose Schema ──────────────────────────────────────────────────────────
const messageSchema = new mongoose.Schema({
  room: { type: String, required: true },
  sender: { type: String, required: true },
  message: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
});

const Message = mongoose.model("Message", messageSchema);

// ─── REST API ─────────────────────────────────────────────────────────────────
// Health check — used by K8s liveness/readiness probes
app.get("/health", (req, res) => res.json({ status: "ok" }));

// Get last 50 messages for a room
app.get("/messages/:room", async (req, res) => {
  try {
    const messages = await Message.find({ room: req.params.room })
      .sort({ timestamp: -1 })
      .limit(50);
    res.json(messages.reverse());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Socket.io ────────────────────────────────────────────────────────────────
io.on("connection", (socket) => {
  console.log(`🔌 User connected: ${socket.id}`);

  // User joins a room
  socket.on("join_room", (room) => {
    socket.join(room);
    console.log(`👤 ${socket.id} joined room: ${room}`);
  });

  // User sends a message
  socket.on("send_message", async ({ room, sender, message }) => {
    const msgData = { room, sender, message, timestamp: new Date() };

    // 1. Save to MongoDB (persistent storage)
    await Message.create(msgData);

    // 2. Publish to Redis (so all backend pods get the message)
    await redisClient.publish("chat", JSON.stringify(msgData));
  });

  socket.on("disconnect", () => {
    console.log(`❌ User disconnected: ${socket.id}`);
  });
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
// Handles SIGTERM from Kubernetes (terminationGracePeriodSeconds)
process.on("SIGTERM", async () => {
  console.log("⚠️  SIGTERM received — shutting down gracefully");
  await mongoose.connection.close();
  await redisClient.quit();
  server.close(() => {
    console.log("✅ Server closed cleanly");
    process.exit(0);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
