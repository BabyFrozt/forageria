// Vercel serverless entry — serves the Express app (auth, save, leaderboard, wallet).
// NOTE: the real-time multiplayer WebSocket relay (server/index.js) cannot run on
// Vercel serverless; deploy that to a persistent host (Railway/Render/Fly) if you
// want live multiplayer. The client degrades gracefully (solo) when /ws is absent.
module.exports = require('../server/app');
