// File/memory store backend (async API). Used when MONGODB_URI is not set.
// On Vercel the project dir is read-only, so it writes to the OS temp dir (ephemeral).
const fs = require('fs');
const path = require('path');
const os = require('os');

const DATA_FILE = process.env.VERCEL
  ? path.join(os.tmpdir(), 'forageria-data.json')
  : path.join(__dirname, 'data.json');

let db = { users: {}, saves: {}, scores: [], chat: [] };

(function load() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      db.users = db.users || {}; db.saves = db.saves || {}; db.scores = db.scores || []; db.chat = db.chat || [];
    }
  } catch (e) { db = { users: {}, saves: {}, scores: [], chat: [] }; }
})();

let saveTimer = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { fs.writeFileSync(DATA_FILE, JSON.stringify(db)); } catch (e) { /* read-only fs */ }
  }, 250);
}

module.exports = {
  async getUser(username) { return db.users[username.toLowerCase()] || null; },
  async createUser(username, record) { db.users[username.toLowerCase()] = record; persist(); },
  async linkWallet(username, address, did) {
    const u = db.users[username.toLowerCase()];
    if (u) { u.wallet = address; u.privyDid = did; u.walletAt = Date.now(); persist(); }
  },
  async getSave(username) { return db.saves[username.toLowerCase()] || null; },
  async setSave(username, state) { db.saves[username.toLowerCase()] = { state, updatedAt: Date.now() }; persist(); },
  async submitScore(username, score, level) {
    const key = username.toLowerCase();
    const existing = db.scores.find((s) => s.username === key);
    if (existing) {
      if (score > existing.score) { existing.score = score; existing.level = level; existing.at = Date.now(); }
    } else {
      db.scores.push({ username: key, display: username, score, level, at: Date.now() });
    }
    persist();
  },
  async topScores(n = 20) { return [...db.scores].sort((a, b) => b.score - a.score).slice(0, n); },
  async addChat(msg) {
    db.chat.push(msg);
    if (db.chat.length > 500) db.chat = db.chat.slice(-500);
    persist();
  },
  async getChat(n = 80) { return db.chat.slice(-n); },
};
