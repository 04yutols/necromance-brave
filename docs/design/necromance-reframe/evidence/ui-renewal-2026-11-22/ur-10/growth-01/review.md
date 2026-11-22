# 本番UIの勇者の成長と死霊術の連結

2026年11月22日。拠点の「成長を見る」、マップの「成長」から、勇者と死霊術のレベル・経験値を確認できる。現在の装備と死霊術を使い、勇者だけをLv.1として正規計算したときの値と比較する。武具に対応した保存では、HP上限・物理攻撃・物理防御・速度を先に示し、装備込みの18能力を展開できる。技と訓練は同じ画面から開ける。

- [勇者の成長 320×568](checks/hero-320.png)・[390×844](checks/hero-390.png)
- [死霊の配分比較 320×568](checks/link-320.png)・[390×844](checks/link-390.png)・[文字200%](checks/link-320-text-200.png)
- [所持一覧の12体目を比較](checks/link-reserve-320.png)・[検証結果](verification.json)・[コマンド](run/commands.json)・[ビルド](inputs.json)

連結は「現在の配分」「均等」「攻撃重視」「防御重視」「HP重視」から選ぶ。対象の個体ごとに、種と個体育成の基礎、現在と配分後の実効値、配分変更の差を並べる。括弧内には基礎から増えた分を出す。実際の連結率は装備分を含め、詳細で確認できる。出撃中・待機中・離散中が分かり、死霊の詳細から開けばその個体を最初に表示する。 [PreparationViews](../../../../../../../packages/ui-client/src/necromance/PreparationViews.ts)・[Equipment Rules](../../../../../../../packages/cardinal-engine/src/execution/NecromanceEquipmentRules.ts)

比較中は閲覧状態として扱う。候補を一時的な保存の写しに置き、正規の `actorStats18` と `undeadStats18` を使って表示する。確定は安全点の `ALLOCATE_LINK_POINTS` に接続し、保存後は表示中の候補を「現在の配分」に戻す。マップ経由なら同じ地点へ戻れる。武具対応前の保存にも勇者の成長を表示し、連結配分は対応版で開く。 [OpeningApp](../../../../../../../packages/ui-client/src/necromance/OpeningApp.ts)・[Runtime](../../../../../../../packages/core-runtime/src/necromance/NecromanceRuntime.ts)

通常開始から死霊を獲得して装備方式を切り替え、攻撃重視を選んだ。同行の死霊はHP上限514から483、攻撃53から58、防御15から14に変化した。表示、確定済み保存、同じコマンドを再生した保存を照合し、連結率は基礎へ一度だけ適用された。主人公の能力と個体の成長は同じ状態で保持された。選択済みの王都の入口へ出発し、再読込、帰還後も配分と実効値を確認した。 [通常開始の保存 320×568](run/normal-growth-320.json.gz)・[390×844](run/normal-growth-390.json.gz)

320×568の比較と確定を収めるため、配分方針と個体選択を横に並べた。文字200%では縦にスクロールして操作できる。12体の確認は正規Runtimeで獲得を再生した保存で行い、別個体を切り替えても直前の保存と一致することを照合した。 [個体の比較証跡](run/link-roster-320.json.gz)
