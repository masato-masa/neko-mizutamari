# ねこのいろさがし（neko-mizutamari）

色のエリアごとに決まった数だけ、ねこが隣り合わないように置くパズル（全 100 面・10 ワールド×10 面）。リポジトリ名・URL・保存キー接頭辞 `mizutamari:` は旧名のまま。仕様・検証は README.md。全アプリ共通の進め方は C:\claude\CLAUDE.md。

- ヘッダー・シート・ホームは shared-ui（`src/styles/shared/`・`src/ui/shared/` は生成物。直接編集しない）。
- 面は `npm run levels` で作る（100 面ぶんの候補を面ごと `scripts/build-levels.ts <ワールド>.<面>` で 11 並列に走らせ、`scripts/lv-w*.tmp.json` に候補、`combine` で 100 面を通して選ぶ。ワールドごと `<1-10>` でも走る。設計図は `scripts/plan.ts`、1 候補の作り方は `scripts/attempt.ts` と `scripts/gen-core.ts`）。パラメータを変えたら `npm test`（audit）を必ず流す。
- 論理は `src/logic.ts`（実装 A: 手筋の推論 + 深さ優先）、独立の検算は `scripts/audit.ts`（実装 B: 全探索）。色は `src/colors.ts`（12 色 + 形のしるし、隣り合うエリアの色差 ΔE≥20）。
- 操作は なし→×→ねこ のタップ循環、なぞりは ×。タッチ判定は純粋関数 `src/ui/touch.ts`。測定は `scripts/touch-sim.ts` と `scripts/touch-audit.mjs`、クリアは `scripts/touch-clear.mjs`。
- 保存は `mizutamari:v4` / `mizutamari:save:v4`（v1〜v3 は起動時に消す）。公開は `npm run deploy`（gh-pages）。dev ポートは 5427。
- 絵は ChatGPT 製の透明 PNG（`assets-src/` のシート）を `npm run art` で `public/art/` の WebP に切り出して使う（コード製 SVG で絵を描き直さない）。アイコンは `npm run icons`。
- pwa-polish を流すと manifest の maskable アイコンが重複する。流したあと、purpose の無い maskable の行を消す。
