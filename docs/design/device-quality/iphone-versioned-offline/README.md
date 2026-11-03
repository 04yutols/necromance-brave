# Q5: 準備後の実機オフライン再生31

2026-11-03。本人から受領した `battle-device-report 31.json` を変更せず保存した。条件欄は「オフライン」、ブラウザー報告は `online: false`。執行者・通常1回・診断オフで、URL・親子・期待する版は `b03a0b501518`・変更なしで一致した。正常終了し、HP/SP・終了処理・オンライン30と同じ全studyが一致した。

[原本とハッシュ](INPUTS.json)、[各回の監査](REVIEW.json)、[描画間隔](TREND.json)、[配信版の照合](BUILD-CHECK.json)、[オフラインの照合](OFFLINE-CHECK.json) に保存する。準備済みページのオフライン確認手順に基づく実機記録として扱い、入力条件とブラウザーの報告を両方残す。親ページの再読込、通信遮断の状態、同一タブの継続はJSONだけでは独立認証しない。

| 観測 | オンライン30 | オフライン31 |
| --- | --- | --- |
| 読み込み・準備の合計 | 3,403ms | 3,439ms |
| 文書loadの観測まで | 197ms | 204ms |
| load後の準備まで | 3,206ms | 3,235ms |
| P95 | 22ms | 23ms |
| 最大間隔 | 29ms | 37ms |
| 50ms超 | 0/141件 | 0/140件 |

31もこの通常1回は描画の仮基準以内で、DPS開始32ms・敵開始20ms。最初のサンプルまで164msはタップ応答ではない。オンラインとの差は合計+36ms・文書load観測+7ms・load後の準備+29ms。異なる通信条件の単発同士であり、キャッシュの速度改善や安定した性能へ換算しない。以前の長い間隔や復帰後の悪化も解決済みとしない。

資産10件・切り詰めなし。子文書のnavigationはresponseEnd 11ms・loadEventEnd 185msで、同じ文書のiframeリソース所要10msと重複する。これらは加算しない。素材カタログ12ms・リグ18ms・転送量0・収集0msなどは報告値を保持し、0を未取得に置き換えたりキャッシュ命中の保証に使わない。load後の準備3,235msは残件。

30と同じ入力の機種・OS・Safari、UA、親366×693・子390×693・DPR 3。子は前後で安定。iPhone13pro・OS 27.0.1の入力とUAのOS 18_7・Version/27.0.1も保持し、実際のOSは独立認証しない。メモリーnull、電源と熱は未取得。

## 次の確認

通信を戻した同じ修正版のタブで、[別アプリからの復帰と後続1回](../APP-RECOVERY.md) を確認する。中断のJSONと、保存後に同じタブから新しく始める通常1回の完了JSONを分けて取得する。離脱のタイミングを取りやすくする反復3回を使い、2回目の攻撃中に別アプリへ移る。未完了の回を成功へ数えず、約10秒は手順上の条件でありJSONから復帰時間を作らない。

別タブ移動は旧版で確認済みだが、別アプリの実機復帰は別の条件。追加20回・診断・再配信は不要。今回コード・配信は変更せず、実進行・保存・タッチ・画面ロック・長時間・メモリーと熱などのQ5残件は継続する。

```sh
node scripts/review-iphone-quality.mjs docs/design/device-quality/iphone-versioned-offline
node scripts/review-iphone-repeat.mjs docs/design/device-quality/iphone-versioned-offline
node scripts/review-iphone-requested-build.mjs docs/design/device-quality/iphone-versioned-offline docs/design/device-quality/versioned-load-cost/delivery/DEPLOYMENT.json
node scripts/review-iphone-offline.mjs
```
