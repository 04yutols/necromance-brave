# 本番UIの死霊編成と再構成

2026年11月22日。主人公に同行する死霊の枠と所持一覧を縦に並べ、先に出撃枠の空きと所持数を見られるようにした。空き枠から待機中の候補を開き、出撃枠の個体から方針やHP・SPを開ける。各行に既存の種別の絵、名前、一覧番号、レベル、状態、方針を表示する。番号は所持一覧内で個体を見分ける表示であり、保存と操作には正規の個体IDを使う。

- [12体所持と出撃3枠 320×568](checks/capacity-320.png)・[文字200%](checks/roster-320-text-200.png)
- [同じ核からの再構成](checks/reconstruct-320.png)・[通常の編成 390×844](checks/roster-390.png)・[マップでの出発前確認](checks/map-return-390.png)
- [検証結果](verification.json)・[実行コマンド](run/commands.json)・[確認したビルド](inputs.json)

「出撃に加える」「出撃から外す」で現在の流派を保ったまま `PREPARE` を確定する。編成の可否は正規Runtimeから取得する。詳細は元の絞り込みを保ち、「一覧へ戻る」で同じ個体へフォーカスを戻す。方針の選択は下書きとして扱い、「選んだ方針を確定する」で `PREPARE_TACTICS` を実行する。 [RosterBinderComponent](../../../../../../../packages/ui-client/src/necromance/components/RosterBinderComponent.ts)・[PreparationViews](../../../../../../../packages/ui-client/src/necromance/PreparationViews.ts)・[OpeningApp](../../../../../../../packages/ui-client/src/necromance/OpeningApp.ts)

離散中の表示に再構成の対象と条件を置く。安全点で `RECONSTRUCT` を確定すると、同じ核・個体・成長・方針でHPとSPが戻る。再構成後も同じ個体を表示する。出撃の可否、費用、資源の更新はRuntimeの結果を使う。 [Runtime](../../../../../../../packages/core-runtime/src/necromance/NecromanceRuntime.ts)

通常開始から死霊を獲得し、方針と編成を確定して選択済みの王都の入口へ出発し、再読込と帰還で同じ個体・成長・方針を照合した。12体は正規Runtimeで獲得を再生した保存から検証した。320×568の通常文字で出撃3枠、一覧の先頭3体、絞り込みとページ切替が同時に見える。文字200%では横にはみ出さず縦にスクロールして操作できる。 [通常開始から再出撃・帰還 320×568](run/normal-320.json.gz)・[390×844](run/normal-390.json.gz)・[12体の一覧番号](run/capacity-320.json.gz)・[安全点での再構成](run/reconstruction-320.json.gz)

補足で実行した従来の序盤総合テストは、変更前 `7b23790` と今回の調整中のビルドの両方で、街道の「寄り道」を探す表示検査で停止した。画面には同じ目的地が「殻の跡が続く横道」と表示された。 [変更前の報告](run/opening-baseline.json.gz)・[今回の補足報告](run/opening.json.gz)

UR-10の次は勇者本人の成長と死霊術による連結補正の表示。初見の操作評価とiPhone Safari実機はUR-14で行う。
