import { ITEMS, RECIPES } from './items.js';
import { Assets } from './assets.js';
import { Net } from './net.js';

const $ = (id) => document.getElementById(id);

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
    $('btn-inv').onclick    = () => this.toggle('inv', game);
    $('btn-craft').onclick  = () => this.toggle('craft', game);
    $('btn-board').onclick  = () => this.toggle('board', game);
    $('btn-skills').onclick = () => this.toggle('skills', game);
    const docsBtn = $('lnk-docs'); if (docsBtn) docsBtn.onclick = () => this.toggle('docs', game);
    $('btn-save').onclick   = () => this.onSave && this.onSave();
    $('btn-logout').onclick = () => this.onLogout && this.onLogout();
    document.querySelectorAll('.panel .close').forEach((b) => (b.onclick = () => this.closePanel()));
    addEventListener('keydown', (e) => { if (e.code === 'Escape') this.closePanel(); });
  }

  // ---- HUD bars ----
  refresh(game) {
    const p = game.player;
    $('hp-fill').style.width    = (p.hp / p.maxHp * 100) + '%';
    $('hp-text').textContent    = Math.ceil(p.hp) + '/' + p.maxHp;
    $('xp-fill').style.width    = (p.xp / p.xpNext * 100) + '%';
    $('lvl').textContent        = 'Lv ' + p.level;
    $('score').textContent      = '⭐ ' + p.score;

    // hunger bar
    const hPct = (p.hunger / p.maxHunger * 100);
    $('hunger-fill').style.width = hPct + '%';
    $('hunger-text').textContent = Math.ceil(p.hunger) + '/' + p.maxHunger;
    const hBar = $('hunger-bar');
    if (hBar) hBar.classList.toggle('low', p.hunger < 25);

    const eq = game.inv.equipped ? ITEMS[game.inv.equipped].name : 'Bare hands';
    $('equip').textContent = '🛠 ' + eq;

    // skill points indicator
    const spEl = $('skill-pts-chip');
    if (spEl) { spEl.textContent = '⚡ ' + p.skillPoints; spEl.style.display = p.skillPoints > 0 ? '' : 'none'; }

    this._renderHotbar(game);
    if (this.openPanel === 'inv')    this._renderInv(game);
    if (this.openPanel === 'craft')  this._renderCraft(game);
    if (this.openPanel === 'skills') this._renderSkills(game);
  }

  refreshLight(game) {
    const t = game.dayPhase();
    let label = '☀ Day';
    if (t > 0.55 && t < 0.92) label = '🌙 Night';
    else if (t >= 0.45 && t <= 0.55) label = '🌅 Dusk';
    else if (t >= 0.92 || t < 0.05) label = '🌄 Dawn';
    $('clock').textContent = label;
  }

  updateWeather(w) {
    const el = $('weather-chip');
    if (!el) return;
    el.textContent = w === 'storm' ? '⛈ Storm' : w === 'rain' ? '🌧 Rain' : '☀ Clear';
  }

  bossAlert(msg) {
    const el = $('boss-alert');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(this._bossT);
    this._bossT = setTimeout(() => el.classList.remove('show'), 4000);
  }

  showFishing() {
    const el = $('fishing-bar');
    if (el) { el.classList.add('show'); $('fishing-fill').style.width = '0%'; }
  }
  updateFishing(pct) {
    const el = $('fishing-fill');
    if (el) el.style.width = (pct * 100) + '%';
  }
  hideFishing() {
    const el = $('fishing-bar');
    if (el) el.classList.remove('show');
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

    // seeds equip slot
    const seedCount = game.inv.count('seeds');
    if (seedCount > 0) {
      const slot = document.createElement('div');
      slot.className = 'slot seeds' + (game.inv.equipped === 'seeds' ? ' active' : '');
      slot.appendChild(iconCanvas(ITEMS.seeds.icon, 30));
      const b = document.createElement('span'); b.className = 'count'; b.textContent = seedCount; slot.appendChild(b);
      slot.title = 'Equip Seeds (plant on grass)';
      slot.onclick = () => { game.inv.equipped = game.inv.equipped === 'seeds' ? null : 'seeds'; this.refresh(game); };
      bar.appendChild(slot);
    }

    // food slots
    for (const food of ['bread', 'fish', 'berry']) {
      const n = game.inv.count(food);
      if (n <= 0) continue;
      const it = ITEMS[food];
      const slot = document.createElement('div');
      slot.className = 'slot food';
      slot.appendChild(iconCanvas(it.icon, 30));
      const b = document.createElement('span'); b.className = 'count'; b.textContent = n; slot.appendChild(b);
      slot.title = `Eat ${it.name} (+${it.heal} HP, +${it.hunger} 🍖)`;
      slot.onclick = () => this.eatFood(game, food);
      bar.appendChild(slot);
    }
  }

  eatFood(game, item) {
    const it = ITEMS[item];
    if (!it || !it.food) return;
    if (game.inv.count(item) <= 0) return;
    if (game.player.hunger >= game.player.maxHunger && game.player.hp >= game.player.maxHp) {
      this.toast('Not hungry!'); return;
    }
    game.inv.remove(item, 1);
    if (it.heal)   game.player.heal(it.heal);
    if (it.hunger) game.player.hunger = Math.min(game.player.maxHunger, game.player.hunger + it.hunger);
    this.toast(`Ate ${it.name} (+${it.heal || 0} HP, +${it.hunger || 0} 🍖)`);
    this.refresh(game);
  }

  // kept for backwards compat (keyboard shortcut Digit1)
  eatBread(game) { this.eatFood(game, 'bread'); }

  // ---- panels ----
  toggle(name, game) {
    if (this.openPanel === name) return this.closePanel();
    this.openPanel = name; this.modalOpen = true;
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('open'));
    $('panel-' + name).classList.add('open');
    if (name === 'inv')    this._renderInv(game);
    if (name === 'craft')  this._renderCraft(game);
    if (name === 'board')  this._renderBoard();
    if (name === 'skills') this._renderSkills(game);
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

  _renderSkills(game) {
    const p = game.player;
    const list = $('skills-list'); list.innerHTML = '';

    const pts = document.createElement('div');
    pts.className = 'skill-pts';
    pts.textContent = `⚡ Skill Points available: ${p.skillPoints}`;
    list.appendChild(pts);

    const SKILL_DEF = [
      { id: 'miner',    icon: '⛏',  name: 'Miner',    desc: 'Mining speed +25% / rank', max: 3 },
      { id: 'warrior',  icon: '⚔',  name: 'Warrior',  desc: 'Weapon damage +1 / rank',  max: 3 },
      { id: 'forager',  icon: '🌿', name: 'Forager',  desc: 'Gather yield +1 / rank',   max: 3 },
      { id: 'swift',    icon: '👟', name: 'Swift',    desc: 'Move speed +15% / rank',   max: 2 },
      { id: 'vitality', icon: '❤',  name: 'Vitality', desc: 'Max HP +20 / rank',        max: 3 },
    ];

    for (const def of SKILL_DEF) {
      const cur = p.skills[def.id] || 0;
      const row = document.createElement('div'); row.className = 'skill-row';
      const stars = '◆'.repeat(cur) + '◇'.repeat(def.max - cur);
      const info = document.createElement('div'); info.className = 'sk-info';
      info.innerHTML = `<b>${def.name}</b><small>${def.desc}</small>`;
      const icon = document.createElement('span'); icon.className = 'sk-icon'; icon.textContent = def.icon;
      const starsEl = document.createElement('span'); starsEl.className = 'sk-stars'; starsEl.textContent = stars;
      const btn = document.createElement('button'); btn.className = 'sk-btn'; btn.textContent = '+';
      btn.disabled = p.skillPoints <= 0 || cur >= def.max;
      btn.onclick = () => {
        if (p.skillPoints <= 0 || p.skills[def.id] >= def.max) return;
        p.skillPoints--;
        p.skills[def.id]++;
        if (def.id === 'vitality') { p.maxHp += 20; p.hp = Math.min(p.hp + 20, p.maxHp); }
        this._renderSkills(game);
        this.refresh(game);
      };
      row.append(icon, info, starsEl, btn);
      list.appendChild(row);
    }
  }

  async _renderBoard() {
    const el = $('board-list'); el.innerHTML = '<p class="empty">Loading…</p>';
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
        const reward = REWARDS[i] != null ? `<span class="rwd"><span class="sol"></span>${REWARDS[i]}</span>` : `<span class="rwd"></span>`;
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
