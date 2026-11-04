# Q5: 計測ログの追記保存と上限による脱落の修正

[続きの実機記録](../iphone-progression-long/README.md) は保存上49戦目まで進み、前回と合わせて48戦の勝利を直接確認できた。一方で計測ログが上限に達し115件が脱落した。各イベントで履歴全体をJSON化して同期保存する反復もあったため、計測器だけを修正した。

[追記ログ修正を最初に配信した入口](https://necromance-brave-iphone-probe.pebblydance.chatgpt.site/progression-f0b5df0b2cd3) はビルド `f0b5df0b2cd3`、Site版12。[配信記録](delivery/DEPLOYMENT.json) にソースとアーカイブ・成功状態・本人1名／グループなし／外部共有なしを保存する。ゲーム保存のDB名を保持し、既存の進行から再開する。戦闘・能力値・報酬・通常の保存ロジックは変更しない。

## 保存方法

新しい計測JSONは `progression-device-report-2`。イベントは計測用の別IndexedDBへ非同期で追記し、ゲームの保存アダプターへ書き込まない。毎イベントの全履歴のJSON化と1,200件の切捨てを廃止した。sessionStorageには計測セッションのID・条件などの小さいメタデータだけを、開始と条件変更で保存する。

照合して再読み込みするときは、計測の追記完了を待ってから遷移する。JSON保存時も追記完了を待ち、保存した記録を読んで出力する。計測保存が失敗した場合は、エラーと未保存件数を明示し、メモリーに残っている記録をJSONへ出力できる。強制終了・予期しない離脱で未完了の末尾まで必ず保管できるという保証はしない。

旧v1の計測メタデータが同じタブにあれば、条件と最後のチェックポイント、旧記録の件数・脱落数を継続情報として保持し、新しい計測セッションを作る。旧sessionStorageの原本を削除・上書きせず、旧記録を新ビルドの観測として混ぜない。ゲームの端末保存は継続する。別タブでは条件を改めて選ぶが、同じ端末のゲーム保存から再開できる。

旧ログの脱落115件と、前回提出の108件でも覆えない7件の空白は復元していない。移行後のJSONで `droppedRecords: 0` でも、旧記録まで完全になったという意味ではなく、旧脱落数は継続情報に残す。

## 検証

Chrome・デスクトップWebKit各8件が成功。登録→実戦→帰還→保存照合→再読み込み、別タブ競合、通常入口で計測なし、起動中の出力防止に加え、次を確認した。[予備監査](preflight/REVIEW.json) にハッシュを保存する。

- 1,800回の合成クリックによる記録を、再読み込み後も脱落0で保持した。合成入力は測定器の検証であり、実進行の戦闘数やiPhoneの性能へ加算しない。
- この試験のsessionStorageへの計測メタデータ書込みは3回、各246文字。操作ごとの全履歴の同期保存を行わない。
- 旧1,200件・脱落115件の計測データを読み込んでも、旧ログと既存のゲーム保存を保持した。
- 計測DBだけの保存失敗を注入し、失敗と未保存件数がJSONに出て、ゲームの保存を継続できることを確認した。端末全体の容量不足の完全な耐性を認定した結果ではない。

配信用WebKitの7件（通常ゲーム入口1件は配信範囲外で除外）と、既存の固定再生・オフライン・版付きキャッシュなどの4件も成功。[配信用監査](packaged/REVIEW.json) と `legacy/` に保存する。旧版の入口と関連34ファイルはバイト単位で保持し、新しい版付き入口と必要な資産を追加した。一般の `progression-device.html` と配信用Workerは更新する。公開範囲は本人限定を保持する。

実機記録の監査では、先頭が欠けた窓を完全な履歴とみなさず、終了のない43番を直接観測の勝利に加算しない。保存のアンカーが違えば接続せず、同じ戦闘の重複と矛盾を検出する。関連のNode検証9件も成功。

## 修正後の実機確認と次の作業

[修正後の実機JSON](../iphone-progression-journal-first/README.md) を受領し、保存版311から進行を引き継いだ1戦・帰還・再読み込みを確認した。50番の精鋭戦に勝利し、所持9,121Col・保存版320が次ページと2回のEXPORTで一致。記録56件、脱落・未保存・記録エラーは0件だった。今回の短い区間の確認であり、iPhoneで1,200件超の保持を検証したとは扱わない。

初回攻撃に最大136msが残り、旧140msの解消や同期書込み除去の性能効果は確定しない。ローカルの固定再生1件では136msを再現しなかった。ローカル調査を優先して追加JSONを一時見送り、[初回コマンドを分けたローカル調査](../command-phases/README.md) で、DPSのレシピ初生成にある全素材コピーを輪郭の保持へ修正し、表示と全保存の一致を確認した。後続で [本人限定の版13](../command-phases/delivery/README.md) へ配信した。[新版の実機5](../iphone-command-preparation-first/README.md) の7勝・帰還・保存まで確認し、最初のコマンドの提出確認は一区切り。後続で [二形態の観測](../boss-phase-observation/delivery/README.md) を本人限定版14へ配信した。次は階層主に挑めるタイミングの実機記録。未解放なら計測用の追加周回は今は求めない。階層主二形態、長時間のメモリー・熱、物理的なタッチの反応なども残り、Q5全体は継続中。

```sh
PROGRESSION_EVIDENCE_DIR="$PWD/docs/design/device-quality/progression-journal-fix/preflight" npm test -w @necromance/ui-client -- --config playwright.progression-device.config.ts
REAL_PROGRESS_BROWSER=webkit PROGRESSION_EVIDENCE_DIR="$PWD/docs/design/device-quality/progression-journal-fix/preflight" npm test -w @necromance/ui-client -- --config playwright.progression-device.config.ts
node scripts/review-progression-journal.mjs
node scripts/review-progression-journal.mjs docs/design/device-quality/progression-journal-fix/packaged
```
