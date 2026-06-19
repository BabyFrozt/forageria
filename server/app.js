// Express app (routes only). Shared by the local server (server/index.js, which also
// runs the WebSocket multiplayer + chat relay) and the Vercel serverless entry
// (api/index.js). Static file serving lives in server/index.js (local) so the Vercel
// function bundle never traces the frontend.
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createRemoteJWKSet, jwtVerify } = require('jose');
const store = require('./store');

const app = express();
const JWT_SECRET = process.env.JWT_SECRET || 'forageria-dev-secret-change-me';

app.use(express.json({ limit: '2mb' }));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/ws-url', (req, res) => res.json({ url: process.env.WS_URL || null }));

function sign(username) { return jwt.sign({ u: username }, JWT_SECRET, { expiresIn: '30d' }); }
function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'No token' });
  try { req.username = jwt.verify(token, JWT_SECRET).u; next(); }
  catch (e) { res.status(401).json({ error: 'Invalid token' }); }
}
const validName = (n) => typeof n === 'string' && /^[a-zA-Z0-9_]{3,16}$/.test(n);
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error('route error', e.message);
  res.status(500).json({ error: 'Server error' });
});

app.post('/api/register', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (!validName(username)) return res.status(400).json({ error: 'Username 3-16 chars (letters, numbers, _)' });
  if (typeof password !== 'string' || password.length < 4) return res.status(400).json({ error: 'Password min 4 chars' });
  if (await store.getUser(username)) return res.status(409).json({ error: 'Username already taken' });
  const hash = await bcrypt.hash(password, 10);
  await store.createUser(username, { username, hash, createdAt: Date.now() });
  res.json({ token: sign(username), username });
}));

app.post('/api/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  const user = await store.getUser(username || '');
  if (!user) return res.status(401).json({ error: 'Wrong username or password' });
  const ok = await bcrypt.compare(password || '', user.hash);
  if (!ok) return res.status(401).json({ error: 'Wrong username or password' });
  res.json({ token: sign(user.username), username: user.username });
}));

app.get('/api/save', auth, wrap(async (req, res) => {
  const rec = await store.getSave(req.username);
  res.json({ state: rec ? rec.state : null, updatedAt: rec ? rec.updatedAt : null });
}));
app.post('/api/save', auth, wrap(async (req, res) => {
  const { state } = req.body || {};
  if (!state || typeof state !== 'object') return res.status(400).json({ error: 'Bad state' });
  await store.setSave(req.username, state);
  await store.submitScore(req.username, Number(state.score) || 0, Number(state.level) || 1);
  res.json({ ok: true });
}));

app.get('/api/leaderboard', wrap(async (req, res) => res.json({ scores: await store.topScores(20) })));

// --- chat (persisted; live delivery is via WebSocket when available, REST otherwise) ---
app.get('/api/chat', wrap(async (req, res) => res.json({ messages: await store.getChat(80) })));
app.post('/api/chat', wrap(async (req, res) => {
  const name = String((req.body || {}).name || 'Anon').slice(0, 24);
  const text = String((req.body || {}).text || '').trim().slice(0, 200);
  if (!text) return res.status(400).json({ error: 'Empty message' });
  const msg = { name, text, at: Date.now() };
  await store.addChat(msg);
  res.json({ ok: true, msg });
}));

// --- Privy Solana wallet link (verified against Privy JWKS) ---
const PRIVY_APP_ID = process.env.PRIVY_APP_ID;
const PRIVY_JWKS = process.env.PRIVY_JWKS_URL ? createRemoteJWKSet(new URL(process.env.PRIVY_JWKS_URL)) : null;

app.get('/api/wallet/config', (req, res) => res.json({ appId: PRIVY_APP_ID || null }));
app.post('/api/wallet/link', auth, wrap(async (req, res) => {
  const { privyToken, address } = req.body || {};
  if (!privyToken || !address) return res.status(400).json({ error: 'Missing privyToken or address' });
  if (!PRIVY_JWKS) return res.status(500).json({ error: 'Privy not configured on server' });
  try {
    const { payload } = await jwtVerify(privyToken, PRIVY_JWKS, { issuer: 'privy.io', audience: PRIVY_APP_ID });
    await store.linkWallet(req.username, address, payload.sub);
    res.json({ ok: true, address, did: payload.sub });
  } catch (e) { res.status(401).json({ error: 'Invalid Privy token' }); }
}));

app.get('/api/health', wrap(async (req, res) => res.json({ ok: true, privy: !!PRIVY_JWKS, db: process.env.MONGODB_URI ? 'mongo' : 'file' })));

module.exports = app;
