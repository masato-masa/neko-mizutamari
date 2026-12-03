import { ALL_LEVELS, WORLDS } from '../../levels.ts';
import { palOf, starSvg } from '../art.ts';
import { iconBack } from '../icons.ts';
import { sfx } from '../sfx.ts';
import type { Deps } from '../types.ts';

const LOCK = '<svg class="lock-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3" fill="currentColor"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';

export function renderSelect(root: HTMLElement, deps: Deps): () => void {
  const { store } = deps;
  const cur = store.firstUncleared();
  const worlds = WORLDS.map((w, wi) => {
    const p = palOf(wi);
    const done = w.levels.filter((l) => store.isCleared(l.id)).length;
    const wstars = w.levels.reduce((n, l) => n + store.stars(l.id), 0);
    const cards = w.levels
      .map((l) => {
        const open = store.isUnlocked(l.id);
        const stars = store.stars(l.id);
        const num = l.id.split('-')[1];
        const isCur = l.id === cur;
        return `<button class="level-card${open ? '' : ' locked'}${stars === 3 ? ' perfect' : ''}${stars > 0 ? ' cleared' : ''}${isCur ? ' current' : ''}" type="button" data-level="${l.id}"${open ? '' : ' aria-disabled="true"'}>
            ${open ? `<span class="level-num">${num}</span>` : `<span class="level-num lk">${LOCK}</span>`}
            <span class="level-stars"${open && stars > 0 ? '' : ' style="visibility:hidden"'}>${[0, 1, 2].map((i) => starSvg(open && i < stars)).join('')}</span>
          </button>`;
      })
      .join('');
    return `<section class="world" style="--wdot:${p.dot};--wedge:${p.edge};--wg:${p.g[0]}">
      <h2 class="world-head"><span class="world-name"><i class="wchip">${wi + 1}</i><span class="wtext">${w.name}</span></span><span class="world-meta"><span class="wpal">${p.name}</span><span class="wcount">${done}/${w.levels.length}</span><span class="world-stars">${starSvg(wstars > 0)}${wstars}</span></span></h2>
      <div class="level-grid">${cards}</div>
    </section>`;
  }).join('');
  root.innerHTML = `
    <div class="app select-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ</h1>
          <div class="header-actions"></div>
        </div>
        <div class="status-bar"><span class="stat"><span class="stat-label">クリア</span><span class="stat-num">${store.total()}</span><span class="stat-label">/ ${ALL_LEVELS.length}</span></span></div>
      </header>
      <div class="worlds">${worlds}</div>
    </div>`;
  root.querySelector('.current')?.scrollIntoView({ block: 'center' });
  const onClick = (ev: Event): void => {
    const t = ev.target as HTMLElement;
    if (t.closest('.back-btn')) deps.go({ screen: 'home' });
    const card = t.closest<HTMLElement>('.level-card');
    if (card && !card.classList.contains('locked')) {
      sfx.tap();
      deps.go({ screen: 'play', levelId: card.dataset.level! });
    }
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}
