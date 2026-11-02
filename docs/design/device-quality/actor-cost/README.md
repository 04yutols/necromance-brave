# Q5: 味方描画の未使用合成を削減

2026-11-02。[通常20回の実機記録](../iphone-normal-20/README.md) は全回完了したが、P95の仮目標33ms以内は8/20回だった。50ms超20件中19件がDPS開始付近に重なるため、行動開始と味方描画を調べた。

## 変更

LiveBattleSceneは人物・敵の部品と姿勢を使用するが、従来の取得口は背景と全層を合成した完成画像も毎回作っていた。`renderLayers` を追加して、必要な部品と姿勢だけを取得する。既存の `renderFrame` は同じ部品を従来順に合成し、旧版レシピの出力も保つ。

各行動の初回には、接点と敵の配置を得るために命中場面の完成画像を生成していた。`impactReference` で従来と同じ検証・命中姿勢・対象の境界から座標を求め、不要な人物画像・演出・全画面合成を省く。この処理は従来と同じ行動開始時に実行する。計測窓の前へ移す対応ではない。

診断には `actorReference` と `actorEffects` を追加した。旧記録にない区間は未取得のnullとし、0msとは扱わない。通常利用で診断を有効にしない。

## 検証

- 版1〜3、四役、七主武器、四対象、複数の副装備を含む336レシピ・1,680場面で、完成画像・全層の画素ハッシュと姿勢・座標が変更前後で一致。部品取得と命中参照も元の結果と一致した。
- Chromeの五対象・二画面サイズ・三時刻の30画像と、実戦記録・終了状態・レシピ・表示時計が比較元と一致。390幅のワイバーンと320幅の執行者の実画像でも人物・接点・数字・HUDを確認した。
- エンジン関連20件、Chrome関連31件、デスクトップWebKit関連18件、UIとエンジンのビルド・マスタ整合が成功。既存の実機監査6資料も過去の値を保った。配信用成果物の確認は配信記録へ残す。

固定入力を温めたローカルNodeの平均は、部品取得が従来の完成画像生成21.85msから10.33ms、命中参照が22.06msから7.79msだった。実機のフレーム間隔ではない。Chromeの単発診断も収録したが、サンプル時刻・個数と計測区間の分割が異なるため、そのまま実機の改善率にしない。[照合結果](REVIEW.json) に制約を含めて保存する。

## 再現資料

`before/engine.json` と `after/engine.json` は旧出力との一致、`before/chromium-*-cpu.json` と `after/chromium-*-cpu.json` は予備診断。実画面の比較元は `../render-cost/before/`、今回の画像と記録は `after/`、操作確認は `regression/` に保存する。過去の証拠は上書きしない。

```sh
node scripts/audit-actor-layers.mjs after
node scripts/review-actor-cost.mjs
node scripts/review-iphone-quality.mjs docs/design/device-quality/iphone-normal-20
node scripts/review-iphone-repeat.mjs docs/design/device-quality/iphone-normal-20
```

## 次の実機確認

更新版 `6f55eefdcf3d` をSitesスキルで本人限定のまま配信した。[更新版の入口](https://necromance-brave-iphone-probe.pebblydance.chatgpt.site/iphone-6f55eefdcf3d) を同じiPhone・Safariで開き、ワイバーン・通常・20回・診断オフを再測定する。配信用WebKitの4件が成功し、旧キャッシュからの更新も確認した。配信情報は [記録](delivery/DEPLOYMENT.json) に保存する。

配信済み資産を認証付きローカル中継で取得し、デスクトップWebKitでも通常1回の完了、親子と期待する版の一致、変更なし、HP/SPと終了処理の一致を確認した。`live-after.json` と画像へ保存する。これはSafari実機のログイン・性能の検証とは区別する。

配信時点の記録では実機性能は未測定だった。その後、[更新版の実機通常20回](../iphone-actor-20/README.md) を受領し、全回正常終了、P95 18〜24msで全20回が仮目標33ms以内だった。50ms超は初回の90msが1件。次は同じ版のFAST20回へ進む。実進行20戦、タッチ操作、保存、離脱復帰、メモリー・発熱、SKIPと初回の負荷は後続に残る。Q5は継続中。
