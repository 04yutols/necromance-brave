# 本番UIの鍛冶確認と保存結果

2026年11月22日。武具を選んで「鍛冶で強化・分解する」を開き、操作ごとの下部パネルで内容を確認する。強化は対象と段階、費用・手持ち、主な能力差を同時に表示する。18能力は必要なときに展開する。分解は失う武具、受け取るColと研究残滓、現在の所持を表示する。閉じると同じ武具へ戻る。

- [強化の確認 320×568](checks/upgrade-320.png)・[390×844](checks/upgrade-390.png)・[文字200%](checks/upgrade-320-text-200.png)
- [分解の確認](checks/dismantle-320.png)・[強化の結果](checks/upgraded-320.png)・[分解の結果](checks/dismantled-320.png)
- [検証結果](verification.json)・[実行コマンド](run/commands.json)・[確認したビルド](inputs.json)

確認を開く操作は閲覧として扱う。費用、次の能力値、分解の受取は `NecromanceEquipmentRules` から取得する。実行可否はRuntimeの事前評価から得て、費用不足、安全点以外、装着中の分解では確定ボタンを無効にする。確定の際は閉じる操作と再入力を止め、`UPGRADE_ITEM` または `DISMANTLE_ITEM` を対象ID付きで送る。 [Equipment Rules](../../../../../../../packages/cardinal-engine/src/execution/NecromanceEquipmentRules.ts)・[PreparationViews](../../../../../../../packages/ui-client/src/necromance/PreparationViews.ts)・[OpeningApp](../../../../../../../packages/ui-client/src/necromance/OpeningApp.ts)

確定後の結果は保存前後から表示する。強化は同じ武具の名前・段階・差と残高を表示する。分解は対象を所持品から取り除き、残りの点数と残高を表示する。閉じると選択欄に戻り、次に扱う武具を改めて選べる。別タブとの競合は既存の「保存を読み直す」へ接続する。 [Runtime](../../../../../../../packages/core-runtime/src/necromance/NecromanceRuntime.ts)・[保存](../../../../../../../packages/core-runtime/src/necromance/NecromanceSaveStore.ts)

通常の新規開始と戦利品から鍛冶へ進んだ。320×568と390×844では、通常文字の強化確認で費用・主な能力差・確定が同時に見える。320幅の文字200%では内容を縦に読み進められ、確定ボタンは下部に残る。320幅では強化を続けて押しても費用と強化段階が一度だけ更新された。別タブで方針を確定した後に古い強化を確定すると競合を表示し、読み直した保存には新しい方針と元の所持品・残高が残った。 [Chromiumの保存証跡](run/forge-proof-chromium-320.json.gz)・[WebKitの保存証跡](run/forge-proof-webkit-320.json.gz)

UR-10は継続中。次は死霊の個体・配備・方針・離散と再構成を、通常の冒険から開いて確認できるようにする。初見の操作評価とiPhone Safari実機はUR-14で行う。
