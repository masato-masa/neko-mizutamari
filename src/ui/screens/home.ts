import { WORLDS } from '../../levels.ts';
import { heroHtml, palOf, starSvg } from '../art.ts';
import { iconGear } from '../icons.ts';
import { openDevSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import type { Deps } from '../types.ts';

export function renderHome(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const draw = (): void => {
    const total = store.total();
    const all = WORLDS.reduce((n, w) => n + w.levels.length, 0);
    const starSum = WORLDS.reduce((n, w) => n + w.levels.reduce((m, l) => m + store.stars(l.id), 0), 0);
    // ワールドの 札（8 つ）。進み具合を 輪で 見せる。押すと そのワールドの 続きから
    const tiles = WORLDS.map((w, wi) => {
      const done = w.levels.filter((l) => store.isCleared(l.id)).length;
      const open = store.isUnlocked(w.levels[0]!.id);
      const target = w.levels.find((l) => !store.isCleared(l.id) && store.isUnlocked(l.id)) ?? w.levels[0]!;
      const p = palOf(wi);
      const C = 2 * Math.PI * 13;
      return `<button class="wtile${open ? '' : ' locked'}${done === w.levels.length ? ' full' : ''}" type="button" data-level="${target.id}" style="--wc:${p.dot}" aria-label="${w.id} ${p.name} ${done}/${w.levels.length}"${open ? '' : ' aria-disabled="true"'}>
        <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="13" fill="none" stroke="var(--line)" stroke-width="3.2"/><circle class="arc" cx="16" cy="16" r="13" fill="none" stroke="var(--wc)" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="${((C * done) / w.levels.length).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 16 16)"/></svg>
        <span class="wn">${wi + 1}</span></button>`;
    }).join('');
    root.innerHTML = `
      <div class="app app-home home-screen">
        <div class="home-top">
          <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
        </div>
        <div class="home">
          <div class="home-hero">${heroHtml()}</div>
          <h1 class="home-title">ねこのいろさがし</h1>
          <p class="home-sub">色の エリアごとの 数だけ ねこを さがそう</p>
          <div class="home-buttons">
            <button class="home-btn primary resume-btn" type="button">${total > 0 ? 'つづきから' : 'はじめる'}</button>
            <button class="home-btn select-btn" type="button">ステージをえらぶ</button>
          </div>
          <div class="wtiles" role="group" aria-label="ワールド">${tiles}</div>
          <p class="home-progress"><span>クリア <b>${total}</b> / ${all}</span><span class="hp-stars">${starSvg(true)}<b>${starSum}</b> / ${all * 3}</span></p>
        </div>
        <button class="dev-pill" type="button">テスト用</button>
      </div>`;
  };
  draw();
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    const wt = t.closest<HTMLElement>('.wtile');
    if (t.closest('.resume-btn')) {
      sfx.tap();
      deps.go({ screen: 'play', levelId: store.firstUncleared() });
    } else if (t.closest('.select-btn')) deps.go({ screen: 'select' });
    else if (wt) {
      if (wt.classList.contains('locked')) return;
      sfx.tap();
      deps.go({ screen: 'play', levelId: wt.dataset.level! });
    } else if (t.closest('.settings-btn')) openSettingsSheet();
    else if (t.closest('.dev-pill')) openDevSheet(store, draw);
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
