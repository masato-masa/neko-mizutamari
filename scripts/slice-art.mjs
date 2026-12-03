// ChatGPT で生成した 2 枚のシート（assets-src/）を、使う単位の WebP に切り出す。  npm run art
// 1. アルファを 二値化して 連結成分に 分ける。小さな 成分（シートの ふちの ノイズ）は 捨てる。
// 2. 切り出し 領域ごとに 「最大の 成分」だけ 残す（絵が 1 つに つながる もの）か、
//    領域内の 大きな 成分を ぜんぶ 残す（散らばり）。
// 3. 外接矩形で 切り、必要なら 共通の 縮尺で 透明な 正方形の 中央へ 置く。
import { createRequire } from 'node:module';
import { mkdirSync, statSync, readdirSync } from 'node:fs';
const sharp = createRequire(import.meta.url)('sharp');

const OUT = 'public/art';
mkdirSync(OUT, { recursive: true });
const WEBP = { quality: 88, alphaQuality: 92, effort: 5 };

async function load(path) {
  const { data, info } = await sharp(path).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

/** 連結成分（アルファ > 24、8 近傍）。戻り値: 成分ごとの { n, x0,y0,x1,y1, label } */
function components(img, minArea) {
  const { data, w, h } = img;
  const label = new Int32Array(w * h);
  const comps = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (label[s] || data[s * 4 + 3] <= 24) continue;
    const id = comps.length + 1;
    const c = { id, n: 0, x0: w, y0: h, x1: 0, y1: 0 };
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      const x = p % w;
      const y = (p - x) / w;
      c.n++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (label[q] || data[q * 4 + 3] <= 24) continue;
          label[q] = id;
          stack.push(q);
        }
    }
    comps.push(c);
  }
  return { label, comps: comps.filter((c) => c.n >= minArea) };
}

/** 指定の 成分だけ 残した RGBA を 返す（小さな 隣の 成分は 透明に） */
function keepOnly(img, label, keep) {
  const out = Buffer.alloc(img.data.length);
  const set = new Set(keep.map((c) => c.id));
  for (let p = 0; p < img.w * img.h; p++) {
    if (!set.has(label[p])) continue;
    img.data.copy(out, p * 4, p * 4, p * 4 + 4);
  }
  return out;
}

const inside = (c, r) => (c.x0 + c.x1) / 2 >= r[0] && (c.x0 + c.x1) / 2 < r[0] + r[2] && (c.y0 + c.y1) / 2 >= r[1] && (c.y0 + c.y1) / 2 < r[1] + r[3];

/** 領域 r=[x,y,w,h] の 中の 成分から 作る 1 枚（mode: 'main' = 最大 1 つ、'all' = 大きな ぜんぶ） */
async function cut(img, label, comps, r, mode, minKeep) {
  let cs = comps.filter((c) => inside(c, r));
  if (mode === 'main') cs = [cs.sort((a, b) => b.n - a.n)[0]];
  else cs = cs.filter((c) => c.n >= minKeep);
  const buf = keepOnly(img, label, cs);
  const x0 = Math.min(...cs.map((c) => c.x0));
  const y0 = Math.min(...cs.map((c) => c.y0));
  const x1 = Math.max(...cs.map((c) => c.x1));
  const y1 = Math.max(...cs.map((c) => c.y1));
  const png = await sharp(buf, { raw: { width: img.w, height: img.h, channels: 4 } })
    .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
    .png()
    .toBuffer();
  return { png, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

async function save(name, part, maxSide, square = 0) {
  const k = Math.min(1, maxSide / Math.max(part.w, part.h));
  const w = Math.max(1, Math.round(part.w * k));
  const h = Math.max(1, Math.round(part.h * k));
  let pipe = sharp(part.png).resize(w, h, { kernel: 'lanczos3' });
  if (square) {
    const body = await pipe.png().toBuffer();
    pipe = sharp({ create: { width: square, height: square, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: body, gravity: 'centre' }]);
  }
  await pipe.webp(WEBP).toFile(`${OUT}/${name}.webp`);
  console.log(`${name.padEnd(14)} ${part.w}x${part.h} → ${square || w + 'x' + h}`);
}

// ---- シート 1（1254x1254、2x2）----
{
  const img = await load('assets-src/mizutamari-sheet1.png');
  const { label, comps } = components(img, 400);
  const H = img.w / 2;
  const Q = (i) => [(i % 2) * H, Math.floor(i / 2) * H, H, H];
  await save('cat-umbrella', await cut(img, label, comps, Q(0), 'main'), 560);
  await save('cat-splash', await cut(img, label, comps, Q(1), 'main'), 560);
  await save('puddle', await cut(img, label, comps, Q(2), 'main'), 360);
  // 右下は 散らばり: 大きい 順に 傘・長靴・葉 2・足あと 2
  const br = comps.filter((c) => inside(c, Q(3))).sort((a, b) => b.n - a.n);
  console.log('右下の 成分', br.map((c) => `${c.n}@${c.x0},${c.y0}`).join(' '));
  const pick = (f) => br.filter(f);
  const umbrella = pick((c) => c.x0 < 1090 && c.y0 < 960 && c.n > 20000)[0];
  const boots = pick((c) => c.x1 < 870 && c.y0 > 900)[0];
  const leaves = pick((c) => c.x0 > 1080 && c.y1 < 1100).sort((a, b) => a.y0 - b.y0);
  const paws = pick((c) => c.x0 > 960 && c.y0 > 1020 && c.n > 3000).sort((a, b) => a.y0 - b.y0);
  const one = async (name, c, maxSide) => {
    const buf = keepOnly(img, label, [c]);
    const png = await sharp(buf, { raw: { width: img.w, height: img.h, channels: 4 } })
      .extract({ left: c.x0, top: c.y0, width: c.x1 - c.x0 + 1, height: c.y1 - c.y0 + 1 })
      .png()
      .toBuffer();
    await save(name, { png, w: c.x1 - c.x0 + 1, h: c.y1 - c.y0 + 1 }, maxSide);
  };
  if (umbrella) await one('umbrella', umbrella, 300);
  if (boots) await one('boots', boots, 220);
  for (let i = 0; i < leaves.length && i < 2; i++) await one(`leaf${i + 1}`, leaves[i], 160);
  for (let i = 0; i < paws.length && i < 2; i++) await one(`paw${i + 1}`, paws[i], 160);
  console.log(`umbrella:${!!umbrella} boots:${!!boots} leaves:${leaves.length} paws:${paws.length}`);
}

// ---- シート 2（1536x1024、3 列 x 2 行の 猫の 顔）----
{
  const img = await load('assets-src/coats-sheet.png');
  const { label, comps } = components(img, 3000);
  const cw = img.w / 3;
  const ch = img.h / 2;
  const names = ['tabby', 'cream', 'orange', 'blue', 'brown', 'tuxedo'];
  const parts = [];
  for (let i = 0; i < 6; i++) parts.push(await cut(img, label, comps, [(i % 3) * cw, Math.floor(i / 3) * ch, cw, ch], 'main'));
  // 6 枚で 共通の 縮尺（顔の 大きさを そろえる）、正方形の 中央へ
  const SIZE = 192;
  const largest = Math.max(...parts.flatMap((p) => [p.w, p.h]));
  const k = (SIZE * 0.98) / largest;
  for (let i = 0; i < 6; i++) {
    const p = parts[i];
    await save(`face-${names[i]}`, p, Math.round(Math.max(p.w, p.h) * k), SIZE);
  }
}

let total = 0;
let n = 0;
for (const f of readdirSync(OUT)) {
  total += statSync(`${OUT}/${f}`).size;
  n++;
}
console.log(`public/art: ${n} 枚 ${(total / 1024).toFixed(1)} KB`);
