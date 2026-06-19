// Thin API client. Token persisted in localStorage.
const KEY = 'forageria.token';
const NAME = 'forageria.user';

export const Net = {
  token: localStorage.getItem(KEY) || null,
  username: localStorage.getItem(NAME) || null,

  _set(token, username) {
    this.token = token; this.username = username;
    localStorage.setItem(KEY, token); localStorage.setItem(NAME, username);
  },
  logout() {
    this.token = null; this.username = null;
    localStorage.removeItem(KEY); localStorage.removeItem(NAME);
  },

  async _post(url, body, auth = false) {
    const headers = { 'Content-Type': 'application/json' };
    if (auth && this.token) headers.Authorization = 'Bearer ' + this.token;
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  },
  async _get(url, auth = false) {
    const headers = {};
    if (auth && this.token) headers.Authorization = 'Bearer ' + this.token;
    const res = await fetch(url, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  },

  async register(username, password) {
    const d = await this._post('/api/register', { username, password });
    this._set(d.token, d.username); return d;
  },
  async login(username, password) {
    const d = await this._post('/api/login', { username, password });
    this._set(d.token, d.username); return d;
  },
  loadGame() { return this._get('/api/save', true); },
  saveGame(state) { return this._post('/api/save', { state }, true); },
  leaderboard() { return this._get('/api/leaderboard'); },
};
