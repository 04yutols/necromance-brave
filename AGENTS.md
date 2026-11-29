> 現在の着手入口（2026-11-14）は [CURRENT_WORK.md](CURRENT_WORK.md)。最新の優先作業は[全画面・ゲーム体験の刷新](docs/design/necromance-reframe/ui-renewal-roadmap.md)、状態・依存・次の行動の正本は[UR JSON](docs/design/necromance-reframe/ui-renewal-tasks.json)。ユーザーの最新指示により、スマホ縦画面を保持しつつ、既存の5タブ・3ゾーン固定比率6:80:14を新UIの必須条件にしない。旧配置を前提にせず、全体設計・完成見本・操作試作と人手評価から実装へ進む。ゲーム規則・保存・既存素材を保持する。GCは機能修復履歴・回帰基準、NBは全体工程の正本として保持し、旧UIトラッカーの完了を現行品質へ代用しない。

> NB3-03で[正規物語パックと表示契約](docs/specs/necromance_story_runtime_spec.md)を追加した。最新実行版は`NB-NARRATIVE-1.0.0`/保存schema 1.2.0で、旧5版の再生とNB2監査の既定版を保持する。登録済み序盤22場面の検閲/16変数/正式ベイクと、本人観測・表示/既読/途中再開を分離する。`npm run verify:necromance:story -- --output dist/necromance-verification/story-UNIQUE`で48正常経路×表示3方式を監査する。全12章＋EX、世界、UI/自然進行/実機の合格へ推測しない。

# AGENTS.md - Necromance Brave Coding Agent Instructions (v2.1)

本リポジトリは、2DハクスラコマンドRPG『ネクロマンスブレイブ（Necromance Brave）』および決定論的自律生成エンジン『カーディナル・システム（Cardinal System）』のTypeScriptモノレポである。
Codex・Claude Code・Cursor等のコーディングエージェントは、実装・修正・データ生成を開始する前に必ず本ドキュメントの規約とフェーズ手順を遵守すること。

## 0. 新方式の正本と着手入口（2026-11-05）

新方式は[魔界・死霊方式の規則正本](docs/specs/necromance_rules_authority_spec.md)（文書契約版 `NB-RULES-DESIGN-1.12.0`）を読む。[旧契約の棚卸し](docs/specs/necromance_legacy_contract_inventory.md)で旧仕様・技能・マスタの適用先を確認する。文書契約版を実行用`rulesetVersion`へ代入しない。NB1-02の基礎計算版で型・Rules・生成とMCP検証、[NB1-05制作API](docs/specs/necromance_mcp_api_spec.md)で対応機能・編成定義/能力計算・版付きリソースと旧互換の分岐を実装した。[NB1-06制作パイプライン](docs/specs/necromance_authoring_pipeline_spec.md)は章/事件/知識/勢力の定義と静的検閲・ベイク、基礎18能力の表示名を扱う。[NB1-07出所契約](docs/specs/necromance_provenance_spec.md)で正本/本番ソースを明示登録し、未登録や古い生成コピーを拒否する。新規ソース・正本はレジストリへ登録してからビルドする。[NB1-08検証入口](docs/specs/necromance_verification_spec.md)で用途別実行とNB1ゲートを使う。gameゲートと後続の実戦/到達/実機は未対応・未実施と明示する。制作パックを通常保存や正規ゲーム用物語パックと扱わない。NB2で[ヘッドレス実行契約](docs/specs/necromance_execution_spec.md)と[独立実行API](docs/specs/necromance_execution_api_spec.md)を追加した。最新実行版は明示レジストリの`NB-OPENING-1.0.0`で、旧4実行版の再生を保持する。NB2監査の既定版は`NB-AUDIT-1.0.0`を維持する。[NB3-02序盤Runtime](docs/specs/necromance_opening_runtime_spec.md)は通常開始からの経路/調査/獲得/本人事件/知識/帰還と保存schema 1.1.0を扱う。正式な本文の検閲/ベイクはNB3-03。`npm run verify:necromance:opening -- --output dist/necromance-verification/opening-UNIQUE`で新しい証跡へ検証する。獲得/成長/編成/指揮CTB/一形態/保存codecを小区間のRuntimeで実行する。監査専用の習得/育成/深度は通常保存へ入れず、魔神化の物語習得・正式パックの到達、世界Runtime、UI/自然進行/実機/IndexedDB実ブラウザーは未実装または未実証。`npm run verify:necromance:nb2 -- --output dist/necromance-verification/nb2-UNIQUE`で新しい証跡へ検証し、gameゲートを推測で合格にしない。

[開発・品質改善ロードマップ](docs/design/quality-improvement-roadmap.md)、[実行設計](docs/design/necromance-reframe/cardinal-agent-execution-design.md)、[タスクJSON](docs/design/necromance-reframe/agent-tasks.json)を読む。JSONを状態・依存・着手ファイル・検証プロファイルの正本とし、`node docs/design/necromance-reframe/validate-agent-plan.mjs`で検査する。NB0の設計は採用済みであり、旧文書の未決定から再比較しない。

主人公自身が闇の力を持つ魔族の勇者かつネクロマンサー。勇者本人の魂は魔王の施術で主人公の魂へ結ばれ、意志を持つ親友として同居するが、指揮・服従・通常召喚・素材の対象ではない。通常編成は主人公＋魔物の死霊0〜3体、所持12体。旧最大2体より3枠改訂を優先する。勇者成長は本人の身体/通常行動へ、死霊術成長は死霊の種/個体育成の基礎へ連結補正として一度だけ作用する。

主人公手番停止CTB、方針＋自律、本人の行動に任意指示1件、未実行予約は全体1件。新方式へ旧生者三人・固定前後衛・必須三段交代・使用回数型武器/技熟練・巨塔ロア・前景実時間を適用しない。魔神化は本人の一形態、世界時間は確定行動とCTB経過から進む。具体則は新正本とそこから参照する採用資料に従う。

ゲームとカーディナルの正本・生成・MCP/CLI・Runtime・保存・表示・監査を同じ契約で追う。タスク依存に沿ってエンジン/MCPの契約と検証→ヘッドレス実行→物語の検閲・ベイク→UI接続の順を守る。旧保存・公開版・原本・既存証跡を保全し、新方式の設計採用と実装実証を区別する。

## 1. 絶対遵守のガバナンス規約（Strict Governance Rules）

1. **絵文字の完全禁止（Zero Emojis Policy）**:
   - ソースコード、UIテンプレート、JSONマスタ、ログ文字列、コメント、コミットメッセージのすべてにおいて、Unicode絵文字の使用を一切禁止する。
   - アイコン表現が必要な箇所はすべてベクターSVG（`ProceduralWeaponAndPaperDollRenderer` 等）またはCSS図形で描画すること。
2. **特定アニメ固有名詞の完全排除（Zero Canonical Anime Names Policy）**:
   - 特定のアニメ固有キャラクター名・固有技名は一切使用しないこと。
   - キャラクター名は必ず `@necromance/cardinal-engine` の `SyllableNameGenerator`（3層音節文法2,688通り＋ゲーマータグ25%）またはロール呼称（`DPS`, `TANK`, `HEAL`）および標準プレースホルダー（`{player_name}`, `{ally_dps}`, `{ally_tank}`, `{ally_heal}`）を使用すること。
3. **数式の勝手な近似・ハードコード禁止**:
   - ボスHP、敵ATK、武器基準値、熟練度上限、3層/5層武器寿命クロスオーバーは、必ず `@necromance/cardinal-engine` の `CardinalFloorScaler` または `@necromance/cardinal-mcp` のツール群を呼び出して算出すること。

## 2. モノレポ構成とパッケージ責務

- `docs/specs/`: 仕様書・追補（Markdown）および4大マスタJSONの原本。新方式は上記の規則正本、旧方式の設計判断は `docs/specs/master_architecture_integration_spec.md`、実行数式と同期はSPEC-01を参照すること。
- `.agents/skills/`: エージェント用専門スキル定義（`cardinal-floor-architect`, `cardinal-story-weaver`, `cardinal-combat-balancer`）。
- `packages/cardinal-engine`: [Layer 3] DOM非依存の純粋数理・プロシージャル生成エンジン（PRNG、音節命名、階層スケーリング、生態系＆ソウル合成、クエスト生成、街経済、剣技変異、戦績/秘匿ユニーク合成）。
- `packages/core-runtime`: [Layer 2 & 4] ヘッドレスで完全動作するCTBタイムライン、4バケットバフ・状態異常計算、旧前後衛4人ローテーション、旧仲間自律戦闘AI、街帰還5フェーズバッチ、IndexedDBストア、基本15種と拡張6種の型付きイベントバス。
- `packages/cardinal-mcp`: [Layer 0] コーディングエージェントがカーディナルの数理計算・バリデーション・モンテカルロCTB模擬戦を呼び出すためのMCPサーバー＆CLI。
- `packages/ui-client`: [Layer 1] スマホ縦画面（9:16 / `100dvh` 固定 / 3ゾーン比率 6% : 80% : 14%）のWebクライアントおよびプロシージャル刀身SVG・Paper Doll 4層合成レンダラー。

## 3. 旧方式の実装プロトコル（互換性保守用）

以下は旧個人攻略/旧競争世界の契約であり、新方式の完了条件ではない。新方式はタスクJSONの依存・検証プロファイルと新正本を使用する。旧勝率や旧四人の成功を主人公＋死霊3体の検証へ流用しない。

### Phase 1: `@necromance/cardinal-engine` ＆ `@necromance/cardinal-mcp` の完成と検証
1. `packages/cardinal-engine` の残りのジェネレータ（生態系、クエスト、街経済、DAGノード、ハイブリッドテキスト）を `docs/specs/` に従って実装する。
2. `packages/cardinal-mcp` をビルドし、第1層〜第100層の武器論理寿命（3層交代・5層交代）と名前生成ブラックリスト検証テストを通過させる。

### Phase 2: `@necromance/core-runtime`（ヘッドレス戦闘・探索・街バッチ）の完成と検証
1. `packages/core-runtime` にCTBタイムライン、パリィ、1〜3段チェインスイッチ、6大状態異常（大出血・氷砕き）、仲間投薬AI、街帰還5フェーズバッチを実装する。
2. UIを接続する前に、ヘッドレスのモンテカルロCTB模擬戦（1,000試行）を実行し、エラーゼロで完走することを検証する。

### Phase 3: Tier 1（第1層〜第10層）ストーリーパックの生成と検閲ベイク
1. `.agents/skills/cardinal-story-weaver/SKILL.md` の手順に従い、第1層〜第10層の5大ナラティブ・アンカー（`ANC_01`〜`ANC_05`）、情報屋の噂、黒鉄新聞記事を執筆する。
2. `cardinal_validate_narrative_and_script` で絵文字ゼロ・禁止語ゼロ・16変数整合を検証し、マニフェストJSONとしてベイクする。

### Phase 4: `@necromance/ui-client`（9:16 モバイルUI ＆ プロシージャルSVG描画）の構築
1. 9:16 縦画面3ゾーン固定レイアウト（Header 6% / Stage 80% / Thumb Console 14%）に従い、全5画面（登録・酒場スカウト、ワールドマップ、ダンジョン探索、CTBバトル、主街＆ソウルラボ）を実装し、`GlobalEventBus` と接続する。
