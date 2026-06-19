import { Game } from './game3d.js';
import { UI } from './ui.js';
import { Net } from './net.js';
import { initTouch } from './touch.js';
import { initChat } from './chat.js';

const $ = (id) => document.getElementById(id);
let game = null, ui = null, autosaveTimer = null;

function showAuth(show) { $('auth').style.display = show ? 'flex' : 'none'; }
function authError(msg) { const e = $('auth-error'); e.textContent = msg || ''; }

async function boot() {
  ui = new UI();

  // auth screen wiring
  $('auth-login').onclick = () => doAuth(false);
  $('auth-register').onclick = () => doAuth(true);
  $('auth-guest').onclick = () => startGuest();
  $('auth-pass').addEventListener('keydown', (e) => { if (e.code === 'Enter') doAuth(false); });

  if (Net.token) {
    $('auth-status').textContent = `Logged in as ${Net.username}`;
    startOnline();
  } else {
    showAuth(true);
  }
}

async function doAuth(register) {
  const u = $('auth-user').value.trim();
  const p = $('auth-pass').value;
  authError('');
  try {
    if (register) await Net.register(u, p);
    else await Net.login(u, p);
    startOnline();
  } catch (e) { authError(e.message); }
}

async function startOnline() {
  showAuth(false);
  let save = null;
  try { const r = await Net.loadGame(); save = r.state; } catch (e) { /* token may be stale */ }
  await launch(save, true);
}

async function startGuest() {
  Net.logout();
  showAuth(false);
  await launch(null, false);
}

async function launch(saveState, online) {
  game = new Game($('game'), ui);
  ui.bind(game);
  ui.onSave = () => saveNow(true);
  ui.onLogout = () => { Net.logout(); location.reload(); };
  $('who').textContent = online ? (Net.username || '') : 'Guest';
  $('btn-save').style.display = ''; // visible for all (guests can still save score on-chain)
  await game.init(saveState);
  window.GAME = game; // debug handle
  initTouch(game.input, game);
  initChat(game.mp, game.playerName);
  ui.refresh(game);
  game.start();

  // autosave every 20s for logged-in players
  if (online) {
    clearInterval(autosaveTimer);
    autosaveTimer = setInterval(() => saveNow(false), 20000);
    addEventListener('beforeunload', () => { try { navigator.sendBeacon && saveBeacon(); } catch (e) {} });
  }
}

async function saveNow(announce) {
  if (!game) return;
  if (Net.token) {
    try {
      await Net.saveGame(game.serialize());
      if (announce) ui.toast('Game saved ✓');
    } catch (e) { if (announce) ui.toast('Save failed: ' + e.message); }
  }
  // On-chain high score — manual save only (needs a wallet approval popup).
  const FW = window.ForageriaWallet;
  if (announce && FW && FW.isConnected && FW.isConnected()) {
    try {
      ui.toast('Approve in wallet to save on-chain…');
      await FW.saveScoreOnChain(game.player.score, game.playerName);
      ui.toast('🏆 Score saved on-chain ✓');
    } catch (e) { ui.toast('On-chain save skipped'); }
  }
}

function saveBeacon() {
  if (!game || !Net.token) return;
  const blob = new Blob([JSON.stringify({ state: game.serialize() })], { type: 'application/json' });
  // sendBeacon can't set Authorization header; fall back to fetch keepalive
  fetch('/api/save', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + Net.token }, body: JSON.stringify({ state: game.serialize() }) });
}

boot();
