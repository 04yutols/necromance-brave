# NB1-08 エージェント用の検証入口と完了ゲート

> 2026-11-13追加: `node scripts/verify-necromance.mjs --profile cycle-preparation-ui --output dist/necromance-verification/preparation-UNIQUE` はGC-05の通常開始からの装備版切替・旧保存の保管・5部位・比較/装着/強化/分解/方針と再読込を検証する。同種12体・0〜3体配備・離散/再構成・所持上限の確認は正規Runtime再生による隔離保存と分ける。既存の武具Rules/Runtime試験とGC-01〜04の回帰へ接続し、全一周・初見・実機・バランス合格へ代用しない。

> 2026-11-13追加: `node scripts/verify-necromance.mjs --profile cycle-results-ui --output dist/necromance-verification/results-UNIQUE` はGC-04の確定履歴投影、戦果・冒険の記録、三択後の結果、敗北、表示/再読込と再出発時の非重複を監査する。既存の装備版保存を使う隔離比較と、通常の可視UI到達は分ける。GC-01〜03とRuntimeの回帰も行い、武具版への通常導線・鍛冶・全一周・初見・実機の合格には代用しない。

> 2026-11-13追加: `node scripts/verify-necromance.mjs --profile cycle-battle-ui --output dist/necromance-verification/battle-cycle-UNIQUE` はGC-03の予兆・対象・SP・未確定指示と確定予約、通常戦闘の自動進行・保存再開、敗北/撤退後の回復導線を検証する。既存監査保存からの限定指示・魔神化の隔離確認を通常進行と分離し、GC-01/02と獲得保存・戦闘・形態・検証ゲートの回帰も行う。初見・実機・全章・一周の合格には代用しない。

> 2026-11-13追加: `cycle-exploration-ui` はGC-02の正規候補・目的・資源・時間表示、身体の三択、任意再戦と前進、通常開始から序盤帰還・次の地域への到達を可視UIで検証し、GC-01の入力回帰も実行する。`node scripts/verify-necromance.mjs --profile cycle-exploration-ui --output dist/necromance-verification/exploration-UNIQUE` を使用する。初見の理解、全章、鍛冶・遠征総決算・全サイクルの合格へ広げない。

> 2026-11-12追加: `node scripts/verify-necromance.mjs --profile cycle-input-ui --output dist/necromance-verification/cycle-input-UNIQUE` はGC計画検査と正規ビルド・出所、320/390幅の可視経路/攻撃/明示帰還/実HP・回復の6件、獲得保存・検証ゲートの回帰を実行する。一周全体・新しいバランス・人手/実機の合格ではなく、既存gameゲートはNOT_READYのまま。[最新入口](../../CURRENT_WORK.md)とGC JSONで着手を管理する。

制定日: 2026-11-05。検証レポートschema 1.0.0。実行rulesetVersionは未発行/null。[規則正本](necromance_rules_authority_spec.md)、[出所契約](necromance_provenance_spec.md)、[タスクJSON](../design/necromance-reframe/agent-tasks.json)を入力にする。ゲームの式・技名・既存APIや生成器の版を変更する工程ではない。

## 実行する範囲

正本は`scripts/lib/necromance-verification.mjs`のSTEPS/PROFILES。同じ定義からCLI一覧と実行と完了判定を作り、タスクJSONはその入口を登録する。任意のshell文字列や別コマンドを入力から実行しない。毎回plan→engine→runtime→MCPビルド→全出所検査を行い、古いdistだけで成功させない。

| profile | 共通前提の後に行う検査 | 成功の意味 |
| --- | --- | --- |
| generation | 正規基礎計算の100深度監査、基礎生成の限定テスト | 基礎計算と生成の検証。獲得/成長取引や戦闘実行ではない |
| contract | 84技台帳/保存設計の整合、制作API/リソース監査、新旧限定MCP契約テスト | 設計とCLI/stdio/SSE・入力/出力・拒否の契約。旧40万戦は実行しない |
| bake | 静的制作監査、制作限定テスト、ファイル書出し/再検査/改変拒否 | AUTHORING_ONLY_NOT_SAVE。遊べる章の到達監査ではない |
| audit | 1,600生成定義と旧互換の出所監査、隔離コピーによる変異テスト | 正規再生成と不正入力/改変拒否。新方式1,000戦とは別 |
| nb1 | 上の全用途とゲートの回帰テスト。共通前提は一度だけ | NB1の実装済み基礎契約の完了ゲート |
| game | 実行系の未対応を診断。ビルドや旧模擬戦へ代行しない | 常にNOT_READY/非ゼロ。後続実装と対応監査の追加が必要 |

`--list`は登録一覧だけを返し、実行済みや合格の証拠にしない。単一用途の成功でもNB1全体ゲートはNOT_EVALUATED。nb1成功でもgameゲートはNOT_READYで、獲得/保存、指揮/魔神化、1,000戦、正式物語到達、時計/勢力、自然進行/実機/公開をnotExecutedへ明示する。タスクのDONEラベルや旧四人CTBの成功を、このゲートへ代入しない。

```sh
node scripts/verify-necromance.mjs --list
node scripts/verify-necromance.mjs --profile generation --output dist/necromance-verification/generation-001
node scripts/verify-necromance.mjs --profile contract --output dist/necromance-verification/contract-001
node scripts/verify-necromance.mjs --profile bake --output dist/necromance-verification/bake-001
node scripts/verify-necromance.mjs --profile audit --output dist/necromance-verification/audit-001
npm run verify:necromance:nb1 -- --output dist/necromance-verification/nb1-001
node scripts/verify-necromance.mjs --profile game --output dist/necromance-verification/game-001
```

純粋なJSONを読む場合はnode入口を使う。npm入口はnpm自身の起動メッセージを先に表示する。MCP契約はlocalhostの一時SSE待受が必要で、環境が拒否した場合はその失敗を記録し、成功へ置換しない。各子プロセスは5分で停止要求、さらに5秒後に強制終了要求する。異常終了、起動失敗、タイムアウトは失敗になる。

## 診断・証跡と終了コード

正常に開始した実行はstdoutへJSONレポートを一つ返し、指定先のreport.jsonにも保存する。各stepは固定argv、実終了コード/シグナル/時間、PASSED/FAILED/NOT_EXECUTED、stdout/stderrの相対パスとSHA-256を持つ。JSON監査のpassed:trueと終了0の両方を要求し、テストは全件実行/成功、空・skip・cancel・todoゼロを要求する。最初の失敗で後続はNOT_EXECUTEDとなる。

失敗診断はcode/severity/path/ruleId/relatedIds/message/repairHint。子の構造化診断があればdetailへ保持し、それ以外のスタック等も別stderrに残す。ビルド失敗を原因不明の「新方式未対応」で隠さない。実行前後に正本/本番ソース/ビルド入力/選択テスト/検証コード/計画のSHA-256を照合し、途中変更も非ゼロにする。

| 終了コード | 意味 |
| --- | --- |
| 0 | 選択した用途の全検査が成功。ゲーム全体の完成を意味しない |
| 1 | ビルド・監査・テスト・入力集合の一致・実行処理の失敗 |
| 2 | 不正引数、未知profile、出力先の拒否等。stderrへ診断JSON |
| 3 | gameゲートが未対応。report.jsonとstdoutへ理由と未実施一覧 |

出力はdist/necromance-verification配下または一時ディレクトリの**まだ存在しない子ディレクトリ**を明示する。空でも既存ディレクトリを再利用しない。保存/公開/過去証跡へ直接出力せず、symlink経由も拒否する。検証後に必要なログを新しい工程のevidenceへ保存する。ベイクのファイル実験は専用一時領域を作って片付け、異なる既存出力を上書きしない。通常保存/クラウドは読み書きしない。

選択した実行の範囲・コード/入力ハッシュ・実結果が証拠であり、登録コマンドが存在することや古い証跡パスだけを合格条件にしない。nb1は二連続ビルドや全パッケージの全テストを毎回強制するものではない。再現ビルドはNB1-07の独立コマンドに明示出力先を渡して必要な変更時に行う。既存の子監査にあるnotExecutedはその監査単体の範囲で、今回の上位レポートの全体範囲とは区別する。

## 採用理由と後続

用途ごとに新しい検査を選び、前提を自動実行し、入力と実ログを同じ報告へ結び付けることで、エージェントが旧全件テストの合格だけを新方式完了と扱うのを防ぐ。既存の検査実装を共用し、MCP/Runtimeに別の計算式や疑似戦闘を追加しない。新正本と検証コードは明示出所レジストリへ登録する。

後続NB2-04は新Rules/Runtimeの実戦入力と1,000試行の再現条件・採用基準をこの入口へ追加する。NB3/5/4/7の各担当は正式な到達/世界/表示/実機の監査を実装してnotExecutedとゲートを版付きで更新する。task.statusだけを見て自動合格へ昇格させない。未対応gameの拒否はNB1-08の検証対象としては期待結果だが、ゲーム完成の成功結果にはしない。

## NB2-01の追加入口

lifecycle profileは共通前提の後に新Runtimeの獲得/保存9テストとゲート回帰を実行する。成功した実行だけacquisition-save-runtimeをnotExecutedから除く。nb1単体には新Runtime実証を推測しない。reportのrulesetVersionは当該計画の発行版を記録する。gameは後続の未実装を残しNOT_READYを維持する。

NB2-02のcommand profileはlifecycleに指揮CTBの11テストを追加する。成功したstepに対応する獲得/戦闘実証だけをnotExecutedから除き、魔神化と1,000試行は別に残す。旧保存の明示アップグレードと固定チェックポイントの再生を含む。

NB2-03のform profileは旧二実行版の再生・獲得/指揮に加え、14件の形態/再開テストを実行する。監査専用習得と通常進行を分け、成功したform-testsに対応するform-runtimeだけを未実施から除く。物語での習得到達や1,000戦はこの成功から推測しない。

## NB2の統合ゲート

nb2 profileは共通前提、新獲得/指揮/形態テスト、独立実行APIのCLI/stdio/localhost SSE、正規Runtimeの1,000試行と追加250比較、ゲート回帰を実行する。SMOKE、空/重複/部分試行、弱めた既定基準、未完の比較、改変/欠落artifactを合格にしない。combat-1000の成功は実行版・件数・基準・完全記録と圧縮artifactのバイト/展開SHA-256を要求する。

`npm run verify:necromance:nb2 -- --output dist/necromance-verification/nb2-UNIQUE`を使う。完全な再現記録はcombat-1000/combat-artifacts/trials.json.gz、stdoutは要約JSON。直接監査は`node scripts/audit-necromance-combat.mjs --output dist/necromance-verification/combat-UNIQUE`で新規出力する。NB2ゲートはヘッドレスの限定実装/監査だけを判定する。正式な物語習得・到達、世界、UI/自然進行/実機/IndexedDB実ブラウザーは別の未実施として保持し、gameはNOT_READY/終了3を維持する。

## NB3-01の設計検査

engineをビルド後、`node scripts/audit-necromance-opening-design.mjs`で[序盤の著作](necromance_opening_story_design_spec.md)を点検する。タスクJSONの`necromance-opening-design`は設計用のコマンド集合であり、統合CLIの新しい実行profileではない。`--input FILE`は読取専用の設計検査で、変異入力の診断にも使う。stdoutへJSONを返し、違反は非ゼロ。実行結果を毎回新しい証跡へ保存する。

共通のNarrativeGovernanceから語彙/変数を検査し、構造化した事実のproducer・依存・話者・分岐、設計上の可視条件を点検する。紙上ケースの所持数/結果は仮定で、正規獲得・到達・保存を実行した結果ではない。自由文の意味は原本との内容レビューを併用する。NB3-01の成功だけでは`playable-narrative`をnotExecutedから外さず、gameゲートも変更しない。

## NB3-02の通常進行profile

`npm run verify:necromance:opening -- --output dist/necromance-verification/opening-UNIQUE`は共通前提、既存獲得/指揮/形態、序盤Runtime、独立MCPのCLI/stdio/localhost SSE、48ルートの通常進行、固定成果物/旧保存の出所監査、NB2の1,000試行と追加250比較、ゲート回帰を順に実行する。

opening-progressはNB3-OPENING-PROGRESS-AUDIT-1.0.0の6条件（見送り単独、素材化単独、核を待機、1/2/3体）×既定8seed、2回実行、勝利後観測前/観測後接触前の二つの保存境界を要求する。監査による成長/個体/深度の付与は使用しない。全ルートの帰還、本人結果の順序、番獣の獲得不可、既存個体IDの保持、300コマンド以内の各戦闘/500コマンド以内の経路を検査する。各試行の完全操作列、成長/資源/行動と終端digestをgzip artifactへ保存する。

圧縮/展開SHA-256とtraceDigest、件数/条件/出力要約の一致を照合し、SMOKE・欠落/重複・弱めた制限・監査操作の混入・改変artifactを拒否する。opening-testsとopening-progressの両方が成功した場合だけopening-runtimeをnotExecutedから外す。本文の正式検閲/ベイクを含むplayable-narrativeはNB3-03へ残す。新openingゲートは小区間の経路/本人結果/知識/保存の実証だけで、gameはNOT_READY/終了3を維持する。

## NB3-03の正式物語profile

`npm run verify:necromance:story -- --output dist/necromance-verification/story-UNIQUE`は既存opening profileへ物語engine/Runtime/exportテストと正式到達監査を追加する。独立MCPのCLI/stdio/localhost SSEで5個の新操作と版付きリソースも実行する。`story-reachability`は48通常経路をNORMAL/FAST/SKIPの144組で各2回実行し、22場面、途中のページ再開と再送、通常ゲーム状態の一致を要求する。パック/圧縮記録/展開/操作列のdigestと要約の対応を照合する。

storyの専用engine/runtime/export/APIテストと完全到達監査が成功した場合だけplayable-narrativeをnotExecutedから除く。full-chapter-narrative、world-runtime、ui-natural-device-releaseは残す。storyゲートは登録済み序盤の本文/表示/到達だけを判定し、gameはNOT_READY/終了3を維持する。

## NB4-01の表示profile

`npm run verify:necromance:display -- --output dist/necromance-verification/display-UNIQUE` は共通ビルドと出所検査後、旧UIの対象49件と新方式の画面基準24件をChromeで実行する。旧HTTP同期試験は過去の画像へ書くため除外する。新方式では5状態×4寸法のPNG/計測、5保存、ボタンの正規Runtime操作を検査する。HTMLの直接開封、スクリプトの取得失敗、ゲーム側のService Worker制御下でのオフライン起動も検査する。両方が成立した実行だけ `display-baseline` を `notExecuted` から外す。`ui-natural-device-release` はNB4-05以降で実証し、gameは `NOT_READY` を維持する。

## NB4-02の序盤UI profile

`npm run verify:necromance:opening-ui -- --output dist/necromance-verification/opening-ui-UNIQUE` は共通ビルドと出所検査後、従来の表示基準24件、通常の序盤UIと実IndexedDBのChrome試験3件、ゲート回帰を実行する。固定seedで通常入口から始め、戦闘、獲得、編成・比較、準備、帰還、再出撃、保存の再読込を操作する。ブラウザーで競合とオフライン起動も検査し、5画面×4寸法の画像と寸法計測、再出撃保存を出す。成功した序盤UI試験に限って `opening-ui` を `notExecuted` から外す。自然進行の人手レビューと実機は別の工程で記録し、gameは `NOT_READY` を維持する。[序盤UI契約](necromance_opening_ui_spec.md)

## NB4-03の戦闘判断 profile

`npm run verify:necromance:tactical-ui -- --output dist/necromance-verification/tactical-ui-UNIQUE` は共通ビルド後、通常の序盤Chrome操作、任意指示と味方対象の実行、4寸法の戦闘判断、隔離した魔神化の発動・解除・回復・codec再開を実行する。正規指揮/形態テスト、実行APIのCLI/stdio/localhost SSE、正規Runtimeの1,000戦と追加250比較で挙動を照合する。ブラウザーの対象範囲に対応する `tactical-ui` だけを証拠から判定する。正式な物語習得と実機・人手評価は別工程で、gameは `NOT_READY` を維持する。[戦闘判断UI契約](necromance_tactical_ui_spec.md)

## NB4-04の戦闘演出 profile

`npm run verify:necromance:presentation-ui -- --output dist/necromance-verification/presentation-ui-UNIQUE` は共通ビルド後、序盤と戦闘判断の既存Chrome試験、造形と演出のChrome試験、検証ゲートの回帰を実行する。保存結果と被害表示を照合し、効果音と振動の呼び出し、動きを減らす設定、再読込の重複防止を確認する。形態と救援の隔離条件を4寸法で撮影する。物理端末での振動・音質と人手レビューは別に扱い、gameは `NOT_READY` を維持する。[戦闘演出契約](necromance_battle_presentation_spec.md)

## NB4-05の通常ブラウザー記録 profile

`npm run verify:necromance:natural-play-browser -- --output dist/necromance-verification/natural-play-UNIQUE` は通常UIの本筋と寄り道をChromeで記録する。通常初期化から帰還・再出撃し、動画・入力ログ・保存コマンド列と途中再読込を照合する。全コマンドを初期入力から再生し、終端保存の一致を確かめる。隔離した魔神化は別の戦闘判断テストで確認する。成功した試行は `natural-play-browser` を `notExecuted` から外す。初見の人手レビュー・実機と `game` の判定は別に残す。[序盤レビュー契約](necromance_natural_play_review_spec.md)

## NB5-01の回収・補給隊 profile

`npm run verify:necromance:supply -- --output dist/necromance-verification/supply-UNIQUE` は共通ビルド後に一勢力の実行テスト、256 seedの補給監査、ゲート回帰を実行する。一括処理と分割・途中再開で同じ結果になること、貨幣と物資の保存則、実帰還後にだけ入庫すること、既存の通常序盤保存との同一世界束縛を照合する。結果ごとの再現可能なチェックポイントを出力する。成功した専用試験と監査に限って `supply-runtime` を `notExecuted` から外す。共有時計・通常保存への合成・UIの実証を残し、gameは `NOT_READY` を維持する。[回収・補給隊契約](necromance_supply_runtime_spec.md)

## NB5-02の共有世界時計 profile

`npm run verify:necromance:opening-world -- --output dist/necromance-verification/opening-world-UNIQUE` は補給隊の256 seed監査、通常経路の本人結果と保存再生、実際の同tick到着で両方が勝つ事例、Chromeの停止・再読込、CLI・stdio・localhost SSEの射影を検証する。各試行は新しい出力先に保存する。専用コア試験、実行監査、Chrome試験が成功した場合に `opening-world-runtime` を `notExecuted` から外す。出会い・取引を含む世界Runtime、初見の人手レビュー、実機は後続範囲として記録し、gameは `NOT_READY` を維持する。[序盤の共有世界時計契約](necromance_opening_world_spec.md)

## NB5-03の補給隊との接触

`npm run verify:necromance:supply-contact -- --output dist/necromance-verification/supply-contact-UNIQUE` は序盤共有時計の既存検証、通常Chromeでの同じ場所での接触と通知・取引・再読込・手当て、本筋と寄り道の通常プレイ、CLI・stdio・localhost SSEの公開射影を実行する。成功時に `opening-supply-contact` を `notExecuted` から外す。複数勢力、初見の人手評価、実機は残し、gameは `NOT_READY`。 [序盤共有世界の契約](necromance_opening_world_spec.md)

## NB6-01の局地遠征

regional profileは生成392件、正規CTBと局地経路を使う336条件、途中再開84件、CLI・stdio・localhost SSE、序盤保存とChrome通常経路の回帰を実行する。成功時に regional-expedition-audit の項目だけを実証し、gameは NOT_READY。 [地域生成と局地遠征](necromance_regional_spec.md)
## NB6-02の都市から山稜までの進行

`npm run verify:necromance:campaign-entry -- --output dist/necromance-verification/campaign-entry-UNIQUE` は固定本文ベイク、旧2版の16経路、深度9保存からの8経路、Chromeの深度20到達と再読込、CLI・stdio・localhost SSEを検証する。救援・迂回の選択、深度ごとの通過、敗北時の復帰、物語の観測と表示を照合する。対象の成功で `campaign-city-entry` と `campaign-city-and-ridge` を実証する。深度21以降・EX・長編時間・実機・初見の人手レビューは別に扱い、gameは `NOT_READY` を維持する。 [長編の物語と通行](necromance_campaign_spec.md)

砦への拡張では、深度20の旧版保存から8経路で深度33へ進み、水路、巡回路の勝利・撤退、補給費不足、安全点、本人観測を照合する。通常Chromeは水路から砦の本文を読み、再読込後に深度33まで進む。成功範囲の `campaign-fort` を実証し、深度34以降・EXと `game` は別に扱う。

神殿への拡張では、深度33の旧版保存から8経路で深度42へ進む。予備武器の任意交換、正規CTBの勝利・敗北・撤退、途中保存、人物の身体除外、武具を調べた後の知識を照合する。通常Chromeは騎士戦と本文を再読込して深度42まで進む。成功範囲の `campaign-temple` を実証し、深度43以降・EXと `game` は別に扱う。

盆地への拡張では、深度42からの8経路で生成器出力と救援戦の一致、脇道、撤退後の復帰、証拠に基づく本人観測、総長の実行者記録を照合する。Chromeは脇道から進み、本文の再読込後に深度50まで到達する。成功範囲の `campaign-basin` を実証し、深度51以降・EXと `game` は別に扱う。

関門への拡張では、深度50からの8経路で再会、生成された巡回路、荷揚げ口、敗北・撤退からの復帰、関門通過後の観測を照合する。Chromeは荷揚げ口を経由し、本文の再読込後に深度60まで到達する。成功範囲の `campaign-gateway` を実証し、深度61以降・EXと `game` は別に扱う。

腐海の森への拡張では、深度60からの8経路で痕跡、軍団長による初回予兆の遅延、敗北・撤退からの再挑戦、人格拘束由来の獲得除外、勝利後の魂の解放を照合する。Chromeでは戦闘中と本文を再読込し、深度72へ到達する。成功範囲の `campaign-forest` を実証し、深度73以降・EXと `game` は別に扱う。

城門への拡張では、深度72からの8経路で親友との決意、生成種と状態異常、敗北・撤退後の再挑戦、勝利と身体処理後の開通を照合する。Chromeでは決意の本文と戦闘を再読込し、深度82に到達する。成功範囲の `campaign-castle-gate` を実証し、深度83以降・EXと `game` は別に扱う。

玉座前への拡張では、深度82からの8経路で保守通路と生成警備、研究記録と武具の因果、防備戦と撤退後の再出撃、安全点での決戦準備を照合する。Chromeでは深度99に到達し、通路の本文を再読込する。成功範囲の `campaign-throne-approach` を実証し、決戦・EXと `game` は別に扱う。

決戦の拡張では深度99からの8経路で、深度100の魔王戦、主人公単独での勝利、敗北・撤退後の再挑戦、報酬の一回性、人物由来の身体除外を照合する。決着・静けさ・回収への抵抗・EXの順と、同じ深度での途中保存、未開示情報の分離を検証する。Chromeでは通常開始から魔王戦の再開とEXの再読込まで確認する。結果は `campaignFinale` と `campaign-finale` に記録し、全編の所要時間、初見・実機評価、`game` は別に扱う。

軍団長戦の拡張では深度20からの8経路で、深度27の封鎖と深度28の対決の分離、敗北・撤退後の再出撃、非殺傷の勝利、観測後の伝承、通過済み旧保存の移行を照合する。Chromeでは軍団長戦の再読込と、第8章の介入が同じ人物と対決結果を参照することを確認する。結果は `campaignCommanderDuel` と `campaign-commander-duel` に記録する。

全編の進行配分では、Chromeの最終保存から通常の操作列を抽出し、正規ランタイムで再生して最終digestを照合する。12章とEXの計13区分の配分・経過tick・戦闘数・連続下降・追加帰還を `campaign-pacing.json` に記録する。該当範囲のゲートは `campaignPacingTrace`。初見プレイ・実機・`game` は別に扱う。

戦闘テンポの検証は、記録済みの通常操作列から深度96と100の戦闘をChromeで再生する。本人入力から次の手番、確定処理からIndexedDB完了、保存完了からDOM反映、自律処理の間隔を個別に採取する。320×568での魔王戦の技と予兆、途中再読込、最終保存の完全一致も確認する。対象範囲のゲートは `lateCombatUi`。

## 一周と再出撃のUI回帰（GC-06、2026-11-13）

`cycle-journey-ui` は `cycle-preparation-ui` の全ステップに、既存display-baselines、opening-ui-tests、tactical-ui-tests、natural-play-browserを加える。序盤から鍛冶・編成・続きへの再出撃を保存注入なしで検証し、所持上限・形態等の隔離条件と区別する。実行先は必ず新しいディレクトリを指定する。

旧opening/tacticsの探索・身体・編成操作は現在の可視候補から入力する。画面寸法は縦スクロールの存在で失敗させず、全可視操作への中心の当たり判定、44px以上、横はみ出しなし、ステージの末尾へ到達を確認し、20/16枚の画像と寸法を残す。既存display-baselinesの24件、全章の登録済み通過条件、操作列の独立再生・digest、形態の隔離codec再開、自然進行2経路の動画/入力/再読込照合は削除しない。

実機、人手評価、長時間・大型保存、全編のバランス、表現品質の合格は対象外。notExecutedとgameのNOT_READYを自動更新しない。旧証跡・固定生成物・旧保存と既存プロファイルを保持する。

## 一周の造形と演出回帰（GC-07、2026-11-14）

`node scripts/verify-necromance.mjs --profile cycle-presentation-ui --output dist/necromance-verification/cycle-presentation-UNIQUE` を使う。cycle-journey-uiの全ステップにcycle-presentation-ui-tests、presentation-ui-tests、late-combat-ui-testsを加える。新規開始から拠点・探索・戦闘の4サイズ、単一の主人公とキャンバス、予兆/資源/主要技の初期表示、静止ピクセルと素材障害時の代替、表示による保存不変を検証する。ソース・寸法・画像・保存を新しい場所へ記録する。

既存の剣リグの接触、保存確定後の新規結果だけの音/振動、任意設定、形態/救援の区別、深度96/100の操作と途中再開・最終保存一致は保持する。演出用の全内容無スクロール収容を要求せず、表示した操作への到達性、横はみ出しなし、各ポートレートの実寸、キャンバスと舞台の実寸一致を照合する。隔離した形態・救援・後半戦は通常の到達や魔神化習得へ合算しない。初見人手・物理実機・長時間・配布判定とgameゲートは別の未実証として保持する。

## 端末条件・保存復帰・実機レビューの自動回帰（GC-08、2026-11-14）

`node scripts/verify-necromance.mjs --profile cycle-device-ui --output dist/necromance-verification/cycle-device-UNIQUE`を使う。cycle-presentation-uiにdevice-accessibility-ui-tests、device-metrics-ui-tests、release-recovery-ui-tests、opening-world-ui、review-portal-transportを加える。模擬インセットと200%文字、キーボードとその制限、4段階の応答、容量エラーの原子性、複数タブ、通常オフライン、512KiB以上の正規再生保存、旧版原文保管・非対応・破損、隔離した魔神化の途中再開を用途別に監査する。これらを物理端末や全ての進行での獲得成功へ広げない。

連続試験は`serve-necromance-review.mjs`で新しく固定コピーを作り、そのプライベートHTTPオリジンを`NECROMANCE_TEST_BASE_URL`へ明示して、`node scripts/audit-necromance-display.mjs --suite soak --output dist/necromance-verification/soak-UNIQUE`を使う。既定値は実時間30分。`NECROMANCE_SOAK_MS`で短縮した実行はハーネス確認とし、30分の証跡にしない。固定コピーは試験中の再ビルドによる入力変更を避け、ビルドmanifestとdigestを保存する。個体・報酬・コマンド・再読込・待機中の不変性とGC後のヒープ推移を記録する。画面に接続された要素数とCDPのキャッシュ等を含む全ノード数は別々に記録する。物理端末の発熱・OS中断・90分や初見人手の代わりにはしない。

確認フォームの通信試験は`automated`モードの独立したlocalhostサーバーを使用し、所有者の実機レビューへ混入させない。人手のレビュー、初見の理解、HTTPSのオフライン、物理30/90分が未実証である限りGC-08をDONEやgameゲートの合格へ変更しない。

## 主筋の魔神化と戦闘途中の再開（UR-11）

`node scripts/verify-necromance.mjs --profile story-form --output dist/necromance-verification/story-form-UNIQUE` を使う。既存の通常操作列の最終digest、城門通過済み旧版の明示切替、著作18場面と因果、監査版の戦闘回帰を確認する。ブラウザーでは記録済みの通常操作を再生して深度78の保存を用意し、旧版の退避、決意、初回発現、深度80での起動費用・残り機会・IndexedDB再開・任意解除を現在の画面から操作する。前半の操作は保存の再生で検証し、今回のブラウザー観測は深度78から始める。 `story-form-learning` はこの検証を通った実行の `notExecuted` から外す。実機・初見・gameゲートは別に保持する。

## 戦利品・死霊化・帰還（UR-12）

`node scripts/verify-necromance.mjs --profile journey-rewards --output dist/necromance-verification/journey-rewards-UNIQUE` を使う。正規の成功・失敗、再送と改変拒否、旧版の確定成功と手動回復、初回の安全点、拠点到着時の回復、結果の再投影を検証する。ブラウザーでは通常開始から勝利後の戦利品と選択肢、身体の失敗と再読込、帰還成果と再出撃を操作する。武具のドロップと比較は記録済みの通常保存でも照合する。 `journey-reward-cycle` は該当ステップを通過した実行の `notExecuted` から外す。
