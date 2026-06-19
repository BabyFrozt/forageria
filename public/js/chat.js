// World chat: persisted via the backend, delivered live over the WebSocket when
// available, and polled over REST as a fallback (e.g. on Vercel where there's no WS).
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function initChat(mp, playerName) {
  const box = $('chatbox'), log = $('chat-log'), form = $('chat-form'), input = $('chat-input');
  if (!box) return;
  let lastAt = 0, open = false, unseen = 0;
  const btn = $('btn-chat');

  function append(m) {
    if (m.at && m.at <= lastAt) return;
    if (m.at) lastAt = Math.max(lastAt, m.at);
    const mine = m.name === playerName;
    const row = document.createElement('div');
    row.className = 'chat-msg' + (mine ? ' mine' : '');
    const t = new Date(m.at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    row.innerHTML = `<span class="cn">${esc(m.name || 'Anon')}</span><span class="ct">${esc(m.text)}</span><span class="tm">${t}</span>`;
    log.appendChild(row);
    log.scrollTop = log.scrollHeight;
    if (!open) { unseen++; if (btn) btn.dataset.badge = unseen; }
  }

  async function loadHistory() {
    try {
      const r = await fetch('/api/chat').then((x) => x.json());
      (r.messages || []).forEach(append);
    } catch (e) { /* ignore */ }
  }

  async function send(text) {
    text = text.trim().slice(0, 200);
    if (!text) return;
    const sentViaWs = mp && mp.sendChat && mp.sendChat(text);
    if (!sentViaWs) {
      // REST fallback (and optimistic echo so the sender sees it immediately)
      try {
        const r = await fetch('/api/chat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: playerName, text }),
        }).then((x) => x.json());
        if (r.msg) append(r.msg);
      } catch (e) { /* ignore */ }
    }
  }

  function toggle(force) {
    open = force != null ? force : !open;
    box.classList.toggle('open', open);
    if (open) { unseen = 0; if (btn) delete btn.dataset.badge; input.focus(); }
  }

  if (mp) mp.onChat = append;
  if (btn) btn.onclick = () => toggle();
  $('chat-close').onclick = () => toggle(false);
  form.onsubmit = (e) => { e.preventDefault(); send(input.value); input.value = ''; };
  // don't let WASD typing drive the player
  input.addEventListener('keydown', (e) => e.stopPropagation());

  loadHistory();
  // REST polling fallback when the realtime socket isn't connected (Vercel)
  setInterval(() => { if (!mp || !mp.connected) loadHistory(); }, 3500);
}
