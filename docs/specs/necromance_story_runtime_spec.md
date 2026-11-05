# NB3-03 正規物語パック・観測表示契約

2026-11-05。実行版`NB-NARRATIVE-1.0.0`、イベント版`NB-NARRATIVE-EVENT-1.0.0`、保存schema `1.2.0`、物語版`1.0.0`。[序盤Runtime](necromance_opening_runtime_spec.md)の正規経路と本人結果を継承し、本文の検閲/ベイク、観測時の分岐確定、表示/既読の保存を追加する。旧5実行版を再生可能なまま保持する。NB2監査の既定版は`NB-AUDIT-1.0.0`のままとする。

## 正本・採用理由

[著作入力](necromance_story_intent.json)はNB3-01の[原稿](necromance_opening_story_design.json)を継承する別の正本。原稿、原本4資料、採用済み12章＋EXの因果表を保持する。story-weaverと共通NarrativeGovernanceを適用する。固定人物は役割で参照し、同居する親友を別身体/自律/指示/素材へしない。通常編成は本人＋死霊0〜3体である。

本文レビューで二箇所を修正した。灯の魔物が戦闘中に妨害術を実行したと断定する文を、残滓を今後の術へ活かせるかという会話へ変更した。現在の敵Runtimeは種の妨害行動を実行しないためである。初接触の戦利品は正規勝利の通貨を指す。Runtimeに存在しない追加の落下物を描写しない。番獣の警告は実際の公開済みHEAVY準備に結び、到着時や未来の構えを表示しない。

## 検閲と正式ベイク

engineの`NecromanceStoryPackage.compile/validate/bake/registered`を唯一の計算入口にする。厳格JSON（512KiB/5万node/深さ40）、版、22場面の集合、本人結果/知識/位相/所持/身体選択条件、役割、共通禁止語/絵文字を検査する。本文/見出し/目的文の後半の真相も検査する。16変数は現行集合を維持し、冒頭1.0では`player_name`を本人名、`floor`を観測地点の深度（B0不可）、`tier_theme`を観測地点名へ明示束縛できる。未対応13変数を別人物や同居魂で埋めない。使用変数とbindingsは完全一致を要求する。

自由な文章の意味すべてを静的検査で証明したとはしない。編集プレビューは`REVIEW_REQUIRED_NOT_REGISTERED`でコンパイルできるが、正式ベイクは登録済みレビュー本文との完全一致だけを許可する。生成した定義/契約/因果/出所/派生digestを入力から再生成して全比較し、自己再ハッシュした改変物も拒否する。本文改訂は新しい登録版とその再生実装を伴わせる。

正式成果物はkind `NECROMANCE_STORY_PACKAGE`、usage `GAME_NARRATIVE_DEFINITION_NOT_SAVE`。制作専用`AUTHORING_ONLY_NOT_SAVE`、旧FloorNarrativeBundle、未検閲の設計原稿、保存そのものとは別契約である。パックだけを通常保存として受理しない。実行bindingは正式パックdigestを含む。

12章＋EXの固定因果は採用済みcatalogから再検査する。騎士の殺害、副団長の処刑、先代の人格的解放、第12章の魔王撃破、同じ最終地点でのEX開示と本人所有を保持する。これは後半章の文章・Runtime到達を実証する監査ではない。

## 結果・観測・表示の分離

story/knowledgeは従来の本人結果と観測知識の正本。新しいpresentation.narrativeは正式パックdigest、観測entry、ページ既読集合、スキップ、再開位置、カーソル、NORMAL/FASTを所有する。entryにはsceneId/sourceResultId/siteId/観測revision/使用変数の当時値を保存する。パック全体を保存へ埋め込まない。

AFTER場面は当該コマンドが本人結果を確定した地点でのみ観測する。条件群と結果IDで一度だけ当時の分岐を確定し、後の獲得や解放で過去の単独/所持台詞を差し替えない。導入BEFOREは初期に既知の結縛だけから記録する。番獣BEFOREは当該遭遇のENEMY_PREPAREDと現在のHEAVY公開状態から、一遭遇一回だけ記録する。敗北/撤退による再戦は別遭遇だが、新しい未観測の情報を履歴へ偽造しない。

`projectNecromanceStory(save, CURRENT|HISTORY)`は保存を変更しない。CURRENTは観測済み未読と開いている場面、HISTORYは観測済み履歴だけを返す。未来のsceneId/人物名/件数を返さず、通知件数も観測済みの未読数だけ。公開APIはcheckpointを完全再生してから射影し、外部のviewer/knownFacts/任意パックを受理しない。

`STORY_OPEN(entryId,pageIndex|null)`は観測済みentryの指定ページまたは保存済み位置を開いて既読にする。`STORY_NEXT`は一ページ進め、末尾からは閉じる。`STORY_CLOSE`は位置を保持して閉じる。`STORY_SKIP(entryId)`は当該観測entryの全ページを既読にして閉じる。`STORY_SET_MODE(NORMAL|FAST)`は表示速度の選択だけを保存する。UIのタイマー/読み上げは未接続。スキップ/高速は本文の因果やゲーム操作を代行しない。

表示コマンドも同じproducer/連続seq/receipt/revision/CASを使い、途中保存・二重送信・競合を検査する。報酬、知識、PRNG、CTB、行動数、個体、物語結果を変更せず、ゲームのoutboxも発行しない。保存codecは全コマンドを再実行し、既読やcursorの改変も拒否する。IndexedDBアダプターの実ブラウザー実証は未実施である。

## 旧版と出所

NB-OPENING-1.0.0/schema 1.1.0は旧bindingのまま再生する。読取専用射影では過去のコマンドを旧版で再実行し、各時点の観測/所持状況を復元する。安全点・未決の身体なしで明示`UPGRADE_EXECUTION`した場合だけschema 1.2.0へ進める。初期条件と旧コマンドは変更せず、旧acknowledgedResultIdsを保持する。表示既読を本人結果のacknowledgeから推測しない。旧4版から新しい序盤へ自動変換しない。

レジストリschema 1.1.0に独立narrative構成要素と生成コピー所有を追加した。`sync-necromance-story.mjs`が登録されたコード/入力/catalog/序盤設計/原本から出所を作る。従来foundation/authoringの生成器とdigestを変えない。生成物の直接編集や旧digestの無条件許可はしない。

## API・検証

独立実行APIに`cardinal_compile_necromance_story`、`cardinal_validate_necromance_story`、`cardinal_bake_necromance_package`、`cardinal_project_necromance_story`、`cardinal_audit_necromance_story`を追加した。全入力はapiVersion 1.0.0と厳格形状を要求する。実行resourceは`cardinal://necromance-execution/v1/story-contract`と`story-package`。旧制作APIの予約された同名ベイク操作は従来どおり非対応で、別サーバーへ暗黙転送しない。

`npm run bake:necromance-story -- --output dist/necromance-verification/story-UNIQUE`で新規出力、`--check DIRECTORY`で読取専用の再生成照合を行う。既存出力を上書きしない。`npm run verify:necromance:story -- --output dist/necromance-verification/story-check-UNIQUE`が正式検証入口。

NB3-STORY-AUDIT-1.0.0は従来の通常開始6条件×8seedの48経路を、NORMAL/FAST/SKIPの144組でそれぞれ2回実行する。正規の戦闘/獲得/育成/編成だけから22場面へ到達し、カーソル保存/再開/再送、観測前の名前漏洩防止、本文射影の純粋性を照合する。表示コマンドにより増えるreceipt/revisionと知識の観測revision以外のゲーム状態は旧経路および表示3方式で一致を要求する。操作列/チェックポイント/終端digest/パック/ソース識別を圧縮証跡へ保存する。

gameゲートはNOT_READY。全12章＋EXの文章とRuntime到達、世界時間/CPU、正式な物語魔神化習得、UI/自然進行/実機/実ブラウザー保存はこのパックとヘッドレス到達から推測しない。
