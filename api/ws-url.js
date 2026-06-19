// Returns the WebSocket relay URL for multiplayer.
// Set WS_URL env var in Vercel to point at the Railway WebSocket server,
// e.g. wss://your-app.up.railway.app/ws
module.exports = (req, res) => {
  res.json({ url: process.env.WS_URL || null });
};
