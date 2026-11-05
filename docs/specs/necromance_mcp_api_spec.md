# NB1-05 新方式MCP・CLI・リソース契約

制定日: 2026-11-05。制作API版 `apiVersion: 1.0.0`。[公開マニフェスト](necromance_mcp_manifest.json)を新しい3ツールの入出力schema・対応機能・リソース経路の正本とする。[基礎計算版](necromance_foundation_spec.md)の2ツールと合わせて新方式は5ツール、旧互換10ツールを別の名前のまま維持する。ゲーム実行用rulesetVersionは未発行でnull。

## 対応する操作

| ツール | 入力・結果 | 実装の境界 |
| --- | --- | --- |
| cardinal_get_necromance_contract | apiVersion → 対応機能、参照URI、旧互換ツール名、出所 | 戦闘/形態遷移/獲得/保存/世界/物語ベイク/正式技名は未対応と返す |
| cardinal_validate_necromance_combat_input | apiVersion、foundation → 主人公ID、出撃死霊ID、参加者順序 | 主人公＋死霊0〜3体、所持12体を正規再生成で検査。戦闘定義の検査であり、敵/行動/途中状態/勝率の実行検査ではない |
| cardinal_preview_necromance_ability | apiVersion、foundation、userId、abilityId → 正規Rulesの基礎計算 | 使用者、種、中核を検査。習得と出撃状態を併記し、executionAuthorizedは常にfalse。命中/耐性/軽減後の実ダメージではない |
| cardinal_compile_necromance_foundation | 既存foundationVersion付き入力 → 基礎生成定義 | NB1-02の厳格入力・型・出所を維持 |
| cardinal_validate_necromance_foundation | package → 正規再生成との一致 | 実際の勝利・獲得や保存の真正性は証明しない |

追加3ツールは全フィールド必須、追加フィールド不可。apiVersionとfoundationVersionは別々に検査し、文書契約版や保存schemaを代入して受理しない。foundation本体は公開schemaの構造検査後、NecromanceFoundationによる全体再生成で未知項目/値/出所/digestを照合する。主人公や死霊を別の能力スナップショットで上書きする入力は用意しない。

プレビューの学習状態はINITIAL_LEARNED、NOT_LEARNED、SPECIES_DEFINITION、編成状態はPROTAGONIST、DEPLOYED、STANDBY。未習得の魔神技も制作上の基礎計算は参照できるが、形態は生成定義のUNLEARNEDで、使用許可を返さない。同居魂・不明な個体、他種の固有技、中核違い、旧技/NBD/NBE候補を使用者/能力として受理しない。連結補正と費用/待ちは正規Rulesへ委譲し、MCPに別の数式を置かない。

## 版付きリソース

すべて`cardinal://necromance/v1/`を入口にし、mode、apiVersion、resourceType、stage、data、provenanceと、rulesetVersion:null/gameRuntimeAvailable:falseを返す。

| URI末尾 | 内容 | stage |
| --- | --- | --- |
| capabilities | 実装済み操作と未対応機能、出所 | IMPLEMENTED |
| foundation-rules | NecromanceRules.snapshot()の型付き能力/種/係数 | IMPLEMENTED（基礎計算） |
| skill-adoption-ledger | NB1-03の84件採否・設計候補・参照 | DESIGN_ONLY |
| save-event-contract | NB1-04の保存/イベント/非移行契約 | DESIGN_ONLY |
| narrative-policy | [魔界・命名・物語方針](necromance_narrative_policy.json) | DESIGN_ONLY |

物語方針は魔界下降と主人公/魂/死霊の資格、16旧変数の保持、旧生者ロールや巨塔ロアの非必須を明示する。旧仲間変数を死霊の配列位置へ勝手に束縛せず、未出撃枠/知識/事件の束縛・新検閲・ベイクはNB1-06へ渡す。正式な技名は未提供で、骨格/生態・死霊術・勇者・共鳴・魔神技の由来に沿う命名規則を返す。旧名の自動採用や仮称の正式化を行わない。

これは開発エージェント向け正本参照であり、プレイヤー向けの知識射影ではない。台帳/設計資料には後続の未開示事項もあるため、UIやCPUへこのデータを直接渡さない。

旧6リソースとfloorテンプレートは`cardinal://legacy/v2/`から同じ内容で参照でき、既存URIも互換aliasとして維持する。v2は旧Cardinal API 2.0.0の識別で、旧保存version 2/3や新API v1と別。旧84技/旧ソウル/巨塔検閲を新リソースの中身として返さない。未知の新URI/版を旧URIへ読み替えない。

## 検証・ディスパッチ・通信

公開JSON SchemaをSDK同梱のAjvJsonSchemaValidatorで直接コンパイルし、追加3ツールの入力と出力へ適用する。入力と同じ内容のschemaを別途手書きしない。TSのNecromanceApiResultは対応関数の戻り型から作る。新操作は同じディスパッチと実装をMCP/CLIで呼び、MCPはcontentとstructuredContentに同じ結果を返す。SDKクライアントでもoutputSchemaへの一致を検査する。

新要求は有限な非循環JSON、64KiB/深さ40/2万node以内。文字列→数値変換や未知フィールドの除去はしない。構造不正、未知版、未知個体/能力、不適格な種/中核、改変パッケージ、容量超過をcode/severity/path/ruleId/relatedIds/message/repairHintの診断にする。MCP tools/callはisError、CLIはstderrの診断JSONと非ゼロ終了を返す。resources/readの失敗は同じ診断JSONをmessageに持つJSON-RPCエラーとなる。

旧10ツールは名前・四人固定・実行規則を保ち、tools/listの説明にLEGACY compatibilityを付ける。新方式の版/編成/パッケージが旧入力の未知フィールド除去で消えないよう、検証前に新方式マーカーを拒否する。既存の旧定義内のrulesetVersionは保持する。未対応操作は公開ツール一覧へ追加せず、既知の要求にはCAPABILITY_UNAVAILABLEと担当タスクを返す。旧シミュレーターや旧ベイクへ代行しない。

## CLIと同期

```sh
node packages/cardinal-mcp/dist/index.js --list-tools
node packages/cardinal-mcp/dist/index.js --list-resources
node packages/cardinal-mcp/dist/index.js --resource cardinal://necromance/v1/narrative-policy
node packages/cardinal-mcp/dist/index.js --call cardinal_get_necromance_contract '{"apiVersion":"1.0.0"}'
npm run test:contracts -w @necromance/cardinal-mcp
npm run audit:necromance-mcp
```

sync-necromance-mcp.mjsの明示許可リストで新公開マニフェスト/台帳/保存契約/物語方針をMCPのgenerated/necromanceへコピーする。ソースと同期器のSHA-256を別digestへまとめ、ビルド時にソースコピーとdistを照合する。要求処理時に任意ファイルを読まず、生成先を手編集しない。元の4大マスタ/出所digestとNB1-02のfoundation digestは変更しない。新旧全体の再現/ベイク監査はNB1-07へ渡す。

## 採用理由と完了範囲

基礎計算は実装済みだが戦闘/保存は未実装のため、対応機能を明示する制作APIと、実行機能を分けて公開した。可変人数だけを旧四人戦闘へ渡して成功させるより、正規の個体/能力/版と未対応箇所を呼出元が検査できる必要がある。新しい計算式やゲーム規則は採用していない。

既存の名前/URIを残す理由は旧利用者と保存/ベイクの再現経路を守るため。追加の明示互換URIと説明で適用先を識別し、新方式は別の名前/版へ誘導する。NB1-03/04の設計成果物は実行済みカタログ/codecとして誤認されないstageを付ける。

本タスクの完了はAPI、編成定義/能力計算、リソース、CLI/stdio/SSE、拒否と互換の実装・検証。新方式の戦闘1,000試行・保存往復・世界進行・物語検閲/ベイク・正式技名・自然進行・実機は後続である。
