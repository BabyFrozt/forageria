# 🌿 Forageria

A full-stack, **3D open-world** gather · craft · survive browser game in the spirit of
top-down resource games like *Forager* — built from scratch with **original art and
code** (no copyrighted assets). All sprites/textures are generated with Higgsfield;
the world is rendered in real-time 3D with Three.js.

![status](https://img.shields.io/badge/stack-Three.js%20%2B%20Node%20%2B%20Privy-2f7d3f)

## ✨ Features

- **3D open world** — a 140×140 island generated from a seed (value-noise FBM) with
  water / sand / grass / forest biomes. The ground is baked from the Higgsfield tile
  textures; trees, rocks, ore and bushes are camera-facing billboards of the
  Higgsfield sprites.
- **Walking 3D hero** — a procedural low-poly character with a real walk cycle
  (swinging legs/arms, body bob), facing the movement direction, with a follow camera
  you can orbit (`Q`/`E`).
- **Gather & craft** — chop trees, mine rock/copper/iron, pick berries. 9 recipes
  (planks, bricks, bars, tools, sword, bread, torch). Every inventory & craft icon is
  a Higgsfield-generated image.
- **Combat & survival** — 3D slimes that swarm at night, HP, healing, XP/levels, score.
- **Day / night cycle** — dynamic sky, sun and fog colour with a torch light at night.
- **Solana wallet connect (Privy)** — connect a Solana wallet from the HUD via Privy.
  The access token is verified server-side against Privy's JWKS and linked to the
  game account.
- **Full-stack accounts** — register / login (bcrypt + JWT), per-user cloud save with
  autosave, and a global leaderboard. Or play instantly as a guest.

## 🎮 Controls

| Action | Key |
|---|---|
| Move | `W A S D` / Arrow keys |
| Gather / attack | `Space` or **Left click** |
| Rotate camera | `Q` / `E` |
| Inventory | `I` |
| Craft | `C` |
| Eat bread | `1` |
| Close panel | `Esc` |

## 🚀 Run it

```bash
npm install
cp .env.example .env     # then fill in JWT_SECRET + your Privy app id/secret/jwks
npm start                # http://localhost:3000
```

The Privy wallet bundle (`public/js/wallet.bundle.js`) is already built and committed.
If you change anything under `wallet/`, rebuild it with:

```bash
npm run build:wallet
```

Regenerate the Higgsfield art any time with `npm run assets`.

> **Privy note:** add `http://localhost:3000` to your app's Allowed Origins in the
> Privy dashboard so the connect modal works locally.

## 🔐 Environment (`.env`, never commit)

| Var | Purpose |
|---|---|
| `PORT` | server port (default 3000) |
| `JWT_SECRET` | signs game auth tokens |
| `PRIVY_APP_ID` | public Privy app id (also injected client-side) |
| `PRIVY_APP_SECRET` | Privy server secret — server only, **keep private** |
| `PRIVY_JWKS_URL` | Privy JWKS endpoint used to verify wallet tokens |

## 🗂 Structure

```
server/          Express API + JSON store (auth, save/load, leaderboard, /api/wallet/link)
public/
  index.html     game shell + HUD + wallet mount
  vendor/        three.module.js (vendored, no CDN at runtime)
  js/
    game3d.js    Three.js engine: terrain, billboards, 3D hero + walk cycle, day/night
    world.js     procedural biome + resource generation
    assets.js    Higgsfield PNG loader (sprites/tiles) + procedural fallback
    wallet.bundle.js   built Privy + Solana wallet island (from wallet/main.jsx)
    player.js entities.js inventory.js items.js input.js noise.js ui.js net.js main.js
wallet/main.jsx  React wallet island source (Privy + Solana), bundled by Vite
tools/build_assets.mjs   downloads Higgsfield art + keys out the magenta background
design/assets.csv        STYLE FORMULA asset manifest
```

## 🎨 Art pipeline (Higgsfield)

Every sprite/tile/icon is generated with one **STYLE FORMULA** (flat vector cartoon,
emerald grass, warm-orange hero, golden pickups). Sprites are generated on a magenta
key colour and cut out locally (`tools/build_assets.mjs`, pngjs). To swap any asset,
drop a PNG into `public/assets/sprites/<key>.png` or `public/assets/tiles/<key>.png`
and `assets.js` picks it up automatically.
