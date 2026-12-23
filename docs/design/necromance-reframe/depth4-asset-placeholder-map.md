# 深度4「残り火の巡礼」dots素材164対象 組み込み対応表

2026-12-22 採用決定（推薦一覧 `depth4-asset-recommendation-20261222.md` の全164対象）に基づき、プレースホルダ差し替え口へ全164点を組み込み済み。

## 合計内訳（164 / 164 組み込み完了）

| カテゴリ | 対象数 | 加工仕様（寸法・透過） | 組み込み先 | 状態 |
| --- | ---: | --- | --- | --- |
| 地域素材（4地域×24＋深度ボス1） | 97 | ボス `512x640 RGBA`（黒背景透過・下端基準）、戦闘背景 `432x768 RGB`、小景 `512x512 RGB`、紋章 `512x512 RGBA`（黒背景透過）、スキル `256x256 RGBA`（黒背景透過）、すべて WebP | `packages/ui-client/src/necromance/art/registeredRegionArt/NR_{ASH_PILGRIM_ROAD,EMBER_HAMLET,REVERSE_STYX,NAMELESS_GRAVE_HILL}.json`（`create-necromance-region.mjs assets` 経由で登録） | 組み込み完了 |
| 装備アイコン（10種×3レア度、護符分離込み） | 30 | `128x128 RGBA` WebP（黒背景フラッドフィル透過・余白トリミング） | `packages/ui-client/src/necromance/art/depth4EquipmentIconData.ts`（護符3点 `leg:RARE/EPIC/FLOOR_UNIQUE` は `EquipmentIconCatalog.ts` で深度1〜4共通遡及適用） | 組み込み完了 |
| 地図まわり（深度3・4 各11対象） | 22 | 元PNG透過維持 WebP：領地8点 `512px幅 RGBA`（各 `NR_*.json` へ組込）、土台/霧/未踏 `768px幅 RGBA`、出口/道筋 `256px幅 RGBA`、ピン `128x128 RGBA` | 領地8点・地域ピン・霧は `registeredRegionArt/NR_*.json`（深度3・4計8地域）、深度レイヤー14点は `packages/ui-client/src/necromance/art/depth34MapArtData.ts` → `MapArtCatalog.ts` | 組み込み完了（深度ボスピンは `depthBossPinArt(depth)` 経由で提供） |
| 3次職立ち絵（6職×通常/魔神化） | 12 | `480x480 RGB` バイナリ WebP（既存1・2次職 `jobPilot/*.webp` と同寸・同形式） | `packages/ui-client/src/necromance/art/jobPilot/{rift-knight,ghost-general,time-warden,sanctuary,oath-hero,soul-master}-{normal,form}.webp`、`JobProgressionView.ts`、`cycle-presentation.css` | 組み込み完了（深度4終盤チラ見せは実3次職シルエットのまま、深度5解放後は本表示） |
| 魔神化演出（カットイン背景E・残り火の炎A・灰の羽C） | 3 | カットイン背景 `768x432 RGB`、残り火の炎 `512x512 RGBA`（黒背景透過）、灰の羽 `512x342 RGBA`（黒背景透過）、バイナリ WebP | `packages/ui-client/src/necromance/art/demonFormVfx/{cutin-bg,ember-flame,ash-feathers}.webp`、`demonFormVfxCatalog.ts`、`opening.css`（`.nt-stage[data-form="ACTIVE"] .nb-tableau::before/::after` へ接続） | 組み込み完了（発動時フルカットイン遷移アニメは将来演出枠） |

## バイナリ素材ファイル一覧（15ファイル、ブラウザアップロード対象）

- `packages/ui-client/src/necromance/art/jobPilot/rift-knight-normal.webp`
- `packages/ui-client/src/necromance/art/jobPilot/rift-knight-form.webp`
- `packages/ui-client/src/necromance/art/jobPilot/ghost-general-normal.webp`
- `packages/ui-client/src/necromance/art/jobPilot/ghost-general-form.webp`
- `packages/ui-client/src/necromance/art/jobPilot/time-warden-normal.webp`
- `packages/ui-client/src/necromance/art/jobPilot/time-warden-form.webp`
- `packages/ui-client/src/necromance/art/jobPilot/sanctuary-normal.webp`
- `packages/ui-client/src/necromance/art/jobPilot/sanctuary-form.webp`
- `packages/ui-client/src/necromance/art/jobPilot/oath-hero-normal.webp`
- `packages/ui-client/src/necromance/art/jobPilot/oath-hero-form.webp`
- `packages/ui-client/src/necromance/art/jobPilot/soul-master-normal.webp`
- `packages/ui-client/src/necromance/art/jobPilot/soul-master-form.webp`
- `packages/ui-client/src/necromance/art/demonFormVfx/cutin-bg.webp`
- `packages/ui-client/src/necromance/art/demonFormVfx/ember-flame.webp`
- `packages/ui-client/src/necromance/art/demonFormVfx/ash-feathers.webp`

※ 地域素材97点・装備アイコン30点・地図22点は既存深度1〜3と同じく base64 WebP 埋め込み JSON / TS（`registeredRegionArt/NR_*.json`, `depth4EquipmentIconData.ts`, `depth34MapArtData.ts`）として格納。

## 残タスク・補足

- 魔神化演出3点は `data-form="ACTIVE"` 時のバトルステージ背景・炎・灰の羽オーバーレイへ接続済み（`opening.css`）および `demonFormVfxCatalog.ts` でキー公開済み。発動瞬間の専用フル画面カットイン演出シーケンスや粒子アニメーションは未実装（次段の演出実装で `DEMON_FORM_VFX_ASSETS` を参照可能）。
- 地図の深度ボスピン2点（深度3・4）は `depth34MapArtData.ts` と `MapArtCatalog.ts` (`depthBossPinArt(depth)`) に登録済み。現状の地図UIには独立した深度ボスピン専用ノードが存在しないため、必要時に `OpeningView.ts` から呼び出せる状態としている。
- 薪の山（小景B/背景A）と深度3・4地図の区別は決定通り推薦案のまま採用している。
