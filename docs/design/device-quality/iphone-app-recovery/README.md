# Q5: 非表示中断32と後続の通常1回33

2026-11-03。本人から `battle-device-report 32.json` と `33.json` を受領し、変更せず保存した。別アプリ切り替えの手順に対する提出として扱うが、条件欄はいずれもWi-Fiで、JSONが直接記録するのは `HIDDEN`。実際の切替先アプリ、同じタブの継続、非表示と復帰の正確な時刻は独立認証しない。

両方とも執行者・通常・診断オフ、`online: true`。URL・親子・期待する版は `b03a0b501518`・変更なしで一致し、オンライン30と同じ全studyだった。[原本とハッシュ](INPUTS.json)、[中断と後続の監査](REVIEW.json)、[後続1回](restarted/REVIEW.json)、[版照合](restarted/BUILD-CHECK.json)、[行動別・読み込みの詳細](DETAIL.json) に保存する。

## 中断した記録32

予定3回のうち1回目は正常終了、HP/SP・終了処理も成功。2回目は最初のサンプルまで80ms、60サンプルを記録して、要求から1,480msで `HIDDEN` による中断だった。最後のサンプルは敵のWINDUP・表示時刻36msで、演出途中の中断を観測できた。3回目は開始しておらず、3回完了とは数えない。

2回目のHP/SP表示照合と終了処理はnullのまま保持する。その後の33の完了から遡って成功にしない。中断した部分にP95 31ms・最大89ms・50ms超1件を記録した。89msはDPS開始付近、再生要求から654msのサンプル。中断回の部分的な統計を通常1回の性能通過と扱わず、非表示・別アプリ操作や熱が原因とも断定しない。

## 後続の通常1回33

正常終了し、HP/SP・終了処理・32やオンライン30の全studyが一致した。P95 22ms・最大30ms・50ms超0/142件で、この1回は描画間隔の仮基準以内。旧版の別タブ復帰後に観測したP95 42〜55msのような悪化は今回の後続1回では観測しなかったが、敵・版・反復数が違い、以前の不安定さを解決済みとはしない。

| 観測 | 32の完了した1回目 | 32の中断した2回目 | 後続33 |
| --- | --- | --- | --- |
| 状態 | 完了 | HIDDENで中断 | 完了 |
| サンプル数 | 141 | 60（途中まで） | 142 |
| P95 | 21ms | 31ms（部分記録） | 22ms |
| 最大間隔 | 34ms | 89ms | 30ms |
| 50ms超 | 0件 | 1件 | 0件 |
| 結果・終了処理 | 成功 | 未取得 | 成功 |

開始時刻の差25,380msは報告同士の開始間隔であり、非表示時間や復帰時間には変換しない。33の最初のサンプルまで190msもタップ応答ではない。

## 読み込みと条件の違い

32は文書load観測229ms・load後の準備3,192ms・合計3,421ms。33は222ms・5,315ms・合計5,537ms。文書load前の待ちの増加ではなく、load後の区間が+2,123ms増えている。33の素材カタログ8ms・リグ15msなどの値は保持し、残りを純粋なCPU・GC・熱の時間に換算しない。転送量0や0msからキャッシュ命中も断定しない。準備約5.3秒と中断回の89msは残件。

親の寸法は366×693から366×605、子は390×693から390×645へ変わった。各試行の前後は安定、DPR 3、UA・入力の機種・OS・Safariは一致するが、制御した性能比較ではない。入力のiPhone13pro・OS 27.0.1とUAのOS 18_7・Version/27.0.1は両方保持し、実際のOSは独立認証しない。メモリーnull、電源・熱は未取得。

## 次の確認

別アプリの手順を繰り返さず、同じ版で [画面ロックからの復帰](../SCREEN-LOCK.md) へ範囲を広げる。中断JSONを保存してから、同じ画面で通常1回を完了したJSONを別に保存する。追加20回・診断・再配信は不要。今回コード・配信は変更しない。

固定記録の中断と後続完了であり、実進行の保存・二重精算・タッチ・長時間・メモリーや熱などを含むQ5全体は継続中。

```sh
node scripts/review-iphone-quality.mjs docs/design/device-quality/iphone-app-recovery/restarted
node scripts/review-iphone-repeat.mjs docs/design/device-quality/iphone-app-recovery/restarted
node scripts/review-iphone-recovery.mjs docs/design/device-quality/iphone-app-recovery
node scripts/review-iphone-requested-build.mjs docs/design/device-quality/iphone-app-recovery/restarted docs/design/device-quality/versioned-load-cost/delivery/DEPLOYMENT.json
node scripts/review-iphone-app-recovery.mjs
```
