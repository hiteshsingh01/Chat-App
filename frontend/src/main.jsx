import React, { useState, useEffect, useRef } from "react";
import { io } from "socket.io-client";

// Backend URL — comes from env variable (set via K8s ConfigMap)
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

const socket = io(BACKEND_URL);

export default function App() {
  const [username, setUsername] = useState("");
  const [room, setRoom] = useState("");
  const [joined, setJoined] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const bottomRef = useRef(null);

  // Load old messages when joining room
  useEffect(() => {
    if (!joined) return;

    fetch(`${BACKEND_URL}/messages/${room}`)
      .then((r) => r.json())
      .then((data) => setMessages(data));

    socket.emit("join_room", room);

    socket.on("receive_message", (data) => {
      setMessages((prev) => [...prev, data]);
    });

    return () => socket.off("receive_message");
  }, [joined]);

  // Auto scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const joinRoom = () => {
    if (username.trim() && room.trim()) setJoined(true);
  };

  const sendMessage = () => {
    if (!message.trim()) return;
    socket.emit("send_message", { room, sender: username, message });
    setMessage("");
  };

  const handleKey = (e) => {
    if (e.key === "Enter") sendMessage();
  };

  // ── Join Screen ──────────────────────────────────────────────────────────────
  if (!joined) {
    return (
      <div style={styles.center}>
        <div style={styles.card}>
          <h2 style={styles.title}>💬 K8s Chat App</h2>
          <p style={styles.subtitle}>Deployed on Kubernetes</p>
          <input
            style={styles.input}
            placeholder="Your name"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            style={styles.input}
            placeholder="Room name (e.g. general)"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && joinRoom()}
          />
          <button style={styles.btn} onClick={joinRoom}>
            Join Room →
          </button>
        </div>
      </div>
    );
  }

  // ── Chat Screen ──────────────────────────────────────────────────────────────
  return (
    <div style={styles.chatContainer}>
      <div style={styles.header}>
        <span>💬 Room: <b>{room}</b></span>
        <span style={styles.userBadge}>👤 {username}</span>
      </div>

      <div style={styles.messages}>
        {messages.map((msg, i) => (
          <div
            key={i}
            style={{
              ...styles.bubble,
              alignSelf: msg.sender === username ? "flex-end" : "flex-start",
              background: msg.sender === username ? "#4f46e5" : "#1e293b",
            }}
          >
            {msg.sender !== username && (
              <div style={styles.senderName}>{msg.sender}</div>
            )}
            <div>{msg.message}</div>
            <div style={styles.time}>
              {new Date(msg.timestamp).toLocaleTimeString()}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div style={styles.inputRow}>
        <input
          style={{ ...styles.input, flex: 1, marginBottom: 0 }}
          placeholder="Type a message..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={handleKey}
        />
        <button style={styles.sendBtn} onClick={sendMessage}>Send</button>
      </div>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const styles = {
  center: {
    display: "flex", justifyContent: "center", alignItems: "center",
    height: "100vh", background: "#0f172a",
  },
  card: {
    background: "#1e293b", padding: "2rem", borderRadius: "12px",
    display: "flex", flexDirection: "column", gap: "1rem", minWidth: "320px",
  },
  title: { color: "#fff", margin: 0, fontSize: "1.5rem" },
  subtitle: { color: "#94a3b8", margin: 0, fontSize: "0.85rem" },
  input: {
    padding: "0.75rem 1rem", borderRadius: "8px", border: "1px solid #334155",
    background: "#0f172a", color: "#fff", fontSize: "1rem", marginBottom: "0.5rem",
    outline: "none",
  },
  btn: {
    padding: "0.75rem", borderRadius: "8px", border: "none",
    background: "#4f46e5", color: "#fff", fontSize: "1rem", cursor: "pointer",
  },
  chatContainer: {
    display: "flex", flexDirection: "column", height: "100vh",
    background: "#0f172a", color: "#fff",
  },
  header: {
    padding: "1rem 1.5rem", background: "#1e293b",
    display: "flex", justifyContent: "space-between", alignItems: "center",
    borderBottom: "1px solid #334155",
  },
  userBadge: { background: "#4f46e5", padding: "0.25rem 0.75rem", borderRadius: "999px", fontSize: "0.85rem" },
  messages: {
    flex: 1, overflowY: "auto", padding: "1rem 1.5rem",
    display: "flex", flexDirection: "column", gap: "0.75rem",
  },
  bubble: {
    maxWidth: "65%", padding: "0.75rem 1rem", borderRadius: "12px",
    fontSize: "0.95rem", lineHeight: "1.4",
  },
  senderName: { fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" },
  time: { fontSize: "0.7rem", color: "#64748b", marginTop: "0.25rem", textAlign: "right" },
  inputRow: {
    display: "flex", gap: "0.75rem", padding: "1rem 1.5rem",
    borderTop: "1px solid #334155", background: "#1e293b",
  },
  sendBtn: {
    padding: "0.75rem 1.5rem", borderRadius: "8px", border: "none",
    background: "#4f46e5", color: "#fff", cursor: "pointer", fontWeight: "bold",
  },
};
