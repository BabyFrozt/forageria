// Downloads Higgsfield generations, keys out the magenta background on sprites,
// and writes final PNGs into public/assets/. Tiles are saved as-is.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const SPR = path.join(ROOT, 'public', 'assets', 'sprites');
const TIL = path.join(ROOT, 'public', 'assets', 'tiles');
fs.mkdirSync(SPR, { recursive: true });
fs.mkdirSync(TIL, { recursive: true });

const BASE = 'https://d8j0ntlcm91z4.cloudfront.net/user_3FJ7fqr4r51IHi3FGLVXZ0l6D77/';
const SPRITES = {
  player:  'hf_20260618_115343_6ce8bb19-1457-4199-a8a4-3614d6a042ec.png',
  tree:    'hf_20260618_115503_592f945d-3658-4c50-afe0-d4052c09ce7c.png',
  rock:    'hf_20260618_115507_e2687fb0-3eb6-44f5-93e3-d993f607f953.png',
  copper:  'hf_20260618_115510_0ac91b23-a61f-4eae-81ec-7d1ea429ce4b.png',
  iron:    'hf_20260618_115514_bda2f188-b38c-4e9b-b644-2f2c608ba7db.png',
  bush:    'hf_20260618_115644_107ca762-d59d-4070-b7e1-0f1b68b40898.png',
  slime:   'hf_20260618_115521_61d1f9d0-e648-466e-b9d5-e170805228a5.png',
  chest:   'hf_20260618_115524_3c8d3795-1e82-4948-b6c4-7054fc5dac65.png',
  furnace: 'hf_20260618_115529_cbf0b96e-ea17-43d9-96c7-ea05ab00db48.png',
  // inventory / craft item icons (also keyed out from magenta)
  wood:       'hf_20260618_121121_ed56df70-7fe8-48a3-86f7-82c8351881db.png',
  stone:      'hf_20260618_121125_3e9fbe2e-a571-4ee3-872e-30bd84991dea.png',
  fiber:      'hf_20260618_121128_d03920ad-3505-446f-b205-8d7d5470dd8c.png',
  berry:      'hf_20260618_121133_fe7e8ce0-363b-422d-9629-1aeb40e622ee.png',
  jelly:      'hf_20260618_121137_04229cd0-64b3-412f-b789-908a70547e27.png',
  coin:       'hf_20260618_121140_260ab295-655e-46b5-b227-7c975c0f4479.png',
  plank:      'hf_20260618_121143_e21b404e-d25d-49bd-ac5b-7824aac243ee.png',
  brick:      'hf_20260618_121147_b33f55c5-6c5e-4826-b61a-f51ff12f6ae4.png',
  copper_bar: 'hf_20260618_121150_2bcccd54-8cf6-4197-9ed0-c8a49d1937d2.png',
  iron_bar:   'hf_20260618_121153_86779ab7-5b2a-43c7-b76e-8b1c71f2e2cd.png',
  pickaxe:    'hf_20260618_121156_ce05b903-7f56-42c7-92fd-1a816452ae52.png',
  axe:        'hf_20260618_121200_bb432ff0-3f7b-4653-8ca8-a6ed9f2b6543.png',
  sword:      'hf_20260618_121204_b6d26186-89d1-4845-b12b-3b787025cc64.png',
  bread:      'hf_20260618_121207_ceabc1e0-e90f-44ba-9467-de030210fe05.png',
  torch:      'hf_20260618_121211_f5aec650-a0cc-43e4-9768-a2b184c70f41.png',
};
const TILES = {
  grass:  'hf_20260618_115532_347d2b8a-7e13-448b-8556-f71130a6b865.png',
  forest: 'hf_20260618_115536_64131f51-c7ea-4ca5-adb0-201217202e68.png',
  sand:   'hf_20260618_115539_9b0fa586-32e5-4afd-8854-33be277b38f7.png',
  dirt:   'hf_20260618_115542_c3a2d3ba-ce20-4896-993f-35c84d54cd54.png',
  water:  'hf_20260618_115546_5ea42d85-b4de-4a82-8d77-754567692b90.png',
};

async function download(file) {
  const res = await fetch(BASE + file);
  if (!res.ok) throw new Error('HTTP ' + res.status + ' for ' + file);
  return Buffer.from(await res.arrayBuffer());
}

// magenta key strength: high for #FF00FF-ish pixels, ~0 for normal art
const keyStrength = (r, g, b) => (r + b) / 2 - g;

function keyOutMagenta(png) {
  const { width: w, height: h, data } = png;
  const idx = (x, y) => (y * w + x) * 4;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const TH = 70; // flood threshold

  const pushIfKey = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (seen[p]) return;
    const i = p * 4;
    if (keyStrength(data[i], data[i + 1], data[i + 2]) > TH) { seen[p] = 1; stack.push(p); }
  };
  // seed from all border pixels
  for (let x = 0; x < w; x++) { pushIfKey(x, 0); pushIfKey(x, h - 1); }
  for (let y = 0; y < h; y++) { pushIfKey(0, y); pushIfKey(w - 1, y); }
  // BFS over connected background
  while (stack.length) {
    const p = stack.pop();
    const x = p % w, y = (p / w) | 0;
    data[p * 4 + 3] = 0; // transparent
    pushIfKey(x + 1, y); pushIfKey(x - 1, y); pushIfKey(x, y + 1); pushIfKey(x, y - 1);
  }
  // enclosed pure-magenta holes + de-spill remaining fringe
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (data[i + 3] === 0) continue;
    const ks = keyStrength(data[i], data[i + 1], data[i + 2]);
    if (ks > 150) { data[i + 3] = 0; continue; }
    if (ks > 20) { // pull magenta tint out of edge pixels
      const cut = Math.min(ks * 0.7, 60);
      data[i] = Math.max(0, data[i] - cut);
      data[i + 2] = Math.max(0, data[i + 2] - cut);
    }
  }
  return png;
}

async function run() {
  for (const [key, file] of Object.entries(SPRITES)) {
    const buf = await download(file);
    const png = PNG.sync.read(buf);
    keyOutMagenta(png);
    fs.writeFileSync(path.join(SPR, key + '.png'), PNG.sync.write(png));
    console.log('sprite ✓', key);
  }
  for (const [key, file] of Object.entries(TILES)) {
    const buf = await download(file);
    fs.writeFileSync(path.join(TIL, key + '.png'), buf);
    console.log('tile   ✓', key);
  }
  console.log('\nAll assets written to public/assets/');
}
run().catch((e) => { console.error(e); process.exit(1); });
