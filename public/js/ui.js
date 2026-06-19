import { ITEMS, RECIPES } from './items.js';
import { Assets } from './assets.js';
import { Net } from './net.js';

const $ = (id) => document.getElementById(id);

// draw a sprite icon into a small canvas element
function iconCanvas(key, size = 32) {
  const c = document.createElement('canvas');
  c.width = c.height = size; c.className = 'icon';
  const img = Assets.sprite(key);
  if (img) c.getContext('2d').drawImage(img, 0, 0, size, size);
  return c;
}

export class UI {
  constructor() {
    this.modalOpen = false;
    this.openPanel = null;
    this._toastT = null;
    this.onSave = null;
    this.onLogout = null;
  }

  bind(game) {
    this.game = game;
    $('btn-inv').onclick = () => this.toggle('inv', game);
    $('btn-craft').onclick = () => this.toggle('craft', game);
    $('btn-board').onclick = () => this.toggle('board', game);
    const docsBtn = $('lnk-docs'); if (docsBtn) docsBtn.onclick = () => this.toggle('docs', game);
    $('btn-save').onclick = () => this.onSave && this.onSave();
    $('btn-logout').onclick = () => this.onLogout && this.onLogout();
    document.querySelectorAll('.panel .close').forEach((b) => (b.onclick = () => this.closePanel()));
    addEventListener('keydown', (e) => { if (e.code === 'Escape') this.closePanel(); });
  }

  // ---- HUD bars ----
  refresh(game) {
    const p = game.player;
    $('hp-fill').style.width = (p.hp / p.maxHp * 100) + '%';
    $('hp-text').textContent = Math.ceil(p.hp) + '/' + p.maxHp;
    $('xp-fill').style.width = (p.xp / p.xpNext * 100) + '%';
    $('lvl').textContent = 'Lv ' + p.level;
    $('score').textContent = '⭐ ' + p.score;
    $('equip').textContent = p.equipped ? '' : '';
    const eq = game.inv.equipped ? ITEMS[game.inv.equipped].name : 'Bare hands';
    $('equip').textContent = '🛠 ' + eq;
    this._renderHotbar(game);
    if (this.openPanel === 'inv') this._renderInv(game);
    if (this.openPanel === 'craft') this._renderCraft(game);
  }

  refreshLight(game) {
    const t = game.dayPhase();
    let label = '☀ Day';
    if (t > 0.55 && t < 0.92) label = '🌙 Night';
    else if (t >= 0.45 && t <= 0.55) label = '🌅 Dusk';
    else if (t >= 0.92 || t < 0.05) label = '🌄 Dawn';
    $('clock').textContent = label;
  }

  _renderHotbar(game) {
    const bar = $('hotbar'); bar.innerHTML = '';
    const tools = Object.keys(game.inv.items).filter((k) => ITEMS[k] && (ITEMS[k].tool || ITEMS[k].weapon));
    tools.forEach((k) => {
      const slot = document.createElement('div');
      slot.className = 'slot' + (game.inv.equipped === k ? ' active' : '');
      slot.appendChild(iconCanvas(ITEMS[k].icon, 30));
      slot.title = ITEMS[k].name;
      slot.onclick = () => { game.inv.equipped = k; this.refresh(game); };
      bar.appendChild(slot);
    });
    const bread = game.inv.count('bread');
    if (bread > 0) {
      const slot = document.createElement('div');
      slot.className = 'slot food';
      slot.appendChild(iconCanvas('bread', 30));
      const b = document.createElement('span'); b.className = 'count'; b.textContent = bread; slot.appendChild(b);
      slot.title = 'Eat bread (press 1)';
      slot.onclick = () => this.eatBread(game);
      bar.appendChild(slot);
    }
  }

  eatBread(game) {
    if (game.inv.count('bread') > 0 && game.player.hp < game.player.maxHp) {
      game.inv.remove('bread', 1);
      game.player.heal(ITEMS.bread.heal);
      this.toast('Ate bread (+' + ITEMS.bread.heal + ' HP)');
      this.refresh(game);
    }
  }

  // ---- panels ----
  toggle(name, game) {
    if (this.openPanel === name) return this.closePanel();
    this.openPanel = name; this.modalOpen = true;
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('open'));
    $('panel-' + name).classList.add('open');
    if (name === 'inv') this._renderInv(game);
    if (name === 'craft') this._renderCraft(game);
    if (name === 'board') this._renderBoard();
  }
  closePanel() {
    this.openPanel = null; this.modalOpen = false;
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('open'));
  }

  _renderInv(game) {
    const grid = $('inv-grid'); grid.innerHTML = '';
    const entries = Object.entries(game.inv.items);
    if (!entries.length) { grid.innerHTML = '<p class="empty">Empty. Go gather some wood and stone!</p>'; return; }
    for (const [k, n] of entries) {
      const it = ITEMS[k]; if (!it) continue;
      const cell = document.createElement('div'); cell.className = 'cell';
      cell.appendChild(iconCanvas(it.icon, 40));
      const lbl = document.createElement('div'); lbl.className = 'lbl';
      lbl.innerHTML = `<b>${it.name}</b><span>×${n}</span>`;
      cell.appendChild(lbl);
      if (it.tool || it.weapon) {
        cell.classList.add('equipable');
        if (game.inv.equipped === k) cell.classList.add('eq');
        cell.onclick = () => { game.inv.equipped = k; this.refresh(game); this._renderInv(game); };
      }
      grid.appendChild(cell);
    }
  }

  _renderCraft(game) {
    const list = $('craft-list'); list.innerHTML = '';
    for (const r of RECIPES) {
      const out = ITEMS[r.out];
      const can = game.inv.has(r.cost);
      const row = document.createElement('div'); row.className = 'recipe' + (can ? '' : ' locked');
      const left = document.createElement('div'); left.className = 'r-left';
      left.appendChild(iconCanvas(out.icon, 38));
      const info = document.createElement('div');
      const cost = Object.entries(r.cost).map(([k, v]) => `${v} ${ITEMS[k].name}`).join(', ');
      info.innerHTML = `<b>${out.name}</b> ${r.qty > 1 ? '×' + r.qty : ''}<span>${cost}</span>`;
      left.appendChild(info);
      const btn = document.createElement('button');
      btn.textContent = can ? 'Craft' : 'Need more';
      btn.disabled = !can;
      btn.onclick = () => { if (game.inv.craft(r.id)) { this.toast('Crafted ' + out.name); this.refresh(game); this._renderCraft(game); } };
      row.appendChild(left); row.appendChild(btn);
      list.appendChild(row);
    }
  }

  async _renderBoard() {
    const el = $('board-list'); el.innerHTML = '<p class="empty">Loading…</p>';
    // Season reward pool — top 10 ranks earn SOL.
    const REWARDS = [5, 3, 2, 1, 0.75, 0.5, 0.4, 0.3, 0.2, 0.1];
    const pool = REWARDS.reduce((a, b) => a + b, 0);
    try {
      const { scores } = await Net.leaderboard();
      el.innerHTML = `<div class="reward-banner"><span class="rwd"><span class="sol"></span></span> Season prize pool: <b>${pool} SOL</b> — top 10 ranks rewarded</div>`;
      if (!scores.length) { el.innerHTML += '<p class="empty">No scores yet. Be the first!</p>'; return; }
      scores.forEach((s, i) => {
        const row = document.createElement('div'); row.className = 'brow';
        const me = s.username === (Net.username || '').toLowerCase();
        if (me) row.classList.add('me');
        const reward = REWARDS[i] != null
          ? `<span class="rwd"><span class="sol"></span>${REWARDS[i]}</span>`
          : `<span class="rwd"></span>`;
        const medal = ['🥇', '🥈', '🥉'][i] || (i + 1);
        row.innerHTML = `<span class="rank">${medal}</span><span class="who">${s.display || s.username}</span><span class="lv">Lv ${s.level}</span><span class="sc">⭐ ${s.score}</span>${reward}`;
        el.appendChild(row);
      });
    } catch (e) { el.innerHTML = '<p class="empty">Could not load leaderboard.</p>'; }
  }

  toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('show'), 1400);
  }

  gameOver(game) {
    this.modalOpen = true;
    $('over-score').textContent = '⭐ ' + game.player.score + '  •  Lv ' + game.player.level;
    $('gameover').classList.add('open');
    $('btn-respawn').onclick = () => location.reload();
  }
}
