import './styles/base.css';
import './styles/game.css';
import './styles/menu.css';
import './styles/ad.css';
import { initAds } from './native/ads.ts';
import { applyPalette, defsHtml } from './ui/art.ts';
import { Router } from './ui/router.ts';
import { Progress } from './ui/storage.ts';
import { renderGame } from './ui/screens/game.ts';
import { renderHome } from './ui/screens/home.ts';
import { renderSelect } from './ui/screens/select.ts';

initAds(); // アプリ版だけ。下のバナー広告の余白を先に確保する（Web 版は何もしない）
const app = document.querySelector<HTMLElement>('#app')!;
document.body.insertAdjacentHTML('afterbegin', defsHtml());
applyPalette(0);
// 地面の ざらつき: 小さな ノイズを 1 枚 作って CSS で 重ねる（SVG フィルターを 毎回 かけない）
try {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const cx = cv.getContext('2d')!;
  const im = cx.createImageData(96, 96);
  for (let i = 0; i < im.data.length; i += 4) {
    const v = 90 + Math.random() * 60;
    im.data[i] = v;
    im.data[i + 1] = v * 0.9;
    im.data[i + 2] = v * 0.7;
    im.data[i + 3] = Math.random() * 40;
  }
  cx.putImageData(im, 0, 0);
  document.documentElement.style.setProperty('--grain', `url(${cv.toDataURL()})`);
} catch {
  /* ざらつき なしでも 動く */
}
const store = new Progress();
const router = new Router();
let cleanup: (() => void) | null = null;
const go = (r: Parameters<Router['go']>[0]): void => router.go(r);

router.onChange((route) => {
  cleanup?.();
  cleanup = null;
  window.scrollTo(0, 0);
  const deps = { store, go };
  if (route.screen !== 'play') applyPalette(0);
  if (route.screen === 'home') cleanup = renderHome(app, deps);
  else if (route.screen === 'select') cleanup = renderSelect(app, deps);
  else cleanup = renderGame(app, route.levelId, deps);
});
router.start();
