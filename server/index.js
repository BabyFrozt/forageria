// Local / persistent-host entry: serves the Express app AND the multiplayer
// WebSocket relay (which Vercel serverless can't host). Run with `npm start`.
const path = require('path');
const http = require('http');
const express = require('express');
const { WebSocketServer } = require('ws');
const app = require('./app');
const store = require('./store');

// Local static serving (Vercel serves public/ itself, so this lives here, not in app.js).
app.use(express.static(path.join(__dirname, '..', 'public')));

const PORT = process.env.PORT || 3000;
const SHARED_SEED = 7777; // must match client game3d.js

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
let nextId = 1;
const peers = new Map();

function broadcast(except, msg) {
  const data = JSON.stringify(msg);
  for (const ws of wss.clients) if (ws !== except && ws.readyState === 1) ws.send(data);
}

wss.on('connection', (ws) => {
  const id = nextId++;
  const peer = { id, name: 'Wanderer', x: 0, y: 0, angle: 0, moving: 0, level: 1 };
  peers.set(ws, peer);
  ws.send(JSON.stringify({ type: 'init', id, seed: SHARED_SEED }));

  ws.on('message', (buf) => {
    let m; try { m = JSON.parse(buf.toString()); } catch (e) { return; }
    if (m.type === 'join') {
      peer.name = String(m.name || 'Wanderer').slice(0, 24);
      for (const other of peers.values())
        if (other.id !== id) ws.send(JSON.stringify({ type: 'join', id: other.id, name: other.name, x: other.x, y: other.y }));
      broadcast(ws, { type: 'join', id, name: peer.name, x: peer.x, y: peer.y });
    } else if (m.type === 'state') {
      peer.x = m.x; peer.y = m.y; peer.angle = m.angle; peer.moving = m.moving; peer.level = m.level;
      broadcast(ws, { type: 'state', id, x: m.x, y: m.y, angle: m.angle, moving: m.moving, level: m.level });
    } else if (m.type === 'name') {
      peer.name = String(m.name || 'Wanderer').slice(0, 24);
      broadcast(ws, { type: 'join', id, name: peer.name, x: peer.x, y: peer.y });
    } else if (m.type === 'chat') {
      const text = String(m.text || '').trim().slice(0, 200);
      if (!text) return;
      const msg = { name: peer.name, text, at: Date.now() };
      store.addChat(msg).catch(() => {});
      const data = JSON.stringify({ type: 'chat', ...msg });
      for (const c of wss.clients) if (c.readyState === 1) c.send(data); // include sender
    }
  });

  ws.on('close', () => { peers.delete(ws); broadcast(ws, { type: 'leave', id }); });
  ws.on('error', () => {});
});

server.listen(PORT, () => {
  console.log(`\n  🌿 Forageria running at http://localhost:${PORT}  (multiplayer + wallet enabled)\n`);
});
