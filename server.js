const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const fs = require('fs');
const multer = require('multer');

const app = express();
const server = http.createServer(app);

// =====================================================
// SECURITY: Allowed origins (lock down in production)
// =====================================================
const ALLOWED_ORIGINS = ['http://localhost:3000', 'http://127.0.0.1:3000'];

const io = new Server(server, {
  cors: {
    origin: (origin, cb) => {
      // Allow same-origin requests (no Origin header) and allowlist
      if (!origin || ALLOWED_ORIGINS.some(o => origin.startsWith(o.replace(/:\d+$/, '')))) {
        cb(null, true);
      } else {
        cb(new Error('CORS not allowed'));
      }
    },
    methods: ['GET', 'POST']
  },
  maxHttpBufferSize: 5e6 // 5MB for small socket events only
});

// =====================================================
// SECURITY: Security headers on every response
// =====================================================
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' https://fonts.googleapis.com 'unsafe-inline'",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      "connect-src 'self' ws: wss:",
      "frame-ancestors 'none'"
    ].join('; ')
  );
  next();
});

// =====================================================
// SECURITY: File upload config
// =====================================================
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const MAX_FILE_SIZE = 50 * 1024 * 1024;       // 50 MB per file
const MAX_DISK_USAGE = 500 * 1024 * 1024;     // 500 MB total disk guard
const MAX_UPLOADS_PER_MIN = 5;                  // per IP

// SECURITY: Extension allowlist — no executables
const ALLOWED_EXTENSIONS = new Set([
  // images
  'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'ico', 'bmp', 'tiff',
  // documents
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp',
  // text / code (read-only)
  'txt', 'md', 'csv', 'json', 'xml', 'yaml', 'yml', 'log',
  // archives
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2',
  // audio / video
  'mp3', 'mp4', 'wav', 'ogg', 'webm', 'mov', 'avi', 'mkv'
]);

// Derive safe MIME from extension (don't trust client)
function safeExtension(filename) {
  const ext = path.extname(filename || '').replace('.', '').toLowerCase();
  return ALLOWED_EXTENSIONS.has(ext) ? ext : null;
}

function getDirSizeSync(dir) {
  try {
    return fs.readdirSync(dir).reduce((acc, f) => {
      try { return acc + fs.statSync(path.join(dir, f)).size; } catch { return acc; }
    }, 0);
  } catch { return 0; }
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = safeExtension(file.originalname);
    if (!ext) return cb(new Error('BLOCKED_EXT'));
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}.${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (req, file, cb) => {
    const ext = safeExtension(file.originalname);
    if (!ext) return cb(new Error('BLOCKED_EXT'));
    cb(null, true);
  }
});

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));
// Serve uploaded files (nosniff header already set above)
app.use('/uploads', express.static(UPLOADS_DIR));

// =====================================================
// SECURITY: HTTP upload rate limit (in-memory, per IP)
// =====================================================
const uploadRateMap = new Map(); // ip → [timestamps]

function isUploadRateLimited(ip) {
  const now = Date.now();
  const times = (uploadRateMap.get(ip) || []).filter(t => now - t < 60000);
  if (times.length >= MAX_UPLOADS_PER_MIN) {
    uploadRateMap.set(ip, times);
    return true;
  }
  times.push(now);
  uploadRateMap.set(ip, times);
  return false;
}

// ---- File upload endpoint ----
app.post('/upload', (req, res) => {
  const ip = req.ip || req.socket.remoteAddress;

  // Rate limit check
  if (isUploadRateLimited(ip)) {
    return res.status(429).json({ error: 'Too many uploads. Max 5 per minute.' });
  }

  // Disk space guard
  if (getDirSizeSync(UPLOADS_DIR) >= MAX_DISK_USAGE) {
    return res.status(507).json({ error: 'Server storage full. Try again later.' });
  }

  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File too large. Max 50 MB.' });
    }
    if (err && err.message === 'BLOCKED_EXT') {
      return res.status(400).json({ error: 'File type not allowed.' });
    }
    if (err) {
      return res.status(500).json({ error: 'Upload failed.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file received.' });
    }

    const { username, room } = req.body;

    // SECURITY: Validate username + room exist in live socket state
    if (!username || !room) {
      fs.unlink(req.file.path, () => { });
      return res.status(400).json({ error: 'Missing username or room.' });
    }

    const trimmedRoom = (room || '').trim();
    if (!rooms[trimmedRoom]) {
      fs.unlink(req.file.path, () => { });
      return res.status(403).json({ error: 'Room does not exist.' });
    }

    const usersInRoom = Array.from(rooms[trimmedRoom].users.values());
    if (!usersInRoom.includes(sanitize(username))) {
      fs.unlink(req.file.path, () => { });
      return res.status(403).json({ error: 'Not a member of this room.' });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    const ext = safeExtension(req.file.originalname);
    const payload = {
      sender: sanitize(username),
      filename: sanitize(req.file.originalname),
      size: req.file.size,
      mimetype: ext, // use server-derived value, not client-supplied
      url: fileUrl,
      timestamp: new Date().toISOString()
    };

    io.to(trimmedRoom).emit('file', payload);
    res.json({ ok: true, url: fileUrl });
  });
});

// In-memory room state
const rooms = {};

// Rate limit config (socket messages)
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 20;

function sanitize(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

function validateUsername(name) {
  return typeof name === 'string' && /^[a-zA-Z0-9]{1,20}$/.test(name);
}

function validateRoom(room) {
  return typeof room === 'string' && room.trim().length > 0 && room.length <= 64;
}

function isRateLimited(socket, roomCode) {
  const room = rooms[roomCode];
  if (!room) return false;
  const now = Date.now();
  const timestamps = room.msgCounts.get(socket.id) || [];
  const recent = timestamps.filter(t => now - t < RATE_LIMIT_WINDOW_MS);
  room.msgCounts.set(socket.id, recent);
  if (recent.length >= RATE_LIMIT_MAX) return true;
  recent.push(now);
  room.msgCounts.set(socket.id, recent);
  return false;
}

function getRoomUserList(roomCode) {
  const room = rooms[roomCode];
  if (!room) return [];
  return Array.from(room.users.values());
}

io.on('connection', (socket) => {
  let currentRoom = null;
  let currentUsername = null;

  socket.on('join', ({ username, room }) => {
    if (!validateUsername(username)) {
      socket.emit('error', { message: 'Invalid username.' });
      return;
    }
    if (!validateRoom(room)) {
      socket.emit('error', { message: 'Invalid room code.' });
      return;
    }

    currentRoom = room.trim();
    currentUsername = sanitize(username);

    if (!rooms[currentRoom]) {
      rooms[currentRoom] = {
        users: new Map(),
        msgCounts: new Map()
      };
    }

    rooms[currentRoom].users.set(socket.id, currentUsername);
    socket.join(currentRoom);

    socket.emit('userList', { users: getRoomUserList(currentRoom) });

    io.to(currentRoom).emit('system', {
      content: `${currentUsername} joined the room`,
      timestamp: new Date().toISOString()
    });

    io.to(currentRoom).emit('userCount', {
      count: rooms[currentRoom].users.size,
      users: getRoomUserList(currentRoom)
    });
  });

  // Typing indicators
  const typingTimers = new Map();

  socket.on('typing', () => {
    if (!currentRoom || !currentUsername) return;
    socket.to(currentRoom).emit('typing', { username: currentUsername });
    if (typingTimers.has(socket.id)) clearTimeout(typingTimers.get(socket.id));
    typingTimers.set(socket.id, setTimeout(() => {
      socket.to(currentRoom).emit('stopTyping', { username: currentUsername });
      typingTimers.delete(socket.id);
    }, 5000));
  });

  socket.on('stopTyping', () => {
    if (!currentRoom || !currentUsername) return;
    socket.to(currentRoom).emit('stopTyping', { username: currentUsername });
    if (typingTimers.has(socket.id)) {
      clearTimeout(typingTimers.get(socket.id));
      typingTimers.delete(socket.id);
    }
  });

  socket.on('message', ({ content }) => {
    if (!currentRoom || !currentUsername) return;

    const trimmed = (content || '').trim();
    if (!trimmed) return;
    if (trimmed.length > 1000) {
      socket.emit('error', { message: 'Message too long (max 1000 characters).' });
      return;
    }

    if (isRateLimited(socket, currentRoom)) {
      socket.emit('error', { message: 'Rate limit exceeded. Max 20 messages per minute.' });
      return;
    }

    io.to(currentRoom).emit('message', {
      sender: currentUsername,
      content: sanitize(trimmed),
      timestamp: new Date().toISOString()
    });
  });

  socket.on('image', ({ dataUrl }) => {
    if (!currentRoom || !currentUsername) return;
    if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
    if (isRateLimited(socket, currentRoom)) {
      socket.emit('error', { message: 'Rate limit exceeded.' });
      return;
    }
    io.to(currentRoom).emit('image', {
      sender: currentUsername,
      dataUrl,
      timestamp: new Date().toISOString()
    });
  });

  socket.on('disconnect', () => {
    // Clear any pending typing timers
    typingTimers.forEach(t => clearTimeout(t));
    typingTimers.clear();

    if (!currentRoom || !rooms[currentRoom]) return;

    rooms[currentRoom].users.delete(socket.id);
    rooms[currentRoom].msgCounts.delete(socket.id);

    io.to(currentRoom).emit('system', {
      content: `${currentUsername} left the room`,
      timestamp: new Date().toISOString()
    });

    io.to(currentRoom).emit('userCount', {
      count: rooms[currentRoom].users.size,
      users: getRoomUserList(currentRoom)
    });

    if (rooms[currentRoom].users.size === 0) {
      delete rooms[currentRoom];
    }

    currentRoom = null;
    currentUsername = null;
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`WipeChat server running at http://localhost:${PORT}`);
});
