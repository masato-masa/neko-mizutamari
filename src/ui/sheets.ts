// 遊びかた・設定・開発者メニュー。素の DOM で、開くときに作って body に足し、閉じるときに外す。
import { demoSvg, pieceSvg } from './art.ts';
import { isOn, setOn, sfx } from './sfx.ts';
import type { Progress } from './storage.ts';

function openSheet(body: string, wire?: (root: HTMLElement, close: () => void) => void): void {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `<div class="sheet">${body}</div>`;
  document.body.appendChild(overlay);
  let closing = false;
  const close = (): void => {
    if (closing) return;
    closing = true;
    document.removeEventListener('keydown', onKey);
    // 閉じる 間は クリックを 吸わせない（pointer-events: none）
    overlay.classList.add('closing');
    window.setTimeout(() => overlay.remove(), 170);
  };
  const onKey = (ev: KeyboardEvent): void => {
    if (ev.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t === overlay || t.closest('.sheet-close')) close();
  });
  wire?.(overlay, close);
}

export function openHelpSheet(): void {
  const cell = (svg: string, name: string, how: string): string => `<div class="lg-cell"><span class="lg-pic">${svg}</span><span class="lg-name">${name}</span><span class="lg-how">${how}</span></div>`;
  const items = [cell(pieceSvg('area'), '色の エリア', '数は 盤の 上の 一覧'), cell(pieceSvg('x'), '×', 'ねこは いない'), cell(pieceSvg('cat'), 'ねこ', 'ここに いる')];
  openSheet(
    `<h2 class="sheet-title">遊びかた</h2>
     <ul class="help-list">
       <li>盤は <b>色</b>で 分かれた エリア。エリアごとの <b>ねこの 数</b>は、盤の 上の 一覧に のっているよ。</li>
       <li>ねこは <b>まわりの 8 マス</b>（ななめも）で <b>となりあわない</b>。</li>
       <li><b>タップ</b>で ×（いない）→ ねこ → もどす。<b>なぞる</b>と × を まとめて つけられる。</li>
       <li>ぜんぶの エリアの 数が ぴったり なら クリア。</li>
     </ul>
     ${demoSvg()}
     <div class="lg-grid" style="grid-template-columns:repeat(3, minmax(0, 1fr))">${items.join('')}</div>
     <button class="sheet-btn sheet-close" type="button">とじる</button>`,
  );
}

export function openSettingsSheet(): void {
  openSheet(
    `<h2 class="sheet-title">設定</h2>
     <div class="sheet-row static">
       <span>効果音</span>
       <button class="switch mute-toggle" type="button" role="switch" aria-checked="${isOn()}" aria-label="効果音の入切"></button>
     </div>
     <button class="sheet-btn sheet-close" type="button">とじる</button>`,
    (root) => {
      const t = root.querySelector<HTMLButtonElement>('.mute-toggle')!;
      t.addEventListener('click', () => {
        const next = !isOn();
        setOn(next);
        if (next) sfx.tap();
        t.setAttribute('aria-checked', String(next));
      });
    },
  );
}

export function openDevSheet(store: Progress, refresh: () => void): void {
  openSheet(
    `<h2 class="sheet-title">テストツール</h2>
     <p class="dev-note">本番では使わない、動作確認用のボタンです。</p>
     <button class="sheet-row unlock-all" type="button">全ステージ開放</button>
     <button class="sheet-row danger clear-all" type="button">きろくを ぜんぶ けす</button>
     <p class="dev-status"></p>
     <button class="sheet-link sheet-close" type="button">とじる</button>`,
    (root) => {
      const status = root.querySelector<HTMLElement>('.dev-status')!;
      root.querySelector('.unlock-all')!.addEventListener('click', () => {
        store.unlockAll();
        status.textContent = '全ステージを開放しました。';
        refresh();
      });
      root.querySelector('.clear-all')!.addEventListener('click', () => {
        if (!window.confirm('きろくを ぜんぶ けしますか？')) return;
        store.clear();
        status.textContent = 'きろくを消しました。';
        refresh();
      });
    },
  );
}
