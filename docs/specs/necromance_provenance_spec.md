> NB3-03追加: レジストリschema 1.1.0に独立narrative構成要素とコピー所有を追加した。[正規物語契約](necromance_story_runtime_spec.md)の登録済み本文/Rules/原本から再生成する。従来schema 1.0.0の構造検査、旧固定成果物とfoundation/authoring 1.0.0のidentityを保持する。

# NB1-07 正本同期・出所・決定論・互換監査

制定日: 2026-11-05。出所グラフschema 1.0.0。実行rulesetVersionは未発行/null。[明示レジストリ](necromance_provenance_registry.json)を正本・本番ソース・出力所有・原本/過去成果物の固定参照の正本とする。

## 新旧の識別

旧4大マスタ、foundation 1.0.0、authoring 1.0.0、基礎MCP API 1.0.0の生成器とdigest算出は変更しない。新グラフはそれらの外側へ、共通の規則正本・専門スキル・仕様/JSON・本番ソース・ビルド入力のSHA-256を追加する。グラフをゲーム版や保存schemaに代入しない。

既存成果物の再生は、現在の正規生成との全体一致と、その生成器が参照する実ソース/マスタの一致で判断する。古いdigestを列挙して通す分岐は追加しない。旧マスタ内の既存preWorld/foundation互換識別も、現行数式と対象フィールドから再構成する従来の計算を検査する。

## 明示する対象

レジストリはengine/runtime/MCPの本番ソース、専門スキルのMarkdown、necromance接頭辞の正本ファイルを実際のディレクトリと照合する。未登録ファイル、消失、パス逸脱、symlinkを拒否する。テストとgeneratedを本番ソースの自動採用対象へ混ぜない。新規ファイルを登録してからビルドする。

規則正本、基礎仕様、旧契約棚卸し/84技台帳、保存契約、API/制作仕様と各JSON、専門スキル/参照、NB0採用資料/原本を別のgovernance領域へ同期する。計画の状態・ロードマップ・検証証跡は生成規則から分離し、各工程の証拠ハッシュへ保持する。原本4資料とNB1-02/06の保存済み成果物は受領/保存時のSHA-256へ固定する。

ソースコピーは原本バイト、通常のtsc JSON出力は値の厳格な一致で照合する。新しいgovernanceミラーはsource/distともバイト一致で検査する。構成要素のsource filesとdigestを再計算し、未知項目/未所有の生成ファイルや、元TSがない古いdistコードも拒否する。生成先を直接編集しない。

## 順序と出力

1. engine compileの前にレジストリと本番ソース/正本一覧、原本/固定成果物をpreflightする。
2. 既存のマスタ・基礎版・制作版の生成/ビルド/検査を行い、それぞれの既存identityを維持する。
3. engine buildの末尾で新グラフと正本ミラーをsource/distのgenerated/necromance/governanceへ生成し、engine側を照合する。
4. runtime→MCPの順でビルドし、MCP末尾で全構成要素と出力所有を検査する。

グラフは全入力のfiles、構成要素ごとのdigest、documentDigest、productionSourceDigest、buildInputDigestと自身のdigestを持つ。署名や実際の獲得/進行の認証ではない。既存パッケージの局所的な生成identityと、今回検査したソース集合全体のidentityを区別する。

```sh
node scripts/sync-necromance-provenance.mjs --preflight
npm run build -w @necromance/cardinal-engine
npm run build -w @necromance/core-runtime
npm run build -w @necromance/cardinal-mcp
node scripts/sync-necromance-provenance.mjs --check
npm run audit:necromance-provenance
```

## 検証する互換性と決定論

過去の基礎/制作パックを実際の正規再生成で照合し、旧個人保存v1→v2、v2、競争世界v3を既存codecで再読込する。旧Tier 1の10公開パックと物語原本はバイト比較し、互換経路の数値変更や架空の移行を行わない。

新方式のseed/深度/出撃0〜3体/所持順序、個体ID/由来/能力参照、上限を検査する。未知版・不正な個体/能力・改変後の自己ハッシュ・古いsource/provenanceの拒否を確認する。これは戦闘1,000試行やゲームの到達実証ではない。

連続ビルドの再現検査は、入力集合を固定した同一環境での2回のビルドを比較する。全5パッケージのdistを比較し、新旧生成領域の所有と元ソースのない出力も別途点検する。実行環境を跨ぐバイト一致や端末評価は主張しない。証跡の出力先を明示し、過去の報告を上書きしない。

採用理由は、既存の正しい計算identityを壊さず、追加された正本と横断ソースの欠落を可視化するため。新しいゲーム係数や技名、保存変換を採用する工程ではない。ゲーム本体、世界/保存、全章の物語、UI/自然進行/実機は対応する後続タスクで検証する。
