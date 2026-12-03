import { getLevel, nextLevelId, worldIndexOf } from '../../levels.ts';
import { R, doneRooms, errorsOf, hintFor, isSolved, levelAllow, puzOf, roomProgress, tipFor, type Errs, type Hint } from '../../logic.ts';
import { applyPalette, catArt, palOf, pawCell, puddleCell, roomCat, starSvg } from '../art.ts';
import { iconBack, iconGear, iconHelp, iconHint, iconReset, iconUndo } from '../icons.ts';
import { openHelpSheet, openSettingsSheet } from '../sheets.ts';
import { sfx } from '../sfx.ts';
import { Stroke, type Env } from '../touch.ts';
import type { Deps } from '../types.ts';

const stars = (n: number): string => [0, 1, 2].map((i) => starSvg(i < n, i < n ? '' : 'off').replace('<svg ', `<svg style="--sd:${0.45 + i * 0.28}s" `)).join('');
const reduced = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const MAX_T = 64; // 1 マスの最大（px）
const MIN_T = 22;
const PAD = 3; // 盤の ふちの 余白（px）
const SVGNS = 'http://www.w3.org/2000/svg';
const f1 = (n: number): string => (Math.round(n * 10) / 10).toString();
const HINT = '#ff9d2e';
export function renderGame(root: HTMLElement, levelId: string, deps: Deps): () => void {
  const def = getLevel(levelId);
  if (!def) {
    deps.go({ screen: 'home' });
    return () => {};
  }
  const level = def;
  const { w, h } = level;
  const wi = worldIndexOf(level.id);
  const li = Number(level.id.split('-')[1]) - 1;
  const next = nextLevelId(level.id);
  const noMotion = reduced();
  const P = puzOf(level);
  const allow = levelAllow(wi, li);
  const pal = palOf(wi);
  applyPalette(wi);

  // ---- 状態 ----（0 まだ / 1 かわいた / 2 みず）
  let st = new Int8Array(P.N);
  let undoStack: Uint8Array[] = [];
  let stash: { cur: Uint8Array; undo: Uint8Array[] } | null = null;
  let cleared = false;
  let disposed = false;
  let hintsUsed = 0;
  let curHint: Hint | null = null;
  let hintStage = 1; // 1 = どの あたりか だけ、2 = 答えの マスまで
  let hintTimer = 0;
  let noteTimer = 0;
  let overlayTimer = 0;
  let t = 36;
  const freshP = new Set<number>(); // いま おいた みず（はねる）
  const freshD = new Set<number>(); // いま つけた しるし
  let prevDone: Set<number> | null = null;
  let prevOver: Set<number> = new Set();
  let newlyDone = 0;
  let brush: 1 | 2 = 2;
  let errs: Errs = { cells: new Set(), rooms: new Set() };
  const saved = deps.store.progress(level.id);
  if (saved && saved.s.length === P.N) {
    for (let i = 0; i < P.N; i++) st[i] = Number(saved.s[i]);
    hintsUsed = saved.h;
  }
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number): void => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
  };

  // ---- DOM ----
  root.innerHTML = `
    <div class="app game-screen">
      <header class="header">
        <div class="header-row">
          <div class="header-left"><button class="icon-btn back-btn" type="button" aria-label="もどる">${iconBack()}</button></div>
          <h1 class="title">ステージ ${level.id}</h1>
          <div class="header-actions">
            <button class="icon-btn help-btn" type="button" aria-label="遊びかた">${iconHelp()}</button>
            <button class="icon-btn settings-btn" type="button" aria-label="設定">${iconGear()}</button>
          </div>
        </div>
        <div class="status-bar"><span class="stat prog" aria-label="にわの ようす"></span></div>
      </header>
      <div class="board-wrap"><div class="stage"><svg class="board" xmlns="${SVGNS}" role="img" aria-label="盤。マスを タップして みずたまりを おく。かわいたの しるしは なぞって つけられる"></svg></div><p class="msg" aria-live="polite"></p></div>
      <p class="sr-only" aria-live="polite"></p>
      <footer class="footer tools">
        <div class="mode" role="group" aria-label="おく もの">
          <button class="mode-btn" type="button" data-brush="2" aria-pressed="true"><svg class="mode-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c3.4 4.2 6 7 6 10.2a6 6 0 0 1-12 0c0-3.2 2.6-6 6-10.2z" fill="currentColor"/><path d="M9.2 14a3 3 0 0 0 2.2 2.8" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/></svg>みず</button>
          <button class="mode-btn" type="button" data-brush="1" aria-pressed="false"><svg class="mode-ico" viewBox="0 0 40 40" aria-hidden="true">${pawCell(40, 'currentColor')}</svg>かわいた</button>
        </div>
        <button class="tool undo-btn" type="button" aria-label="ひとつもどす" disabled>${iconUndo()}</button>
        <button class="tool retry-btn" type="button" aria-label="やりなおし">${iconReset()}</button>
        <button class="tool hint-btn" type="button" aria-label="ヒント">${iconHint()}</button>
      </footer>
      <div class="overlay game-message" hidden>
        <div class="sheet message-card">
          <svg class="msg-cat" viewBox="0 0 120 120" aria-hidden="true">${catArt()}</svg>
          <p class="message-title">ぜんぶ できあがった！</p>
          <p class="message-stars"></p>
          <p class="message-trail" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<svg viewBox="0 0 40 40" style="--pd:${0.9 + i * 0.12}s">${pawCell(40, undefined, false, i + 3)}</svg>`).join('')}</p>
          <p class="message-sub"></p>
          <div class="message-buttons">
            <button class="sheet-btn next-btn" type="button">つぎへ</button>
            <button class="sheet-btn quiet again-btn" type="button">もういちど</button>
            <button class="sheet-btn quiet select-btn" type="button">ステージへ</button>
          </div>
        </div>
      </div>
    </div>`;
  const q = <T extends HTMLElement>(sel2: string): T => root.querySelector<T>(sel2)!;
  const wrap = q('.board-wrap');
  const stage = q('.stage');
  const board = root.querySelector<SVGSVGElement>('.board')!;
  const msgEl = q('.msg');
  const srEl = q('.sr-only');
  const undoBtn = q<HTMLButtonElement>('.undo-btn');
  const progEl = q('.prog');
  if (!next) q('.next-btn').setAttribute('hidden', '');

  const mk = (tag: string, attrs: Record<string, string | number>, parent?: Element): SVGElement => {
    const e = document.createElementNS(SVGNS, tag);
    for (const [a, v] of Object.entries(attrs)) e.setAttribute(a, String(v));
    parent?.appendChild(e);
    return e;
  };
  // レイヤー: 地面 → かわいたの しるし → みず → にわの 線 → 猫（数字）→ まちがい → ヒント
  const gBg = mk('g', { class: 'l-bg' }, board);
  const gMark = mk('g', { class: 'l-mark', 'pointer-events': 'none' }, board);
  const gPud = mk('g', { class: 'l-pud', 'pointer-events': 'none' }, board);
  const gLine = mk('g', { class: 'l-line', 'pointer-events': 'none' }, board);
  const gCat = mk('g', { class: 'l-cat', 'pointer-events': 'none' }, board);
  const gErr = mk('g', { class: 'l-err', 'pointer-events': 'none' }, board);
  const gPress = mk('g', { class: 'l-press', 'pointer-events': 'none' }, board);
  const gHint = mk('g', { class: 'l-hint', 'pointer-events': 'none' }, board);
  const gWin = mk('g', { class: 'l-win', 'pointer-events': 'none' }, board);
  const ox = (i: number): number => PAD + (i % w) * t;
  const oy = (i: number): number => PAD + Math.floor(i / w) * t;
  const rad = (): number => Math.max(2, t * 0.1);
  const topLeft = P.rc.map((cs) => cs[0]!); // にわの 左上の マス（猫の 位置）

  // ---- 描く ----
  const drawFloor = (): void => {
    gBg.replaceChildren();
    gLine.replaceChildren();
    const W = w * t + PAD * 2;
    const H = h * t + PAD * 2;
    mk('rect', { x: 0, y: 0, width: W, height: H, rx: 13, fill: 'url(#mz-frame)' }, gBg);
    for (let i = 0; i < P.N; i++) mk('rect', { x: ox(i), y: oy(i), width: t, height: t, fill: pal.g[P.rm[i]! % 3]!, 'data-role': 'cell', 'data-cell': i }, gBg);
    // 同じ にわの 中の 目地（石畳の すきま）
    let d = '';
    for (let i = 0; i < P.N; i++) {
      const r = Math.floor(i / w);
      const c = i % w;
      if (c < w - 1 && P.rm[i] === P.rm[i + 1]) d += `M${ox(i) + t} ${oy(i)}v${t}`;
      if (r < h - 1 && P.rm[i] === P.rm[i + w]) d += `M${ox(i)} ${oy(i) + t}h${t}`;
    }
    mk('path', { d, stroke: pal.joint, 'stroke-width': 1, fill: 'none' }, gLine);
    // にわの さかい: 生け垣（葉の つぶ）か 石垣（積んだ 石）
    let e = '';
    for (let i = 0; i < P.N; i++) {
      const r = Math.floor(i / w);
      const c = i % w;
      if (c < w - 1 && P.rm[i] !== P.rm[i + 1]) e += `M${ox(i) + t} ${oy(i)}v${t}`;
      if (r < h - 1 && P.rm[i] !== P.rm[i + w]) e += `M${ox(i)} ${oy(i) + t}h${t}`;
    }
    const sw = Math.max(3, t * 0.125);
    const hedge = (dd: string, wd: number, fill = 'none'): void => {
      mk('path', { d: dd, transform: 'translate(0 1.2)', stroke: '#2b2a1a', 'stroke-opacity': 0.22, 'stroke-width': wd + 0.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill }, gLine);
      mk('path', { d: dd, stroke: pal.edge, 'stroke-width': wd, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', fill }, gLine);
      if (pal.stone) mk('path', { d: dd, stroke: pal.hi, 'stroke-opacity': 0.75, 'stroke-width': wd * 0.46, 'stroke-linecap': 'butt', 'stroke-dasharray': `${f1(t * 0.3)} ${f1(t * 0.1)}`, fill }, gLine);
      else mk('path', { d: dd, stroke: pal.hi, 'stroke-opacity': 0.9, 'stroke-width': wd * 0.5, 'stroke-linecap': 'round', 'stroke-dasharray': `0.1 ${f1(wd * 0.85)}`, fill }, gLine);
    };
    hedge(e, sw);
    hedge(`M${PAD} ${PAD}h${w * t}v${h * t}h${-w * t}z`, sw * 1.2);
    mk('rect', { x: PAD, y: PAD, width: w * t, height: h * t, fill: 'url(#mz-vig)' }, gLine);
  };
  const drawMarks = (): void => {
    gMark.replaceChildren();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 1) continue;
      const bad = errs.cells.has(i);
      const e = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'dry', 'data-cell': i }, gMark);
      const inner = mk('g', { class: `dry-in${freshD.has(i) ? ' pop' : ''}` }, e);
      let html = '';
      if (bad) html += `<rect x="1.5" y="1.5" width="${t - 3}" height="${t - 3}" rx="${rad()}" fill="#e5484d" fill-opacity="0.14" stroke="#d12f3a" stroke-width="2" />`;
      inner.innerHTML = html + pawCell(t, undefined, bad, i);
    }
    freshD.clear();
  };
  const hasClue = (i: number): boolean => {
    const r = P.rm[i]!;
    return topLeft[r] === i && P.k[r]! >= 0;
  };
  const drawPuddles = (): void => {
    gPud.replaceChildren();
    for (let i = 0; i < P.N; i++) {
      if (st[i] !== 2) continue;
      // 猫（数字）の いる マスでは すこし 小さく ずらして、数字に かぶらない ように
      const shift = hasClue(i) ? ` translate(${f1(t * 0.14)} ${f1(t * 0.16)}) scale(0.8)` : '';
      const grp = mk('g', { transform: `translate(${ox(i)} ${oy(i)})${shift}`, 'data-role': 'puddle', 'data-cell': i }, gPud);
      const bad = errs.cells.has(i);
      const fresh = freshP.has(i);
      grp.innerHTML = `<g class="pc-in${fresh ? ' pop' : ''}${bad ? ' bad' : ''}">${puddleCell(t, bad, i)}</g>` + (fresh && !noMotion ? `<ellipse class="splash" cx="${t / 2}" cy="${t * 0.53}" rx="${t * 0.4}" ry="${t * 0.33}" /><ellipse class="splash s2" cx="${t / 2}" cy="${t * 0.53}" rx="${t * 0.4}" ry="${t * 0.33}" />` : '');
    }
    freshP.clear();
  };
  const drawCats = (): void => {
    gCat.replaceChildren();
    const done = doneRooms(P, st);
    const over = errs.rooms;
    newlyDone = 0;
    for (let r = 0; r < P.nR; r++) {
      const k = P.k[r]!;
      if (k < 0) continue;
      const i = topLeft[r]!;
      const g = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, 'data-role': 'cat', 'data-room': r }, gCat);
      const isOver = over.has(r);
      const isDone = !isOver && done.has(r);
      const justDone = isDone && prevDone !== null && !prevDone.has(r);
      const justOver = isOver && !prevOver.has(r);
      if (justDone) newlyDone++;
      const cls = justDone && !noMotion ? ' ping' : justOver && !noMotion ? ' shake' : '';
      g.innerHTML = `<g class="cat-in${cls}">${roomCat(t, String(k), r, isOver ? 'over' : isDone ? 'done' : 'normal')}</g>`;
    }
    prevDone = new Set([...done].filter((r) => !over.has(r)));
    prevOver = new Set(over);
  };
  const drawErrors = (): void => {
    gErr.replaceChildren();
    for (const i of errs.cells) {
      if (st[i] === 2 || st[i] === 1) continue; // 置いた マスは 色で しめす
      mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: rad(), fill: '#e5484d', 'fill-opacity': 0.14, stroke: '#d12f3a', 'stroke-width': 2.4, class: 'err-in err-ring', 'data-role': 'err', 'data-cell': i }, gErr);
    }
  };
  const clearHint = (): void => {
    window.clearTimeout(hintTimer);
    curHint = null;
    gHint.replaceChildren();
  };
  const ring = (i: number, role: string, dash: boolean, fill: boolean): void => {
    mk('rect', { x: ox(i) + 1.5, y: oy(i) + 1.5, width: t - 3, height: t - 3, rx: rad(), fill: fill ? HINT : 'none', 'fill-opacity': fill ? 0.3 : 0, stroke: HINT, 'stroke-width': 2.8, 'stroke-dasharray': dash ? '6 4' : '0', class: 'hint-ring', 'data-role': role, 'data-cell': i }, gHint);
  };
  const drawHint = (): void => {
    gHint.replaceChildren();
    const hh = curHint;
    if (!hh || hh.kind === 'done') return;
    if (hh.kind === 'mistake') {
      for (const i of hh.cells) ring(i, 'hint-mistake', false, true);
      return;
    }
    for (const i of hh.cells) ring(i, 'hint-why', true, false);
    if (hintStage < 2) return;
    for (const i of hh.black) ring(i, 'hint-black', false, true);
    for (const i of hh.white) {
      ring(i, 'hint-white', false, false);
      const e = mk('g', { transform: `translate(${ox(i)} ${oy(i)})`, class: 'hint-ring', opacity: 0.95 }, gHint);
      e.innerHTML = pawCell(t, HINT);
    }
  };
  const drawProg = (): void => {
    const pr = roomProgress(P, st);
    progEl.classList.toggle('is-done', pr.done === pr.all);
    progEl.innerHTML = `<svg class="prog-ico" viewBox="2 0 62 70" aria-hidden="true">${roomCat(100, '', 1, pr.done === pr.all ? 'done' : 'normal').replace(/<text[\s\S]*<\/text>/, '')}</svg><span class="stat-label">そろった にわ</span><b class="stat-num">${pr.done}</b><span class="stat-label">/ ${pr.all}</span><span class="wname">${pal.name}</span>`;
  };
  const layout = (): void => {
    const aw = wrap.clientWidth - 2 - PAD * 2;
    const ah = wrap.clientHeight - msgEl.offsetHeight - 6 - PAD * 2;
    t = Math.max(MIN_T, Math.min(MAX_T, Math.floor(Math.min(aw / w, ah / h))));
    const W = w * t + PAD * 2;
    const H = h * t + PAD * 2;
    stage.style.width = `${W}px`;
    stage.style.height = `${H}px`;
    board.setAttribute('width', String(W));
    board.setAttribute('height', String(H));
    board.setAttribute('viewBox', `0 0 ${W} ${H}`);
    board.dataset.t = String(t);
    board.dataset.w = String(w);
    board.dataset.h = String(h);
    board.dataset.gx = String(PAD);
    board.dataset.gy = String(PAD);
    drawFloor();
    redraw();
    syncThumb();
  };
  const redraw = (): void => {
    drawMarks();
    drawPuddles();
    drawCats();
    drawErrors();
    drawHint();
    drawProg();
  };

  // ---- 表示 ----
  const baseMsg = (): string => tipFor(wi, li, level.use);
  const setMsg = (text: string, note = false, ms = 0): void => {
    window.clearTimeout(noteTimer);
    msgEl.textContent = text;
    msgEl.classList.toggle('note', note);
    if (ms) noteTimer = window.setTimeout(() => setMsg(baseMsg()), ms);
  };
  const blackOnly = (): Int8Array => Int8Array.from(st, (v) => (v === 2 ? 2 : 0));
  const refresh = (): void => {
    errs = errorsOf(P, st);
    undoBtn.disabled = (undoStack.length === 0 && !stash) || cleared;
    redraw();
  };
  const persist = (): void => {
    if (cleared) return;
    if (st.every((v) => v === 0) && hintsUsed === 0) deps.store.dropSave(level.id);
    else deps.store.setProgress(level.id, { s: Array.from(st).join(''), h: hintsUsed });
  };

  // ---- クリア ----
  /** 猫が 通った 足あと（左下 → 右上へ、左右に ふらつきながら） */
  const drawTrail = (): void => {
    const n = Math.max(8, Math.round((w + h) * 0.9));
    const x0 = PAD + t * 0.5;
    const y0 = PAD + (h - 0.5) * t;
    const x1 = PAD + (w - 0.5) * t;
    const y1 = PAD + t * 0.5;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const ang = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const side = k % 2 ? 1 : -1;
      const cx = x0 + dx * u + (-dy / len) * side * t * 0.2;
      const cy = y0 + dy * u + (dx / len) * side * t * 0.2;
      const g = mk('g', { transform: `translate(${f1(cx - t * 0.5 * 0.6)} ${f1(cy - t * 0.5 * 0.6)}) scale(0.6)`, class: 'trail' }, gWin);
      g.innerHTML = `<g class="trail-paw" style="--pd:${(0.5 + k * 0.1).toFixed(2)}s;color:var(--edge)"><g transform="rotate(${f1(ang)} ${t / 2} ${t / 2})">${pawCell(t, 'currentColor', false, k)}</g></g>`;
    }
  };
  const win = (): void => {
    cleared = true;
    clearHint();
    window.clearTimeout(noteTimer);
    setMsg('');
    const stn = deps.store.record(level.id, hintsUsed);
    refresh();
    board.classList.add('solved');
    root.classList.add('is-cleared');
    let k = 0;
    for (const grp of Array.from(gPud.querySelectorAll<SVGGElement>('.pc-in'))) {
      grp.classList.add('win');
      grp.style.setProperty('--wd', `${(k++ % 8) * 70 + 300}ms`);
    }
    if (!noMotion) {
      k = 0;
      for (const grp of Array.from(gPud.querySelectorAll<SVGGElement>('[data-role=puddle]'))) {
        const i = Number((grp as unknown as HTMLElement).dataset.cell);
        for (let j = 0; j < 2; j++) {
          const e = mk('ellipse', { class: 'win-ring', cx: ox(i) + t / 2, cy: oy(i) + t * 0.53, rx: t * 0.4, ry: t * 0.33 }, gWin);
          (e as unknown as HTMLElement).style.setProperty('--wd', `${300 + (k % 8) * 70 + j * 260}ms`);
        }
        k++;
      }
      drawTrail();
      const W = w * t + PAD * 2;
      const H = h * t + PAD * 2;
      mk('polygon', { class: 'sheen', points: `${PAD},${H} ${PAD + W * 0.12},0 ${PAD + W * 0.3},0 ${PAD + W * 0.18},${H}`, fill: '#fff', 'fill-opacity': 0.5 }, gWin);
    }
    later(() => sfx.clear(), noMotion ? 0 : 400);
    if (!noMotion) {
      for (let i = 0; i < 12; i++) {
        const sp = document.createElement('i');
        sp.className = 'spark';
        sp.style.left = `${6 + Math.random() * 88}%`;
        sp.style.top = `${6 + Math.random() * 88}%`;
        sp.style.animationDelay = `${0.4 + Math.random() * 0.6}s`;
        sp.textContent = '✦';
        stage.appendChild(sp);
      }
      for (let i = 0; i < 10; i++) {
        const dp = document.createElement('i');
        dp.className = 'drip';
        dp.style.left = `${8 + Math.random() * 84}%`;
        dp.style.top = `${30 + Math.random() * 60}%`;
        dp.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 36)}px`);
        dp.style.setProperty('--dy', `${-Math.round(34 + Math.random() * 40)}px`);
        dp.style.setProperty('--dd', `${(0.45 + Math.random() * 0.7).toFixed(2)}s`);
        stage.appendChild(dp);
      }
    }
    srEl.textContent = 'ぜんぶ できあがったよ';
    overlayTimer = window.setTimeout(() => {
      if (disposed) return;
      q('.message-stars').innerHTML = stars(stn);
      q('.message-sub').textContent = hintsUsed ? `ヒント ${hintsUsed} 回` : 'ヒントなし';
      q('.game-message').hidden = false;
    }, noMotion ? 300 : 1500);
  };

  // ---- 書きこみ ----
  const snap = (): void => {
    undoStack.push(Uint8Array.from(st));
    if (undoStack.length > 300) undoStack.shift();
    stash = null;
  };
  const afterEdit = (v: number): void => {
    const eb = errs.cells.size + errs.rooms.size;
    refresh();
    persist();
    if (isSolved(P, blackOnly())) {
      win();
      return;
    }
    if (newlyDone) later(() => sfx.room(), 90);
    if (v === 2) sfx.puddle(st.reduce((a, x) => a + (x === 2 ? 1 : 0), 0));
    else if (v === 1) sfx.dry();
    else sfx.erase();
    const now = errs.cells.size + errs.rooms.size;
    if (now) {
      if (now > eb || !msgEl.classList.contains('note')) {
        setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
        if (now > eb) sfx.wrong();
      }
    } else if (msgEl.classList.contains('note')) setMsg(baseMsg());
  };

  // ---- ポインタ ----（判定は ui/touch.ts。測定は scripts/touch-sim.ts）
  let stroke: Stroke | null = null;
  let downId = -1;
  let snapped = false;
  const env: Env = {
    t: 36,
    w,
    h,
    brush: 2,
    editable: () => !cleared,
    get: (i) => st[i]!,
    set: (i, v) => {
      if (cleared) return;
      if (!snapped) {
        if (curHint) clearHint();
        snap();
        snapped = true;
      }
      if (v === 2 && st[i] !== 2) freshP.add(i);
      if (v === 1 && st[i] !== 1) freshD.add(i);
      st[i] = v;
      afterEdit(v);
    },
  };
  const local = (ev: PointerEvent): [number, number] => {
    const r = board.getBoundingClientRect();
    return [ev.clientX - r.left - PAD, ev.clientY - r.top - PAD];
  };
  // 指の 下の マスを 白く うかせる（なぞると ついてくる。レイアウトは 動かさない）
  let pressEl: SVGElement | null = null;
  const showPress = (x: number, y: number): void => {
    const c = Math.floor(x / t);
    const r = Math.floor(y / t);
    if (c < 0 || r < 0 || c >= w || r >= h) {
      hidePress();
      return;
    }
    const i = r * w + c;
    if (!pressEl) pressEl = mk('rect', { class: 'press' }, gPress);
    pressEl.setAttribute('x', String(ox(i) + 2));
    pressEl.setAttribute('y', String(oy(i) + 2));
    pressEl.setAttribute('width', String(t - 4));
    pressEl.setAttribute('height', String(t - 4));
    pressEl.setAttribute('rx', String(rad()));
  };
  const hidePress = (): void => {
    pressEl?.remove();
    pressEl = null;
  };
  const onDown = (ev: PointerEvent): void => {
    if (cleared || stroke || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    ev.preventDefault();
    env.t = t;
    env.brush = brush;
    const [x, y] = local(ev);
    snapped = false;
    stroke = new Stroke(env, x, y);
    showPress(x, y);
    downId = ev.pointerId;
    try {
      board.setPointerCapture(ev.pointerId);
    } catch {
      /* 無視 */
    }
  };
  const onMove = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId || cleared) return;
    const evs = typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [];
    for (const e2 of evs.length ? evs : [ev]) {
      const [x, y] = local(e2);
      d.move(x, y);
    }
    {
      const [px, py] = local(ev);
      showPress(px, py);
    }
  };
  const onUp = (ev: PointerEvent): void => {
    const d = stroke;
    if (!d || ev.pointerId !== downId) return;
    stroke = null;
    hidePress();
    const [x, y] = local(ev);
    const i = cleared ? -1 : d.up(x, y);
    if (i < 0) return;
    if (curHint) clearHint();
    snap();
    st[i] = st[i] === brush ? 0 : brush;
    if (st[i] === 2) freshP.add(i);
    else if (st[i] === 1) freshD.add(i);
    afterEdit(st[i]!);
  };
  const onCancel = (ev: PointerEvent): void => {
    if (stroke && ev.pointerId === downId) {
      stroke = null;
      hidePress();
    }
  };

  const restore = (s2: Uint8Array): void => {
    st = Int8Array.from(s2);
    refresh();
    persist();
    if (errs.cells.size || errs.rooms.size) setMsg('ルールに あわない ところが あるよ（赤い ところ）', true);
    else setMsg(baseMsg());
  };
  const undo = (): void => {
    if (cleared) return;
    clearHint();
    if (undoStack.length) restore(undoStack.pop()!);
    else if (stash) {
      const sh = stash;
      undoStack = sh.undo;
      stash = null;
      restore(sh.cur);
    } else return;
    sfx.back();
  };
  const retry = (): void => {
    if (cleared) return;
    clearHint();
    if (st.every((v) => v === 0)) return;
    stash = { cur: Uint8Array.from(st), undo: undoStack };
    undoStack = [];
    sfx.back();
    restore(new Uint8Array(P.N));
  };
  const armHint = (): void => {
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      clearHint();
      setMsg(baseMsg());
    }, 12000);
  };
  // 1 段目で 教える 範囲（行・列の 番号）。答えの マスは 言わない
  const rangeText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const rows = new Set<number>();
    const cols = new Set<number>();
    for (const i of hh.cells) {
      rows.add(Math.floor(i / w) + 1);
      cols.add((i % w) + 1);
    }
    if (!rows.size || (rows.size > 2 && cols.size > 2)) return 'だいだいの わの あたり';
    const parts = rows.size <= cols.size ? [...rows].sort((a, b) => a - b).map((r) => `${r} 行目`) : [...cols].sort((a, b) => a - b).map((c) => `${c} 列目`);
    return parts.join('と ');
  };
  // 1 段目の ことば（手筋ごと）。答えの マスは 言わない
  const lookText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const r0 = rangeText(hh);
    const rg = r0.startsWith('だいだい') ? r0 : `${r0}（だいだいの わ）`;
    switch (hh.rule) {
      case R.COUNT:
        return `${rg}の にわの 数を 見てみよう`;
      case R.ADJ:
        return `${rg}の みずたまりの まわりを 見てみよう`;
      case R.CAP:
        return `${rg}の にわに 数ぶんの みずは 入りきるかな`;
      case R.DEAD:
        return `${rg}の かわいた 道の 出口を 見てみよう`;
      case R.CONN:
        return `${rg}を みずに したら 道が とぎれないかな`;
      case R.LINE:
        return `${rg}の まっすぐな 道は にわを いくつ つらぬくかな`;
      case R.POS:
        return `${rg}の にわの みずの ならべかたを ぜんぶ しらべてみよう`;
      case R.TRY:
        return 'だいだいの わの マスを みずと かんがえて 進めると どうなるかな';
      case R.CASE:
        return `${rg}の 2 つの 場所の どちらが みずでも 同じに きまる マスは ないかな`;
      default:
        return `${rg}を 見てみよう`;
    }
  };
  const cellName = (i: number): string => `${Math.floor(i / w) + 1} 行 ${(i % w) + 1} 列`;
  const listCells = (a: number[]): string => (a.length <= 3 ? a.map(cellName).join('・') : `${a.length} マス`);
  // 2 段目 = 答え（みず・かわいたの マス）。ヒントの 数には 数えない
  const answerText = (hh: Extract<Hint, { kind: 'move' }>): string => {
    const parts: string[] = [];
    if (hh.black.length) parts.push(`${listCells(hh.black)}は みずたまり`);
    if (hh.white.length) parts.push(`${listCells(hh.white)}は かわいた`);
    return hh.rule < 0 ? hh.text : `${parts.join('、')} ― ${hh.name}`;
  };
  // ヒントは 2 段。1 回目 = 手筋の 名前と 見る 範囲、もう 1 回 おすと 答えの マスと わけ。2 段目は ヒントの 数に 数えない（★に ひびかない）。
  const doHint = (): void => {
    if (cleared) return;
    if (curHint && curHint.kind === 'move' && hintStage === 1) {
      hintStage = 2;
      sfx.hint();
      setMsg(answerText(curHint), true);
      drawHint();
      armHint();
      return;
    }
    clearHint();
    const hh = hintFor(P, st, level.sol, allow);
    if (hh.kind === 'done') return;
    sfx.hint();
    hintsUsed++;
    curHint = hh;
    hintStage = hh.kind === 'move' && hh.rule >= 0 && hh.cells.length ? 1 : 2;
    if (hh.kind === 'move') setMsg(hintStage === 1 ? `手筋「${hh.name}」― ${lookText(hh)}。もう 一度で 答え（★は そのまま）` : answerText(hh), true);
    else setMsg(hh.text, true);
    drawHint();
    persist();
    armHint();
  };

  // もどすを おしつづけると 連続で もどる
  let holdTimer = 0;
  let holdRepeat = false;
  const stopHold = (): void => {
    window.clearTimeout(holdTimer);
    window.clearInterval(holdTimer);
  };
  const onHoldDown = (ev: PointerEvent): void => {
    if (!(ev.target as HTMLElement).closest('.undo-btn') || undoBtn.disabled) return;
    holdRepeat = false;
    stopHold();
    holdTimer = window.setTimeout(() => {
      holdRepeat = true;
      undo();
      holdTimer = window.setInterval(() => {
        if (undoBtn.disabled) stopHold();
        else undo();
      }, 110);
    }, 420);
  };

  const syncThumb = (): void => {
    const m = q('.mode');
    const cur = m.querySelector<HTMLElement>('.mode-btn[aria-pressed=true]');
    if (!cur) return;
    m.style.setProperty('--mx', `${cur.offsetLeft - 3}px`);
    m.style.setProperty('--mw', `${cur.offsetWidth}px`);
  };
  const setBrush = (b: 1 | 2): void => {
    brush = b;
    env.brush = b;
    root.querySelectorAll<HTMLElement>('.mode-btn').forEach((e) => e.setAttribute('aria-pressed', String(Number(e.dataset.brush) === b)));
    syncThumb();
  };
  const onClick = (ev: Event): void => {
    const el = ev.target as HTMLElement;
    if (el.closest('.undo-btn') && holdRepeat) {
      holdRepeat = false;
      return;
    }
    const mb = el.closest<HTMLElement>('.mode-btn');
    if (mb) {
      const nb = Number(mb.dataset.brush) === 1 ? 1 : 2;
      if (nb !== brush) sfx.tap();
      setBrush(nb);
    }
    else if (el.closest('.back-btn')) deps.go({ screen: 'select' });
    else if (el.closest('.help-btn')) openHelpSheet(wi >= 4);
    else if (el.closest('.settings-btn')) openSettingsSheet();
    else if (el.closest('.undo-btn')) undo();
    else if (el.closest('.retry-btn')) retry();
    else if (el.closest('.hint-btn')) doHint();
    else if (el.closest('.next-btn') && next) deps.go({ screen: 'play', levelId: next });
    else if (el.closest('.again-btn')) deps.go({ screen: 'play', levelId: level.id });
    else if (el.closest('.select-btn')) deps.go({ screen: 'select' });
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (document.querySelector('.overlay:not([hidden]):not(.game-message)') || ev.ctrlKey || ev.metaKey) return;
    if (ev.key === 'z') undo();
    else if (ev.key === 'x') setBrush(brush === 2 ? 1 : 2);
  };

  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);
  root.addEventListener('click', onClick);
  root.addEventListener('pointerdown', onHoldDown);
  root.addEventListener('pointerup', stopHold);
  root.addEventListener('pointercancel', stopHold);
  document.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => layout());
  ro.observe(wrap);
  layout();
  errs = errorsOf(P, st);
  refresh();
  setMsg(baseMsg());

  return () => {
    disposed = true;
    stopHold();
    window.clearTimeout(hintTimer);
    window.clearTimeout(noteTimer);
    window.clearTimeout(overlayTimer);
    for (const id of timers) window.clearTimeout(id);
    ro.disconnect();
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('click', onClick);
    root.removeEventListener('pointerdown', onHoldDown);
    root.removeEventListener('pointerup', stopHold);
    root.removeEventListener('pointercancel', stopHold);
  };
}
