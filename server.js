const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: process.env.ALLOWED_ORIGIN || '*' },
  maxHttpBufferSize: 1e5,
  pingInterval: 25000,
  pingTimeout: 20000
});
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (_, res) => res.json({ ok: true }));
app.get('/api/status', (_, res) => res.set('Cache-Control', 'no-store').json({ online: io.of('/').sockets.size }));

function broadcastOnlineCount() {
  const count = io.of('/').sockets.size;
  io.emit('online-count', count);
}

// In-memory only: waiting users, pairs and reports reset when this free server restarts.
const waiting = [];
const partners = new Map();
const preferences = new Map();
const blocked = new Map();
const reports = [];
const lastMessageAt = new Map();
const messageOwners = new Map();
const MAX_MESSAGE_LENGTH = 1000;
const INTEREST_WAIT_MS = 12000;

function removeFromQueue(id) {
  const i = waiting.findIndex(x => x.id === id);
  if (i !== -1) waiting.splice(i, 1);
}
function endPair(id, reason = 'The other person left the chat.') {
  const peer = partners.get(id);
  if (!peer) return;
  partners.delete(id);
  partners.delete(peer);
  io.to(peer).emit('partner-left', { reason });
}
function sharesInterest(a, b) {
  return (a.interests || []).some(x => (b.interests || []).includes(x));
}
function compatible(a, b, requireInterest) {
  if (a.region === 'bd' && b.region !== 'bd') return false;
  if (b.region === 'bd' && a.region !== 'bd') return false;
  if ((blocked.get(a.id) || new Set()).has(b.id) || (blocked.get(b.id) || new Set()).has(a.id)) return false;
  if (requireInterest && a.matchInterests && b.matchInterests && !sharesInterest(a, b)) return false;
  return true;
}
function pair(socket, candidate) {
  removeFromQueue(candidate.id);
  partners.set(socket.id, candidate.id);
  partners.set(candidate.id, socket.id);
  io.to(socket.id).emit('matched');
  io.to(candidate.id).emit('matched');
}
function findMatch(socket, allowInterestFallback = false) {
  const pref = preferences.get(socket.id);
  if (!pref) return;
  const index = waiting.findIndex(candidate => {
    if (candidate.id === socket.id) return false;
    const cp = preferences.get(candidate.id);
    if (!cp || !compatible({ ...pref, id: socket.id }, { ...cp, id: candidate.id }, !allowInterestFallback)) return false;
    // If both users opted into interest matching, prefer shared interests.
    if (!allowInterestFallback && pref.matchInterests && cp.matchInterests) return sharesInterest(pref, cp);
    return true;
  });
  if (index !== -1) {
    const candidate = waiting[index];
    pair(socket, candidate);
    return true;
  }
  if (!waiting.some(x => x.id === socket.id)) waiting.push({ id: socket.id, since: Date.now() });
  socket.emit('searching', { fallback: allowInterestFallback });
  return false;
}

io.on('connection', socket => {
  // Broadcast after Socket.IO has fully registered the new connection.
  setImmediate(broadcastOnlineCount);
  socket.on('get-online-count', () => socket.emit('online-count', io.of('/').sockets.size));

  socket.on('join-chat', data => {
    removeFromQueue(socket.id);
    endPair(socket.id, 'Your previous chat ended.');
    const region = data?.region === 'bd' ? 'bd' : 'world';
    preferences.set(socket.id, {
      region,
      matchInterests: !!data?.matchInterests,
      interests: Array.isArray(data?.interests) ? [...new Set(data.interests.map(x => String(x).slice(0, 50)))].slice(0, 6) : []
    });
    findMatch(socket);
    if (data?.matchInterests) {
      setTimeout(() => {
        if (waiting.some(x => x.id === socket.id) && !partners.has(socket.id)) findMatch(socket, true);
      }, INTEREST_WAIT_MS);
    }
  });

  socket.on('message', raw => {
    const peer = partners.get(socket.id);
    const message = String((raw && typeof raw === 'object' ? raw.text : raw) || '').trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!peer || !message) return;
    const now = Date.now();
    const previous = lastMessageAt.get(socket.id) || 0;
    if (now - previous < 650) {
      socket.emit('slow-down');
      return;
    }
    lastMessageAt.set(socket.id, now);
    const id = String(raw?.id || `${now}-${socket.id}`).slice(0, 100);
    messageOwners.set(id, { sender: socket.id, receiver: peer });
    if (messageOwners.size > 3000) messageOwners.delete(messageOwners.keys().next().value);
    io.to(peer).emit('message', { text: message, id, at: now });
    socket.emit('message-status', { id, status: 'sent' });
  });

  socket.on('message-seen', data => {
    const id = String(data?.id || '').slice(0, 100);
    const record = messageOwners.get(id);
    if (!record || record.receiver !== socket.id) return;
    io.to(record.sender).emit('message-status', { id, status: 'seen' });
    messageOwners.delete(id);
  });

  socket.on('typing', active => {
    const peer = partners.get(socket.id);
    if (peer) io.to(peer).emit('typing', !!active);
  });

  socket.on('next', () => {
    removeFromQueue(socket.id);
    endPair(socket.id, 'Stranger disconnected. Finding a new person…');
    findMatch(socket);
  });

  socket.on('end-chat', () => {
    removeFromQueue(socket.id);
    endPair(socket.id, 'Chat ended.');
    socket.emit('chat-ended');
  });

  socket.on('report', details => {
    const peer = partners.get(socket.id);
    if (!peer) return;
    reports.push({ reporter: socket.id, reported: peer, reason: String(details?.reason || 'Rule violation').slice(0, 100), at: Date.now() });
    if (reports.length > 5000) reports.shift();
    endPair(socket.id, 'This chat was ended after a report.');
    socket.emit('report-received');
  });

  socket.on('block', () => {
    const peer = partners.get(socket.id);
    if (peer) {
      if (!blocked.has(socket.id)) blocked.set(socket.id, new Set());
      blocked.get(socket.id).add(peer);
      endPair(socket.id, 'This stranger was blocked.');
    }
    socket.emit('blocked');
  });

  socket.on('disconnect', () => {
    removeFromQueue(socket.id);
    endPair(socket.id);
    preferences.delete(socket.id);
    for (const [id, record] of messageOwners) if (record.sender === socket.id || record.receiver === socket.id) messageOwners.delete(id);
    blocked.delete(socket.id);
    lastMessageAt.delete(socket.id);
    setImmediate(broadcastOnlineCount);
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`Chatla Box running on ${port}`));
