---
name: cardinal-area-board
description: 魔界の各エリアの区画タイル盤面を設計・検証・実装・試遊する際に使用する。版付きの盤面定義とカーディナル検証契約を参照し、経路・分岐・報酬・正規CTB戦闘・保存互換を揃える。
---

# Cardinal Area Board Authoring Skill

本スキルは、深度・地域配下の各エリアで使う区画タイル盤面を、手設計・生成候補のいずれでも同じカーディナル契約で制作・検証するための手順を定める。

## 0. 前提と参照正本

- 数値基準を本スキルへ写さない。探索マス数・分岐数・目的別ルート長・素通り制限などの基準値は常にエンジン正本 [NecromanceAreaBoardRules.ts](../../../packages/cardinal-engine/src/execution/NecromanceAreaBoardRules.ts) の `NECROMANCE_STANDARD_AREA_BOARD_STANDARDS`、または実行MCPリソース `cardinal://necromance-execution/v1/area-board-contract` から取得する。
- 現行の `SemanticFloorIntent` は旧6スポット互換用であり、新方式の区画タイル盤面へ流用しない。
- 新規のソース・仕様・スキルファイルは必ず [出所レジストリ](../../../docs/specs/necromance_provenance_registry.json) へ登録してからビルド・検証する。
- 絵文字および特定アニメ固有名詞を使用しない。

## 1. エリアの目的と役割を決める

盤面を並べる前に、次を文章で固定する。

1. **初回探索の判断**: 未踏タイルが「？」のままの状態で、序盤・中盤・最奥手前にどのような選択（回収して帰還、危険を越えて奥へ、回復で立て直す等）を置くか。
2. **再訪の目的の違い**: 1回の出撃では開拓しきれない構造にし、強化素材回収、携行薬回収、ボス攻略、任意依頼などの出撃目的ごとに異なる進路を選べるようにする。
3. **区画ごとの役割**: 入口 (`ENTRY`)、帰還 (`EXIT`)、ボス (`BOSS`)、任意依頼 (`REQUEST`)、通常探索 (`EXPLORATION`) を分け、報酬 (`SUPPLIES`)・戦闘 (`BATTLE`)・回復 (`RECOVERY`)・会話 (`TALK`)・調査 (`RECORD`) の配置意図を先に決める。入口・出口の増設、同じ結果に通じる分岐、素通り区画の連続は拡張として扱わない。
4. **難易度と報酬の比較**: 敵能力値は必ず正規の深度計算 (`NecromanceExecutionRules.encounter`) と版付き補正を用い、手前の安全回収と戦闘を越える見返りを他エリアと照合する。固定の行動回数上限や発見締切は設けない。

## 2. 版付きの盤面定義 (`AreaBoardDefinition`) を作成する

`AreaBoardDefinition` 契約に従い、以下を明示する。

- `areaId`, `boardVersion`, `label`, `depth`, `entrySiteId`, `requiresFact`, `requiredClues`
- 各タイルの `id`, `label`, `role`, `siteId`, `row`, `x` (0..100), `next`, `unlockCondition`, `grantsClue`, `grantsKey`, `requiredBattle`, `event`
- 遭遇参照 (`encounters`) および補給報酬参照 (`rewardRef`)
- 既存の保存が再生する旧盤面定義は差し替えず、新しい `boardVersion` として追加する。拠点での切り替えと、出撃イベントへの `boardVersion` 記録によって再生時に盤面を一意に復元できるようにする。

## 3. カーディナル検証を実行する (MCP / CLI)

エンジンと同一の検証関数 `validateNecromanceAreaBoard` を、実行MCPまたはCLIから呼び出す。

```sh
# 現行基準と登録済み盤面契約を確認
node packages/cardinal-mcp/dist/execution/index.js --resource cardinal://necromance-execution/v1/area-board-contract

# 新規・改訂盤面を通常エリア基準 (STANDARD_AREA) で検証
node packages/cardinal-mcp/dist/execution/index.js --call cardinal_validate_necromance_area_board '{"apiVersion":"1.0.0","profile":"STANDARD_AREA","board":{...}}'

# 既存保存の互換盤面を構造整合 (LEGACY_COMPAT) で検証
node packages/cardinal-mcp/dist/execution/index.js --call cardinal_validate_necromance_area_board '{"apiVersion":"1.0.0","profile":"LEGACY_COMPAT","board":{...}}'
```

検証結果で以下を必ず確認する。

- `valid === true` (通常エリア基準) であり、重複ID・未定義隣接・孤立・進行不能・鍵/手掛かり自己ロック・帰還不能分岐・必要戦闘の迂回・素通り連続がないこと。
- `counts` で総タイル数、探索マス数、依頼限定マス数が分離して集計されていること。
- `routes` で素材回収・携行薬・ボス攻略の各進路長と `distinctBranchCount`、`maxExplorationTilesInSingleSortie` が基準を満たし、両立しない依頼・開通状態が単一出撃へ合算されていないこと。

## 4. Runtime・CTB・保存互換を確認する

1. 戦闘は正規CTBへ接続し、敵HP・攻撃力は正規の深度計算と版付き補正で算出されることをテストで確認する。
2. 既存保存（旧版での未出発・探索途中・突破済み、およびキャンペーン版切替後の保存）が `decodeNecromanceSave` で完全再生でき、拠点帰還後に新盤面へ移行しても既踏区画・突破・所持品・依頼・後続進行が保持されることを確認する。

## 5. スマホ縦画面での表示・操作確認と出所同期

1. スマホ縦画面幅（例: 390×844）で、現在地・次に進める区画・帰還・最奥の縁・未踏の「？」・再訪時の地名と種類が重なりなく判別できることを確認する。
2. 初回と再訪のプレイ感、操作の迷いと戦闘時間を分けて確認する。マス数や自動テストの合格だけで楽しさや実機評価の完了を主張しない。
3. 出所レジストリとビルドを同期・検査する。

```sh
node scripts/sync-necromance-provenance.mjs --preflight
npm run build
node scripts/sync-necromance-provenance.mjs --check
```

