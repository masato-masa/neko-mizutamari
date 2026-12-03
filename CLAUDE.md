# ねこのみずたまり（neko-mizutamari）

部屋ごとに黒マス（みずたまり）の数が決まる塗りつぶしパズル系（全 40 面・8 ワールド）。仕様・検証は README.md。全アプリ共通の進め方は C:\claude\CLAUDE.md。

- ヘッダー・シート・ホームは shared-ui（`src/styles/shared/`・`src/ui/shared/` は生成物。直接編集しない）。
- 面は `npm run levels` で作る（ワールドごとに `scripts/build-levels.ts <1-8>` → `scripts/lv-w<n>.tmp.json` に候補、`combine` で 40 面を通して選ぶ。設計図は `scripts/plan.ts`、1 候補の作り方は `scripts/attempt.ts` と `scripts/gen-core.ts`）。環境変数は読まない。パラメータを変えたら `npm test`（audit）を必ず流す。
- 論理は `src/logic.ts`（実装 A: 手筋の推論 + 深さ優先）、独立の検算は `scripts/audit.ts`（実装 B: マスを順に決める全探索）。
- タッチ判定は純粋関数 `src/ui/touch.ts`。測定は `scripts/touch-sim.ts`（純粋）と `scripts/touch-audit.mjs`（ブラウザ）。クリアは `scripts/touch-clear.mjs`。
- 保存キーの接頭辞は `mizutamari:`。公開は `npm run deploy`（gh-pages）。dev ポートは 5427。
- 絵は ChatGPT で生成した透明 PNG（`assets-src/` のシート 2 枚）を `npm run art`（`scripts/slice-art.mjs`）で `public/art/` の WebP に切り出して使う（コード製 SVG で絵を描き直さない）。使い方は `src/ui/art.ts`。アイコンは `npm run icons`（`npm run art` のあと）。
- pwa-polish を流すと manifest の maskable アイコンが重複する。流したあと、purpose の無い maskable の行を消す（アイコン画像は `npm run icons` が作る）。
