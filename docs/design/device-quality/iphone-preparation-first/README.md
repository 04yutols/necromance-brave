# Q5: 素材スタジオ共有後の実機通常1回

2026-11-03。本人から受領した `battle-device-report 27.json` を変更せず保存した。ワイバーン・通常1回・診断オフ。親子・期待する版は `d64b348dec26`・変更なしで一致し、正常終了、HP/SP・終了処理も成功した。26・22・23の全studyと一致する。

[原本とハッシュ](INPUTS.json)、[監査](REVIEW.json)、[描画間隔](TREND.json)、[26との比較](COMPARISON.json) に保存する。開始時の素材検証の重複を削減した後、読み込み合計とload後の準備が今回の1回では短かった。

| 観測 | 修正前26 | 修正後27 | 今回の差 |
| --- | --- | --- | --- |
| 読み込み・準備の合計 | 5,689ms | 3,533ms | -2,156ms |
| 文書loadの観測まで | 1,374ms | 313ms | -1,061ms |
| load後の準備まで | 4,315ms | 3,220ms | -1,095ms |
| P95 | 30ms | 22ms | 単発同士の観測 |
| 最大間隔 | 69ms | 38ms | 単発同士の観測 |
| 50ms超 | 2/133件 | 0/140件 | 今回は観測なし |

文書読込側も1,061ms変わっており、合計の差全てを素材共有の効果としない。各版1回、電源・熱・通信・キャッシュの状態は未統制。安定した短縮量や確定した改善率として扱わない。load後の準備3,220msは残るが、純粋なCPU時間とは区別する。

資産9件・切り詰めなし、素材カタログとリグは子文書時刻297〜303ms・各6ms。ブラウザー報告の転送量0は保持し、キャッシュ命中とは断定しない。文書loadは子時刻298ms、親のload観測は開始から313msであり、親子の時刻原点を混ぜてCPU時間を計算しない。メタデータ収集は報告1msを別に記録する。

P95 22ms・最大38ms・50ms超0件で、この通常1回は描画間隔の仮基準を満たした。26でPLAYERのHIT中に観測した69ms・57msは今回はなく、DPS開始は30ms。最初のサンプルまで175msはタッチ応答ではない。以前の同一版での悪化や今回の単発の差から、復帰後の性能や熱の問題を解決済みとはしない。

子は前後とも390×693・DPR 3で26と同じ。親は366×692で、26の366×693から高さ1pxが違う。機種・OS・ブラウザー入力とUAは同じだが、通信欄は `wifi` と `Wi-Fi` で表記が異なる。入力はiPhone13pro・OS 27.0.1・Safari、UAはOS 18_7・Version/27.0.1をそのまま残す。端末や実際のOSは独立認証しない。メモリーnull・電源と熱は未取得。

## 次の確認

ワイバーンの追加20回や処理別診断は求めない。同じ [本人限定ページ](https://necromance-brave-iphone-probe.pebblydance.chatgpt.site/iphone-d64b348dec26) で敵を「執行者」に変え、通常・1回・処理別記録オフのJSONを1つ取得する。`SKEL_DEMON` の大型敵への範囲拡大であり、階層主二形態の確認とは別。

現行版の大型敵はローカル固定時刻の画像と戦闘結果を検証済みだが、実機の現在の版では未確認。以前の大型敵の悪い値と違う敵・版・条件を混ぜず、版・レシピ・時計・終了結果を照合してから、長い間隔があれば具体的な処理へ絞る。素材準備3.2秒は残件として保持する。今回、アプリのコード・配信は変更しない。

```sh
node scripts/review-iphone-quality.mjs docs/design/device-quality/iphone-preparation-first
node scripts/review-iphone-repeat.mjs docs/design/device-quality/iphone-preparation-first
node scripts/review-iphone-loading.mjs docs/design/device-quality/iphone-loading-first docs/design/device-quality/iphone-preparation-first
```

実進行・保存・タッチ・代表例外・長時間・復帰後の性能・メモリーと熱を含むQ5全体は継続中。
