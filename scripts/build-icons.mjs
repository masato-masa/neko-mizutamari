// アプリアイコン: 画像（public/art/ の 傘の 猫と、のぞく 猫の 顔 2 つ）を 空色の 地に のせる。  npm run icons（先に npm run art）
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');

const bg = (size) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfeaff"/><stop offset="0.62" stop-color="#fdf7dc"/><stop offset="0.62" stop-color="#bfdc96"/><stop offset="1" stop-color="#93bd72"/></linearGradient></defs><rect width="${size}" height="${size}" fill="url(#g)"/></svg>`,
  );

/** scale = 絵が 占める 大きさ（maskable は 安全域に 収めるため 小さく） */
async function icon(size, name, scale) {
  const art = async (file, h) => sharp(`public/art/${file}.webp`).resize({ height: Math.round(h) }).png().toBuffer();
  const catH = size * scale;
  const cat = await art('cat-umbrella', catH);
  const face = async (file, w) => sharp(`public/art/${file}.webp`).resize({ width: Math.round(w) }).png().toBuffer();
  const f1 = await face('face-orange', size * scale * 0.34);
  const f2 = await face('face-blue', size * scale * 0.28);
  const cm = await sharp(cat).metadata();
  const top = Math.round((size - catH) / 2 - size * 0.02);
  await sharp(bg(size))
    .composite([
      { input: f1, left: Math.round(size * 0.5 + size * scale * 0.06), top: Math.round(top + catH * 0.5) },
      { input: f2, left: Math.round(size * 0.5 + size * scale * 0.22), top: Math.round(top + catH * 0.2) },
      { input: cat, left: Math.round(size * 0.5 - cm.width / 2 - size * 0.14), top },
    ])
    .png({ compressionLevel: 9 })
    .toFile(`public/${name}`);
}
await icon(512, 'icon-512.png', 0.86);
await icon(192, 'icon-192.png', 0.86);
await icon(180, 'apple-touch-icon.png', 0.86);
await icon(64, 'favicon.png', 0.9);
await icon(512, 'icon-maskable-512.png', 0.62);
console.log('icons done');
