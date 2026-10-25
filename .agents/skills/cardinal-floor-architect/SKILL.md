---
name: cardinal-floor-architect
description: 『ネクロマンスブレイブ』の新規階層データ（スポット、モンスター生態系、ソウル結晶、10大マイルストーン、街ショップ、階層ユニーク武具）をカーディナルMCPサーバー経由で設計・生成する際に使用するスキル。
---

# Cardinal Floor Architect Instructions

特定階層（第1層〜第100層）のデータ作成・拡張・修正を行う際は、手作業でHPや攻撃力を当て推量で記述してはならない。必ず以下の手順で `@necromance/cardinal-mcp` のツール群（または `@necromance/cardinal-engine` の純粋関数）を実行すること。

## Step 1: 階層コンテキストとスケーリング基準値の取得
1. リソース `cardinal://floor/{floor}/context-snapshot`（および `references/biome_tiers.md`）を読み取り、その階層が属する環境ブロック（Tier 1〜10）、標準属性、環境ギミックID（`GMK_01`〜`GMK_10`）を確認する。
2. ツール `cardinal_compute_floor_scaling(floorStart: F, floorEnd: F)` を呼び出し、確定した数値基準（`BossHP`, `EnemyATK`, `WeaponBaseATK`, `BaseCol`, `ProfCap`）を取得する。

## Step 2: 物語コンセプトから構造化意図（SemanticFloorIntent）への変換
自然言語による階層コンセプトを解釈し、以下の構造化パラメータへマッピングする：
- 6大スポット名称（`SPOT_01_TOWN` 〜 `SPOT_06_LABYRINTH`）
- 14大種族骨格（`SKEL_WOLF` 〜 `SKEL_DEMON`）からの通常モブ4種・エリート2種・中ボス1種・階層主1種の選定
- サブダンジョンに適用する特殊戦闘ルール（`RULE_A_SEAL_CORE` 〜 `RULE_E_MIRROR_DUEL`）

## Step 3: 生態系・クエスト・ユニーク武具のMCPコンパイル
1. `cardinal_compile_semantic_intent` を実行し、モンスター定義・ソウル結晶・10大マイルストーン（`M01`〜`M10`）のJSONを生成する。
2. `cardinal_generate_unique_weapon` を実行し、周期7（`(F-1)%7`）の武器種に従った階層ユニーク武具と刀身ジオメトリを生成する。
3. ストーリーテキストを追加する場合は、`cardinal-story-weaver` スキルを併用して検閲を通すこと。
