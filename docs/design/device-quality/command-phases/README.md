# Q5: 初回コマンドの分解と演出準備の素材コピー削減

[修正後の実機記録](../iphone-progression-journal-first/README.md) に残った136msの間隔を調べるため、実ゲームのコマンド経路をローカルで分解した。[監査](REVIEW.json) に原本のハッシュ、変更したソースのハッシュ、比較結果を保存する。これは `7fc36ee` を基点にした配信前のローカル検証記録。後続で [本人限定のSite版13](delivery/README.md)・実装 `ab517a7cfbd9` として配信した。ローカル監査の旧配信フラグは当時の履歴として保持し、現在の配信状態は [配信監査](delivery/REVIEW.json) を参照する。実機の136msが解消したとは扱わない。

後続の [新版の実機記録](../iphone-command-preparation-first/README.md) で7勝・帰還・保存の一致を確認した。戦闘14操作の最大55ms、同じ敵IDへの最初の攻撃33msで、旧136msはこの区間で再発していない。最初の敵はミミックで条件も変わっているため、安定した改善量は未認定。後続で [二形態の観測版14](../boss-phase-observation/delivery/README.md) を配信した。次は階層主に挑めるタイミングの実機記録で、初回コマンドの再提出や計測のための追加周回は今は求めない。

## 計測した範囲

`progression-device.html?commandProfile=1` をループバックで開いた場合だけ、処理の段階と描画CPU内訳を記録する。一般のゲーム入口、通常の計測入口、外部ホストでは有効にならない。公開用の計測JSONの形式は変えず、診断の記録は `window.__necromanceCommandProfile.read()` からローカルで取得する。

入力処理、同期の `GameRuntime.advance`、チェックポイントを含む `persist`、結果の準備、演出準備、各描画フレーム、終了処理、最終画面の更新、計測器の終了を別にした。演出準備はさらに、イベントの整理・敵の反応・人物ごとのレシピ・再生計画・光・属性の出力に分けた。非同期の区間は待ちも含み、入れ子の区間を足してCPU時間としない。最終画面更新は同期部分を記録し、素材の初期読み込みや非同期の再マウント完了全体の測定とはしない。コールバック間隔は実際に表示されたFPSや物理的なタップ応答とは区別する。

既存の登録処理で作った同じ初期セーブを、新しいブラウザーのコンテキストで診断オフ／オンに読み込んだ。自然なルート選択から最初の戦闘を行い、各操作後の全保存と再読み込み後の保存を照合する。シードは4260564952だがLv.1からの制御した区間であり、実機のLv.8・50番の精鋭戦の完全な再現ではない。前後とも戦場の素材準備完了を待ち、演出は通常、390×844、動きを抑える設定はオフ。Service Workerはテストで無効にしている。

## 分かった負荷と修正

最初の大分類は [Chrome](local/chromium-actual-command.json)・[デスクトップWebKit](local/webkit-actual-command.json) を同時に実行したため、絶対的な性能比較には用いない。その後、Chromeを単独で [細分化](local-detailed/chromium-actual-command.json) し、[CPUプロファイル](local-cpu/chromium-actual-command.json) も別に取得した。DPSのレシピ初生成に約173〜175msが集中し、CPUのスタックは `CardinalCombatPresentation.study` からの `CardinalSwordStudy` の生成を指した。

この生成では約5.37MBの全カタログをコピーしていたが、そのクラス自身が参照するのは敵の寸法と、各行で最初に不透明になる画素の位置だった。Nodeでの全カタログのコピーも約161〜185msだった。そこで、IDLE・HURT・RECOVERの寸法と各行の輪郭だけを独立した数値配列として作り、全人物・武器・敵画素の再コピーを削除した。元データの変更が既存の動作へ入り込まないよう、参照共有にはしていない。

画素を使う描画は従来の検証済み `CardinalPixelStudio` が担当する。入力検証、レシピの版とダイジェスト、剣技の時計、接点の探索順と12行のフォールバック、出力配列の独立性を保持する。ダメージ・CTB・乱数・報酬・ゲーム保存は変更していない。

## ローカルの結果

| 対象 | 修正前 | 修正後 |
| --- | --- | --- |
| Chrome・演出開始前の準備 | 174.5ms | 約7.3ms |
| Chrome・DPSレシピの初生成 | 約172.9ms | 約6.0ms |
| Chrome・コールバック最大間隔 | 182.5ms | 約17.7ms |
| WebKit・演出開始前の準備 | 79ms | 8ms |
| WebKit・コールバック最大間隔 | 90ms | 22ms |

Chromeの詳細比較は他の試験と並行させずに実行した。WebKitの修正前はChromeと並行、修正後は単独なので、表は条件の異なる個別の観測値として残す。診断の負荷も含み、各版・各ブラウザー1条件で、安定した短縮率やiPhoneの性能改善へ換算しない。ブラウザーの厳密な版番号はこの診断成果物では未記録。

前後・両ブラウザー・診断オフ／オンで全保存のSHA-256は `984e52f9f33b95b4c289ce3cadde44ef64d2faf0f44fd0ab3e9c62ad5ab2fb89` に一致し、再読み込み後も同じ。制御したローカル保存であり、利用者の実機の勝利数へ加算しない。

[修正前の基準](outline/before.json) と [比較結果](outline/after.json) では、27種の敵・7動作条件・6時刻、計1,134フレームでレシピ・画素・人物画素・動作・接点・敵の位置が一致した。空白行と上下への探索、入力カタログの変更からの独立性、不正な画素の拒否も検証し、関連エンジン40件が成功。ChromeとデスクトップWebKitの新しい診断検証は各3件が成功した。さらに [実画面の固定再生](fixed/after/) は5種の敵・2画面幅・3時刻、計30場面で既存のcanvas画素・接点・HP/SP・時計・戦闘記録と一致。固定再生10件と、診断器・省略・オフライン・素材不取得・離脱・遅延フレームの7件、計17件が成功した。

本人限定の配信と、保存・記録の移行を含む配信用WebKit8件、旧入口・オフライン関連4件が完了した。[新しい入口の最初のコマンド](../iphone-command-preparation-first/README.md) の提出確認も一区切り。次は階層主二形態のローカル計測準備へ進み、追加JSONや20戦はいったん求めない。実機136msの原因・改善量、階層主二形態、長時間・メモリー・熱などは未確定で、Q5は継続中。

```sh
node scripts/review-sword-outline.mjs after
node scripts/review-command-phases.mjs
COMMAND_PROFILE_EVIDENCE_DIR="$PWD/docs/design/device-quality/command-phases/preflight" npm test -w @necromance/ui-client -- --config playwright.command-profile.config.ts
COMMAND_PROFILE_BROWSER=webkit COMMAND_PROFILE_EVIDENCE_DIR="$PWD/docs/design/device-quality/command-phases/preflight" npm test -w @necromance/ui-client -- --config playwright.command-profile.config.ts
```

`outline/before.json` は変更前の実装で取得した基準で、スクリプトは既存の基準を上書きしない。
