# Q5: 非表示中断34と後続の通常1回35

2026-11-03。本人から `battle-device-report 34.json` と `35.json` を受領し、変更せず保存した。画面ロックの手順に対する提出として扱うが、条件欄はWi-Fiで、JSONが直接記録するのは `HIDDEN`。ロック操作、同じタブの継続、非表示・復帰の時間は独立認証しない。

執行者・通常・診断オフ、`online: true`。両方ともURL・期待する版・親子は `b03a0b501518`・変更なしで一致し、オンライン30・後続33と同じ全studyだった。[原本とハッシュ](INPUTS.json)、[中断と後続の監査](REVIEW.json)、[後続1回](restarted/REVIEW.json)、[配信版の照合](restarted/BUILD-CHECK.json)、[詳細](DETAIL.json) に保存する。

34は予定3回のうち1回目が正常終了し、HP/SP・終了処理も成功。2回目は最初のサンプルまで92ms、63サンプルを記録して要求から2,013msで `HIDDEN` 中断。最後のサンプルは敵のWINDUP・表示時刻94msで、演出途中の中断を観測した。中断回の結果・終了処理はnull、3回目は未開始のまま保持する。途中までの統計はP95 28ms・最大39ms・50ms超0件だが、通常1回の通過には数えない。

35は後続の通常1回が正常終了し、HP/SP・終了処理が成功。P95 23ms・最大31ms・50ms超0/140件で、この1回は描画の仮基準以内だった。34の完了した1回目はP95 27ms・最大41ms・50ms超0/137件。中断32の89msは今回観測しなかったが、以前の不安定さを解決済みとはしない。

文書load観測まで／その後の準備／合計は34が226ms／3,451ms／3,677ms、35が269ms／3,424ms／3,693ms。前回33の準備5,315msより短かったが、各1回で熱・電源・ブラウザー状態は未統制。ロックの効果や安定した改善率には換算しない。開始時刻の差67,218msもロック時間・復帰時間ではない。最初のサンプルまで186msはタップ応答ではない。

親366×693・子390×693から、後続は親366×605・子390×645へ変わった。各試行の前後は安定、DPR 3。35と33の後続の寸法は同じだが、制御した性能比較ではない。入力iPhone13pro・OS 27.0.1・SafariとUAのOS 18_7・Version/27.0.1を保持し、実際のOSは独立認証しない。メモリーnull、電源・熱は未取得。資産時刻や転送量0からキャッシュ命中、純粋なCPU・通信時間を補完しない。

## 次の工程

現行の隔離再生でオンライン・オフライン・非表示中断と後続完了の提出は一巡した。固定再生の追加20回や同じ離脱手順の再試行は求めない。次は実際の操作・保存・連戦へ切り替えるため、[実進行と保存のローカル予備確認](../real-progress-preflight/README.md) を進めた。本人限定の現在のページは固定再生専用であり、実進行20戦や実保存を測定済みにはしない。

ローカルの一巡と保存関連はChrome・デスクトップWebKitの対象各4件を確認した。実機の進行用計測入口、実際のタッチ、保存と再読込、代表敵・二形態、20戦と後続60戦、メモリーや熱は未完了。素材準備3〜5秒台と過去の89msも残件。今回、ゲームのソースと配信は変更しない。

```sh
node scripts/review-iphone-quality.mjs docs/design/device-quality/iphone-screen-lock/restarted
node scripts/review-iphone-repeat.mjs docs/design/device-quality/iphone-screen-lock/restarted
node scripts/review-iphone-recovery.mjs docs/design/device-quality/iphone-screen-lock
node scripts/review-iphone-requested-build.mjs docs/design/device-quality/iphone-screen-lock/restarted docs/design/device-quality/versioned-load-cost/delivery/DEPLOYMENT.json
node scripts/review-iphone-screen-lock.mjs
```
