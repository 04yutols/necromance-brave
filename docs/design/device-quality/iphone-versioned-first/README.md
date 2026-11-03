# Q5: 版付き文書の修正後の実機執行者・通常1回

2026-11-03。本人から受領した `battle-device-report 30.json` を変更せず保存した。執行者・通常1回・診断オフ。今回はURL・親子・記録内の期待する版が依頼した `b03a0b501518`・変更なしで一致した。正常終了し、HP/SP・終了処理・修正前28と既存の同じ敵の全studyも一致した。

[原本とハッシュ](INPUTS.json)、[監査](REVIEW.json)、[描画間隔](TREND.json)、[配信版の照合](BUILD-CHECK.json)、[修正前28との比較](COMPARISON.json) に保存する。旧版だった29は別に保持し、修正後の記録へ数えない。

| 観測 | 修正前28 | 修正後30 | 今回の差 |
| --- | --- | --- | --- |
| 読み込み・準備の合計 | 7,184ms | 3,403ms | -3,781ms |
| 文書loadの観測まで | 3,715ms | 197ms | -3,518ms |
| load後の準備まで | 3,469ms | 3,206ms | -263ms |
| P95 | 28ms | 22ms | 単発同士の観測 |
| 最大間隔 | 51ms | 29ms | 単発同士の観測 |
| 50ms超 | 1/138件 | 0/141件 | 今回は観測なし |

合計の差3,781msの大部分は、修正対象だった文書loadまでの差3,518msに観測された。各版1回・電源や熱・通信とブラウザー状態は未統制で、確定した改善率や安定した短縮量は示さない。子文書のnavigationはresponseEnd 10ms・loadEventEnd 179ms、対象資産9件・切り詰めなし。素材カタログ8ms・リグ14ms、収集0msなどは報告値をそのまま残し、0バイトをキャッシュ命中の証拠にしない。修正版の実行は確認できたが、稼働したService Workerや保存状態は独立認証していない。

P95 22ms・最大29ms・50ms超0件で、この通常1回は描画間隔の仮基準以内。28のPLAYERのHIT中の51msは今回は観測しなかった。DPS開始28ms・敵開始17ms。最初のサンプルまで188msはタッチ応答の値ではない。今回の変更は配信のキャッシュ方針であり、描画間隔の差を直接の修正効果とせず、以前の不安定さや復帰後の悪化も未解決の観測として保持する。

28と30は入力の機種・OS・ブラウザー・Wi-Fi、UA、親366×693・子390×693・DPR 3が一致し、試行前後の子の寸法も安定。29の子390×739とは異なる。iPhone13pro・OS 27.0.1の入力と、UAのOS 18_7・Version/27.0.1は両方保持し、実際のOSは独立認証しない。メモリーnull、電源と熱は未取得。load後の準備3,206msは別の残件。

## 次の実機確認

オンライン再生が完了した同じ修正版のタブを使い、[オフライン再訪](../OFFLINE.md) を通常1回・診断オフで確認する。Wi-Fiとモバイル通信を両方オフにしてから再読込し、条件欄へオフラインと記録して、執行者・通常1回のJSONを保存する。追加20回・診断・再配信は不要。

現在の30はオンラインの隔離再生。実進行・保存・タッチ・代表例外・長時間・離脱復帰・メモリーと熱を含むQ5全体は継続中。今回のアプリコードと配信は変更しない。配信時点の実機未測定フラグは歴史資料として上書きせず、この実機結果を後続の証拠とする。

```sh
node scripts/review-iphone-quality.mjs docs/design/device-quality/iphone-versioned-first
node scripts/review-iphone-repeat.mjs docs/design/device-quality/iphone-versioned-first
node scripts/review-iphone-requested-build.mjs docs/design/device-quality/iphone-versioned-first docs/design/device-quality/versioned-load-cost/delivery/DEPLOYMENT.json
node scripts/review-iphone-versioned-load.mjs
```
