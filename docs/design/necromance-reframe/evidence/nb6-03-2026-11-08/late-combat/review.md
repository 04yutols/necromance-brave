# NB6-03 深度96と100のテンポ

深度96・100では、指示予約を実行していない死霊の通常の自律行動を48 ms間隔で続ける（従来は320 ms）。命中・防御・支援・無効の結果だけの手番は演出を再生せず、確定のたびに保存して文字で表示する。主人公の行動、敵の予兆と結果、妨害、状態異常、指示、決着は従来の320 msを使う。

玉座の画面では、魔王の構え、対象、発動までのCTB、妨害の可否を行動欄と同時に表示する。装備した妨害技を先頭に置き、主要な技を画面内に収めた。味方を守る技は構えの対象を初期選択し、状態タブから対象を選び直せる。魔王のHPは割合で示し、戦闘結果の文字は下部の保存表示に残す。

IndexedDBの競合検査は、同じトランザクションで読み出した記録と直前の保持内容を構造のまま比較する。比較のたびに保存本体とバックアップ全体を再シリアライズしてハッシュ化していた処理をやめた。

[戦闘演出の契約](../../../../../specs/necromance_battle_presentation_spec.md)

[保存とイベントの契約](../../../../../specs/necromance_save_event_contract_spec.md)

## 検証

`presentation-ui` プロファイルの12ステップがすべて通過し、`lateCombatUi` と `presentationUi` は `PASSED`。

NB6-02の全編操作列から深度96と100の戦闘を切り出し、Chrome（320×568）で再生した。

| 深度 | 操作 | うち自律 | 入力から操作復帰 p50 / p95 | 自律の待ち p50 / p95 | 確定からIndexedDB完了 p50 | 保存完了からDOM反映 p50 |
|---|---|---|---|---|---|---|
| 96 | 96 | 83 | 788 / 1292 ms | 62 / 346 ms | 9 ms | 3 ms |
| 100 | 128 | 107 | 754 / 1143 ms | 65 / 350 ms | 11 ms | 4 ms |

両深度とも、戦闘途中の再読込から再開でき、最終保存は正規ランタイムの再生結果と一致した。ページエラーはない。自律の待ちのp95が約350 msなのは、予兆・妨害・状態異常などの通常間隔の手番が含まれるため。

通常開始からEXまでのChrome通しでは590件の操作、13区分の章別集計、合計値がNB6-02と一致した。最終digestは変わった。差分は操作530と537の2件だけで、魔王戦の `NRA_HERO_GUARD` の対象が主人公から、魔王の構えの対象の死霊へ変わった。今回の初期選択の変更によるもの。

保存競合は、ライフサイクル試験の同一世代への二重書込み拒否と、Chromeの別タブ競合後の再読込で確認した。

[魔王戦の画面（320×568）](run/late-combat-ui-tests/browser-artifacts/tests/necromance-late-combat-lat-35374-e-normal-route-at-depth-100/monarch-320x568.png)

[全編通しの魔王戦](run/opening-ui-tests/browser-artifacts/tests/necromance-opening-normal--f78be-sor-and-return-in-IndexedDB/campaign-monarch-battle-320x568.png)

[深度96の計測](run/late-combat-ui-tests/browser-artifacts/tests/necromance-late-combat-lat-46a5b-le-normal-route-at-depth-96/depth-96-timing.json)

[深度100の計測](run/late-combat-ui-tests/browser-artifacts/tests/necromance-late-combat-lat-35374-e-normal-route-at-depth-100/depth-100-timing.json)

[実行報告](run/report.json)

[照合結果](verification.json)

## 残件

変更前の計測値は今回の実行に含まれない。同じ魔王戦で戦い方を変えた試行では、防護を繰り返す経路が強撃を軽減できずに敗北した。防護が構えの発動に間に合う時機の調整は別に扱う。死霊・ボスの素材、魔神化への初版素材の適用、実機の手触りは今後確認する。NB6-03は `IN_PROGRESS`、gameゲートは `NOT_READY`。
