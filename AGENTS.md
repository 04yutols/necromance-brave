# AGENTS.md - Necromance Brave Coding Agent Instructions (v2.0)

本リポジトリは、2DハクスラコマンドRPG『ネクロマンスブレイブ（Necromance Brave）』および決定論的自律生成エンジン『カーディナル・システム（Cardinal System）』のTypeScriptモノレポである。
Codex・Claude Code・Cursor等のコーディングエージェントは、実装・修正・データ生成を開始する前に必ず本ドキュメントの規約とフェーズ手順を遵守すること。

## 0. 魔界・死霊編成への再設計で使う入口（2026-11-04）

新方式の作業は、[開発・品質改善ロードマップ](docs/design/quality-improvement-roadmap.md)、[カーディナル改修・エージェント実行設計](docs/design/necromance-reframe/cardinal-agent-execution-design.md)、[タスクJSON](docs/design/necromance-reframe/agent-tasks.json)を先に読む。JSONを状態・依存・着手ファイル・検証プロファイルの正本とし、`node docs/design/necromance-reframe/validate-agent-plan.mjs`で計画を検査する。

舞台は魔界。勇者の魂を魔王に結び付けられた存在は主人公だけで、通常編成は主人公とネクロマンスした魔物の死霊。魔界の深淵100層を下り魔王へ至る構成を計画の基準にする。職業、熟練度の配分、編成人数、指揮方式、魔神化の具体的規則、挑戦権の制度は設計タスクで決める。旧仕様や技能定義から未決定を自動補完しない。

ゲームとカーディナルの正本・生成・MCP/CLI・監査を対応するタスクで改修する。新方式でも、エンジン/MCPの契約と検証→ヘッドレス実行→物語の検閲・ベイク→UI接続の順を守る。本書の旧四人・生者スカウト・必須の三段交代等は旧方式の契約として扱い、新方式にそのまま適用しない。関連する仕様・専門スキルの詳細改訂はNB1-01で行う。絵文字・禁止名・数式正本の規約と旧保存の保全は引き継ぐ。

計画の採用はゲーム規則の実装済みを意味しない。旧保存や公開版を維持し、新しい規則と成果物を版で区別して検証する。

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

- `docs/specs/`: 全18仕様書（Markdown）および4大マスタJSONの原本。最初期の設計判断や詳細数式は常に `docs/specs/master_architecture_integration_spec.md` を参照すること。
- `.agents/skills/`: エージェント用専門スキル定義（`cardinal-floor-architect`, `cardinal-story-weaver`, `cardinal-combat-balancer`）。
- `packages/cardinal-engine`: [Layer 3] DOM非依存の純粋数理・プロシージャル生成エンジン（PRNG、音節命名、階層スケーリング、生態系＆ソウル合成、クエスト生成、街経済、剣技変異、戦績/秘匿ユニーク合成）。
- `packages/core-runtime`: [Layer 2 & 4] ヘッドレスで完全動作するCTBタイムライン、4バケットバフ・状態異常計算、前後衛4人ローテーション、仲間自律戦闘AI、街帰還5フェーズバッチ、IndexedDBストア、基本15種と拡張6種の型付きイベントバス。
- `packages/cardinal-mcp`: [Layer 0] コーディングエージェントがカーディナルの数理計算・バリデーション・モンテカルロCTB模擬戦を呼び出すためのMCPサーバー＆CLI。
- `packages/ui-client`: [Layer 1] スマホ縦画面（9:16 / `100dvh` 固定 / 3ゾーン比率 6% : 80% : 14%）のWebクライアントおよびプロシージャル刀身SVG・Paper Doll 4層合成レンダラー。

## 3. 段階的実装プロトコル（4-Phase Implementation Workflow）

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
