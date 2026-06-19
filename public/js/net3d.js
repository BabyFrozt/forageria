// Multiplayer client: connects to the game's WebSocket relay, advertises this
// player's position/name and receives everyone else's. Auto-reconnects.
// WS URL is fetched from /api/ws-url so it can point at a separate Railway server.
export class Multiplayer {
  constructor({ name, onInit, onJoin, onState, onLeave, onChat }) {
    this.name = name || 'Wanderer';
    this.onInit = onInit; this.onJoin = onJoin; this.onState = onState; this.onLeave = onLeave; this.onChat = onChat;
    this.id = null; this.connected = false; this.seed = null;
    this._last = 0;
    this._wsUrl = null;   // resolved once from /api/ws-url
    this._fetchWsUrl();
  }

  async _fetchWsUrl() {
    try {
      const r = await fetch('/api/ws-url');
      const j = await r.json();
      if (j.url) this._wsUrl = j.url;  // e.g. wss://your-app.up.railway.app/ws
    } catch (e) { /* fallback: same host */ }
    this._connect();
  }

  _connect() {
    let url;
    if (this._wsUrl) {
      url = this._wsUrl;
    } else {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      url = `${proto}://${location.host}/ws`;
    }
    try {
      this.ws = new WebSocket(url);
    } catch (e) { return this._retry(); }
    this.ws.onopen = () => {
      this.connected = true;
      this._send({ type: 'join', name: this.name });
    };
    this.ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.type === 'init') { this.id = m.id; this.seed = m.seed; this.onInit && this.onInit(m); }
      else if (m.type === 'join') { this.onJoin && this.onJoin(m); }
      else if (m.type === 'state') { this.onState && this.onState(m); }
      else if (m.type === 'leave') { this.onLeave && this.onLeave(m); }
      else if (m.type === 'chat') { this.onChat && this.onChat(m); }
    };
    this.ws.onclose = () => { this.connected = false; this._retry(); };
    this.ws.onerror = () => { try { this.ws.close(); } catch (e) {} };
  }

  _retry() {
    if (this._retrying) return;
    this._retrying = true;
    setTimeout(() => { this._retrying = false; this._connect(); }, 2500);
  }

  _send(obj) {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj));
  }

  // throttled state push (~12/s)
  pushState(x, y, angle, moving, level) {
    const now = performance.now();
    if (now - this._last < 80) return;
    this._last = now;
    this._send({ type: 'state', x: Math.round(x), y: Math.round(y), angle: +angle.toFixed(2), moving: moving ? 1 : 0, level });
  }

  setName(name) { this.name = name; this._send({ type: 'name', name }); }

  sendChat(text) {
    if (this.ws && this.ws.readyState === 1) { this._send({ type: 'chat', text }); return true; }
    return false; // caller falls back to REST
  }
}
