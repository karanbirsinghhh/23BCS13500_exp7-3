// =========================================================
// 💬 Real-Time Chat App (Express + Socket.io + React via CDN)
// Single-file: server + frontend served from same server
// =========================================================

const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// Serve static assets (if any) from 'public' (not required)
app.use(express.static(path.join(__dirname, "public")));

// In-memory map of connected users: socketId -> username
const users = {};

// Socket.io event handling
io.on("connection", (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  // When a user joins with a name
  socket.on("join", (username) => {
    users[socket.id] = username || "Anonymous";
    console.log(`🟢 ${users[socket.id]} joined (${socket.id})`);
    // Notify the connecting client (welcome) and other clients (announcement)
    socket.emit("system-message", `Welcome, ${users[socket.id]}!`);
    socket.broadcast.emit("system-message", `${users[socket.id]} joined the chat.`);
    // Send updated user list to all clients
    io.emit("users", Object.values(users));
  });

  // Receive chat messages from clients
  socket.on("chat-message", (msg) => {
    const username = users[socket.id] || "Anonymous";
    const messageObj = {
      id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      username,
      text: msg,
      ts: new Date().toISOString(),
    };
    // Broadcast to all clients (including sender)
    io.emit("chat-message", messageObj);
  });

  // Handle disconnects
  socket.on("disconnect", () => {
    const username = users[socket.id];
    if (username) {
      console.log(`🔴 ${username} disconnected (${socket.id})`);
      socket.broadcast.emit("system-message", `${username} left the chat.`);
      delete users[socket.id];
      io.emit("users", Object.values(users));
    } else {
      console.log(`🔌 Unknown client disconnected: ${socket.id}`);
    }
  });
});

// Serve the frontend page (React via CDN + Socket.io client)
app.get("/", (req, res) => {
  res.send(`
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Realtime Chat (Socket.io + React)</title>

<!-- React & ReactDOM (development builds) -->
<script src="https://unpkg.com/react@18/umd/react.development.js" crossorigin></script>
<script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js" crossorigin></script>

<!-- Babel to compile JSX in browser (okay for demo) -->
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>

<!-- Socket.io client -->
<script src="/socket.io/socket.io.js"></script>

<style>
  body { font-family: Arial, sans-serif; background:#f4f6f8; margin:0; padding:20px; }
  .app { max-width:900px; margin:0 auto; background: #fff; border-radius:12px; box-shadow:0 6px 24px rgba(0,0,0,0.08); padding:20px; }
  header { display:flex; justify-content:space-between; align-items:center; gap:12px; }
  .user-list { font-size:0.9rem; color:#555; }
  .chat { margin-top:18px; display:flex; gap:20px; }
  .messages { flex:1; max-height:60vh; overflow:auto; border:1px solid #eee; padding:12px; border-radius:8px; background:#fafafa; }
  .message { margin-bottom:10px; }
  .message .meta { font-size:0.8rem; color:#666; }
  .system { color:#888; font-style:italic; margin-bottom:8px; }
  .sidebar { width:220px; }
  .compose { display:flex; gap:8px; margin-top:12px; }
  input[type="text"], textarea { padding:8px; border-radius:8px; border:1px solid #ddd; width:100%; font-size:1rem; }
  button { padding:8px 12px; border-radius:8px; border:none; cursor:pointer; background:#4f46e5; color:white; }
  .small { font-size:0.85rem; color:#666; margin-top:6px; }
  .nameBox { display:flex; gap:8px; align-items:center; }
  .nameBox input { width:220px; }
</style>
</head>
<body>
  <div id="root"></div>

  <script type="text/babel">
    const { useState, useEffect, useRef } = React;

    function App() {
      const socketRef = useRef(null);
      const [connected, setConnected] = useState(false);
      const [username, setUsername] = useState("");
      const [joinedName, setJoinedName] = useState("");
      const [users, setUsers] = useState([]);
      const [messages, setMessages] = useState([]);
      const [text, setText] = useState("");
      const messagesEndRef = useRef(null);

      useEffect(() => {
        // Connect socket when app mounts
        socketRef.current = io();

        socketRef.current.on("connect", () => {
          setConnected(true);
          console.log("Socket connected:", socketRef.current.id);
        });

        socketRef.current.on("disconnect", () => {
          setConnected(false);
          console.log("Socket disconnected");
        });

        // System messages (join/leave)
        socketRef.current.on("system-message", (msg) => {
          setMessages((m) => [...m, { system:true, text:msg, ts:new Date().toISOString() }]);
        });

        // Chat messages
        socketRef.current.on("chat-message", (msgObj) => {
          setMessages((m) => [...m, msgObj]);
        });

        // User list updates
        socketRef.current.on("users", (userList) => {
          setUsers(userList);
        });

        return () => {
          socketRef.current.disconnect();
        };
      }, []);

      useEffect(() => {
        // auto-scroll to bottom
        if (messagesEndRef.current) {
          messagesEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
        }
      }, [messages]);

      const handleJoin = () => {
        const name = (username || "").trim();
        if (!name) return alert("Please enter your name to join.");
        socketRef.current.emit("join", name);
        setJoinedName(name);
      };

      const sendMessage = () => {
        const msg = (text || "").trim();
        if (!msg) return;
        socketRef.current.emit("chat-message", msg);
        setText("");
      };

      const handleKeyDown = (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          sendMessage();
        }
      };

      return (
        <div className="app">
          <header>
            <div>
              <h2>💬 Real-Time Chat</h2>
              <div className="small">Status: {connected ? <strong style={{color:'#16a34a'}}>Connected</strong> : <strong style={{color:'#ef4444'}}>Offline</strong>}</div>
            </div>

            <div className="nameBox">
              {joinedName ? (
                <div className="small">Joined as <strong>{joinedName}</strong></div>
              ) : (
                <>
                  <input type="text" placeholder="Your name" value={username} onChange={(e) => setUsername(e.target.value)} />
                  <button onClick={handleJoin}>Join</button>
                </>
              )}
            </div>
          </header>

          <div className="chat">
            <div style={{flex:1}}>
              <div className="messages" id="messages">
                {messages.length === 0 && <div className="system">No messages yet — say hi 👋</div>}
                {messages.map((m, idx) => (
                  m.system ? (
                    <div key={idx} className="system">— {m.text} —</div>
                  ) : (
                    <div key={m.id || idx} className="message">
                      <div className="meta"><strong>{m.username}</strong> <span style={{color:'#999', marginLeft:8}}>{new Date(m.ts).toLocaleTimeString()}</span></div>
                      <div>{m.text}</div>
                    </div>
                  )
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div className="compose">
                <textarea
                  rows="2"
                  placeholder={joinedName ? "Type your message (Enter to send)" : "Join the chat to send messages"}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={!joinedName}
                />
                <div style={{display:'flex',flexDirection:'column',gap:8}}>
                  <button onClick={sendMessage} disabled={!joinedName}>Send</button>
                  <div className="small">Enter = send, Shift+Enter = newline</div>
                </div>
              </div>
            </div>

            <aside className="sidebar">
              <h4>👥 Users ({users.length})</h4>
              <div className="user-list">
                {users.length === 0 ? (<div className="small">No one online</div>) : users.map((u, i) => <div key={i}>• {u}</div>)}
              </div>

              <div style={{marginTop:14}}>
                <h4>ℹ️ Tips</h4>
                <div className="small">
                  Open this page in multiple tabs/windows to test real-time messaging.
                </div>
              </div>
            </aside>
          </div>
        </div>
      );
    }

    const rootEl = document.getElementById("root");
    const root = ReactDOM.createRoot(rootEl);
    root.render(<App />);
  </script>
</body>
</html>
  `);
});

// Start the server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(\`🚀 Chat server running at http://localhost:\${PORT}\`);
});
