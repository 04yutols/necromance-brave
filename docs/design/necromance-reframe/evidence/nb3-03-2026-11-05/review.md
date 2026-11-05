# NB3-03 正式物語ベイク・観測表示・到達監査

2026-11-05。開始時のローカルmainは`b400897`、作業ツリーはクリーン、remoteは未設定。最新タスクJSONとNB3-02証跡を優先し、依存を変えずにNB3-03をIN_PROGRESSとして着手した。専門手順はcardinal-story-weaverを適用した。

## 結果と採用理由

[正規物語契約](../../../../specs/necromance_story_runtime_spec.md)と[登録本文](../../../../specs/necromance_story_intent.json)を追加した。原稿/原本4資料と採用済み因果表を保持し、序盤22場面を検閲・16変数整合・正式ベイクした。新実行版はNB-NARRATIVE-1.0.0、保存schemaは1.2.0。旧5実行版とNB2監査の既定版を保持する。

表示時の現在所持数だけで台詞を選ぶと、後の獲得で過去の会話が変わる。そのため本人結果を観測した瞬間の分岐/変数値を保存し、本人結果/観測知識とページ/既読を別所有にした。警告は実際の公開済み敵HEAVY準備に結び、スキップや高速表示で戦闘/報酬/知識を代行しない。物語APIは外部の知識やviewerを受け取らない。

本文レビューで、灯の魔物が実際には行わない妨害を使ったと断定する文を、残滓を将来の術へ活かせるかという会話へ改訂した。初接触の戦利品は正規の勝利通貨を指し、未実装の追加落下物を作らない。同居する親友は意志を持つ魂であり、別身体/指示/素材へしない。旧生者三人・固定前後衛・巨塔展開を新方式へ戻していない。

自由文の任意の意味を自動証明したとはしない。編集プレビューは静的検査できるが、正式ベイクはレビュー済み登録入力の完全再生成だけを許す。自己再ハッシュした派生フィールドや本文変更を正式な1.0.0成果物として許可しない。12章＋EXは固定の悲劇/人格的解放/結末/知識順の静的定義を照合し、後半の文章とRuntime到達は別に残す。

## 正本・関連API

| 対象 | 実装と責務 |
| --- | --- |
| 本文と契約 | necromance_story_intent.json、necromance_story_runtime_spec.md。13事件/22場面と明示した変数束縛 |
| 検閲/正式生成 | engine/story/NecromanceStoryPackage.ts、NecromanceStoryContract.ts。共通語彙/16変数、知識/位相/役割/固定因果、登録本文再生成 |
| 観測と表示 | core-runtime/narrative/NecromanceStoryRuntime.ts。観測entry/当時の分岐、CURRENT/HISTORY、ページ/既読/速度/スキップ/再開 |
| 保存と旧版 | NecromanceRuntime/State/SaveCodec。完全コマンド再生と同じCAS。安全点の明示移行、旧序盤版の当時の文脈復元 |
| 独立MCP/CLI | execution/api.ts。compile/validate/bake/project/auditの5操作、計11 tools/5 resources。旧制作APIの予約された同名操作は従来どおり非対応 |
| 到達監査 | NecromanceStoryAuditor.ts。通常経路と同じRuntime、表示3方式のゲーム状態比較、観測前の開示防止、保存/再送/履歴 |
| 出所 | 登録schema 1.1.0のnarrative構成要素とsync-necromance-story.mjs。旧foundation/authoring 1.0.0生成器・digest・固定成果物を保持 |

正式パックkindはNECROMANCE_STORY_PACKAGE、usageはGAME_NARRATIVE_DEFINITION_NOT_SAVE。旧AUTHORING_ONLY_NOT_SAVEや原稿を通常保存に使っていない。全派生値を入力から再生成し、コピー/出所の改変と未登録ソースを拒否する。

## 実行した検証

`run/report.json`は19工程/112テストが成功し、実行前後の入力digestが一致した。CLI/実stdio/localhost SSEで全11操作と5リソースを照合した。`nb1-compat/report.json`の17工程/86テストでも固定成果物・旧保存・公開パックの再生が成功した。

NB3-STORY-AUDIT-1.0.0は、6条件（単独見送り/単独素材化/最初の核を待機/1体/2体/3体）×8seedの48通常経路をNORMAL/FAST/SKIPの144組で各2回実行した。全144組が帰還まで完了、エラー0、22場面が到達可能。観測前には初接触の名前/件数を射影しない。ページ保存/閉じる/再開、再送と最終保存の再生が一致した。

ゲーム状態の比較では、表示receipt/revision、知識の観測revision、版/表示メタだけを除外する。PRNG/資源/報酬/育成/個体/編成/CTB/本人結果/ゲームoutboxは旧通常経路および表示3方式で同じでなければ失敗にした。全操作列と終端digestは`run/story-reachability/story-artifacts/paths.json.gz`、正式パックは同所の`package.json`、要約は`story-summary.json`。

表示途中の実保存を`save-story-page.json`（ONE/seed42/NORMAL、revision5、導入pageIndex1）に、同じ経路の帰還保存を`save-story-return.json`（revision117、未読0）に保持した。実操作列から再生して完全codec照合し、SHA-256を`fixtures.json`へ記録した。`bake/compiled.json`と`bake/package.json`は新規CLI出力の保存物で、読取専用--checkでも再生成一致を確認する。

NB2の1,000試行/追加250比較もNB-AUDIT-1.0.0の回帰としてエラー0で完走した。これを新しい序盤版での1,000戦や、初見の人の勝率と呼ばない。旧第5版はNB3-02の固定保存、第4版は過去の圧縮戦闘記録、旧3版は既存固定保存から実際に再生する。

game profileは期待どおり終了3/NOT_READY。full-chapter-narrative、world-runtime、ui-natural-device-releaseを未実装/未実施へ残した。最終の完了記録に伴う出所再生成と入力差分は`verification.json`および`final-provenance/report.json`に記録する。本文/実行コードは正式監査後に変更していない。

増分開発では生成governanceの古いコピーをMCPビルドが拒否し、型検査ではJSONの型絞り込みと旧表示型との名前衝突を検出した。修正後の正式な順序ビルドと全検証は成功。生成物の直接編集、旧digestの許可、fixture削除はしていない。

## 残る範囲

全12章＋EXの文章とRuntime到達、世界時間/CPU、正式な物語での魔神化習得、UI/自然進行/初見評価/読み上げ/実機/IndexedDB実ブラウザー、大量・長時間保存・公開は未実装または未実証。FASTは保存された表示選択であり、UIタイマーの実証ではない。固定因果の静的合格だけでこれらを完了へ変更しない。

実装・検閲/正式ベイク・正規到達/保存/API・上記検証が成立したためNB3-03をDONEとする。次の依存上の着手先はNB4-01である。
