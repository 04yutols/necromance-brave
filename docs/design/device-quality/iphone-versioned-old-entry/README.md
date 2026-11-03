# Q5: 再提出29は旧版の入口

2026-11-03。本人から受領した `battle-device-report 29.json` を変更せず保存した。執行者・通常1回・診断オフで正常終了し、HP/SP・終了処理・28と既存の同じ敵の全studyが一致した。

親子と記録内の期待する版はすべて旧版 `d64b348dec26`・変更なしで一致する。一方、今回依頼した版は `b03a0b501518`。URLも `/iphone-d64b348dec26` のため、版付き文書のキャッシュ方針を修正した版の測定としては扱わない。更新版の効果がなかったとも、更新経路が壊れたとも、このJSONだけでは判断できない。

[原本とハッシュ](INPUTS.json)、[統計と結果の監査](REVIEW.json)、[配信記録との版照合](BUILD-CHECK.json) に保存する。`measuredSourceMatchesExpected: false` と `eligibleAsRequestedReleaseMeasurement: false` を明示し、修正後の実機未測定は維持する。`requireMatchedBuilds: false` は内部の版一致を省略するためではなく、依頼した版とは違う記録を旧版として保存するため。別の版照合で親子・記録内の期待する版の一致も検証する。現在版一致を要求する反復集計の条件は緩めない。

描画は134サンプル、P95 29ms・最大49ms・50ms超0件。これは旧版のこの1回の観測で、今回の修正の通過には変換しない。DPS開始30ms・敵開始42ms、最初のサンプルまで176msはタッチ応答の値ではない。旧版での過去の長い間隔や安定性も解決済みとしない。

読み込み9,003msは文書load観測まで3,672ms・その後の準備5,331ms、メタデータ収集1ms。資産10件・切り詰めなしで、素材カタログ9ms・リグ15ms、転送量0などは報告値として残す。旧版28の合計7,184msとの差1,819msは、load観測-43ms・load後の準備+1,862msに分かれる。新しいキャッシュ方針の結果や、通信・CPU・熱・キャッシュ命中の確定値にはしない。

親子とも390×739・DPR 3、子は前後で安定。28の親366×693・子390×693とは条件が変わっており、同一条件での速度比較ではない。入力のiPhone13pro・OS 27.0.1・Safari・Wi-FiとUAのOS 18_7・Version/27.0.1を保持する。実際のOSは独立認証しない。メモリーnull、電源と熱は未取得。

## 再確認する入口

[修正版の入口](https://necromance-brave-iphone-probe.pebblydance.chatgpt.site/iphone-b03a0b501518) を新しいSafariタブで開き、アドレス末尾が `iphone-b03a0b501518` であることを確認する。画面下部の記録情報のビルドも `b03a0b501518` が対象。`d64b348dec26` のタブからは今回の修正の確認を始めない。

「iPhone実機・Safari」「執行者」「通常」「1回」「処理別記録オフ」でJSONを1つ取得する。追加20回や再配信は不要。今回、アプリのコード・配信・過去の配信記録は変更せず、修正版の実機確認とQ5の残件は継続する。

```sh
node scripts/review-iphone-quality.mjs docs/design/device-quality/iphone-versioned-old-entry
node scripts/review-iphone-requested-build.mjs docs/design/device-quality/iphone-versioned-old-entry docs/design/device-quality/versioned-load-cost/delivery/DEPLOYMENT.json
```
