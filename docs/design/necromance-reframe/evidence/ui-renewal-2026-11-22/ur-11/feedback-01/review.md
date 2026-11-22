# 戦闘の接触・防護・回復と味方の資源表示

2026年11月22日。主人公の既存ピクセル剣アニメーションを使い、接触フレームで対象の被害量を表示した。防護を張る演出は「防護」、受けた攻撃を軽減した結果は被害量と軽減量で示す。勝利の一撃では戦場で勝利を表示し、既存の探索画面へ自動で戻る。動きを減らす設定では確定結果を文章で読める。 [剣の接触フレーム](checks/sword-impact.png)・[接触時のイベント照合](run/sword-chromium.json)・[防護時のイベント照合](run/guard-chromium.json)

各死霊の足元に現在のHP/SPを置いた。離散時はHP 0と「離散」を表示して行動順から外す。救援対象はHPを表示し、行動順に入れない。敵の狙いは予兆・戦場・該当者の行動順で対応づける。対象選択と敵からの狙いを同じ戦場で読める。 [通常進行の同行と対象指定](checks/ally-320.png)・[通常戦の被弾と離散](checks/dispersed-320.png)・[隔離検証の死霊3体と救援](checks/rescue-study-320.png)

戦闘中の被害量は確定済みの `ACTION_RESOLVED` から読む。軽減量は、同じ戦闘で操作に対応する被害が一件のときに `combat.control.metrics.prevented` の増分を使う。通常開始の戦闘では、敵の攻撃で被害1、軽減146となったイベントを、対象の表示と照合した。携行薬と安全点の回復で主人公の増加量を保存前後から表示する。今回の回復確認は戦闘外の二経路。 [演出](../../../../../../../packages/ui-client/src/necromance/BattlePlayback.ts)・[戦場](../../../../../../../packages/ui-client/src/necromance/BattleArtwork.ts)・[戦闘の表示](../../../../../../../packages/ui-client/src/necromance/TacticalBattle.ts)・[回復の表示](../../../../../../../packages/ui-client/src/necromance/OpeningApp.ts)

通常開始から、死霊なし・1体同行・2体同行の戦闘、敗北からの回復と再戦、離散から帰還して同じ核での再構成、勝利から調査・帰還・再出撃を操作した。320×568と390×844で確認し、文字200%は縦スクロールで操作を確認した。深度96・100の強敵は、既存の正規コマンド列から保存を復元して本番画面で再戦し、決着の保存が元のコマンド列の結果と一致した。 [強敵の320×568](checks/monarch-320.png)・[検証結果](verification.json)・[コマンド](run/commands.json)・[ビルドと入力のハッシュ](inputs.json)

UR-11は進行中。3体同行と救援は隔離検証画面で確認した。通常進行の保存での救援と3体同行、限定指示の上限と予約の再開が残る。魔神化の発動と解除は隔離検証で確認した。習得結果は監査経路に限られており、主筋の協力事件から習得する経路が本番での通し操作に必要。今回のWebKitはデスクトップで動かしたため、iPhone Safari実機の視認性と操作感はUR-14で評価する。 [魔神化の規則正本](../../../../../../specs/necromance_rules_authority_spec.md)・[習得の現行実装](../../../../../../../packages/core-runtime/src/necromance/NecromanceForm.ts)
