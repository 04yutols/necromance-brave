# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-14-ur-research-start-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

[最新ロードマップ](ui-renewal-roadmap.md) / [着手入口](../../../CURRENT_WORK.md)

| ID | 作業 | 状態 | 依存 |
| --- | --- | --- | --- |
| UR-00 | 最新入口・刷新計画・進捗管理 | DONE | なし |
| UR-01 | 参考作品と現行体験の比較調査 | IN_PROGRESS | UR-00 |
| UR-02 | 冒険一周の情報設計 | NOT_STARTED | UR-01 |
| UR-03 | 世界観と造形・演出の方向性 | NOT_STARTED | UR-02 |
| UR-04 | 全画面のワイヤーフレーム | NOT_STARTED | UR-02, UR-03 |
| UR-05 | 全画面の完成見本 | NOT_STARTED | UR-04 |
| UR-06 | 冒険一周の操作試作 | NOT_STARTED | UR-05 |
| UR-07 | 試作の人手評価と設計修正 | NOT_STARTED | UR-06 |
| UR-08 | 新しい画面基盤と操作契約 | NOT_STARTED | UR-07 |
| UR-09 | 拠点・行き先・探索・物語の実装 | NOT_STARTED | UR-08 |
| UR-10 | 武具・鍛冶・死霊・成長の実装 | NOT_STARTED | UR-08 |
| UR-11 | 戦闘画面と演出の実装 | NOT_STARTED | UR-08 |
| UR-12 | 獲得・戦利品・帰還リザルトの実装 | NOT_STARTED | UR-09, UR-10, UR-11 |
| UR-13 | 全画面の接続と保存互換の回帰 | NOT_STARTED | UR-12 |
| UR-14 | 実機・初見・戦術と品質の評価 | NOT_STARTED | UR-13 |
| UR-15 | 配布候補の整備と公開条件の判定 | NOT_STARTED | UR-14 |

## 現在の作業と次の行動

**UR-01 参考作品と現行体験の比較調査**

公式映像の拠点・準備・戦闘・成果の場面/時刻を記録し、直近の市場実績と縦画面候補を補って比較資料を仕上げる

残件:

- 候補の市場実績を時点・地域・機種付きで照合し、縦画面の比較候補を追加する
- 公式映像の該当場面と操作列を視認し、3作品以上の利点・負担・採否を比較する
- 16領域への適用と少なくとも2通りの縦画面適合案をまとめる

成果・作業記録:

- [ui-renewal/reference-study.md](ui-renewal/reference-study.md)
- [ui-renewal/reference-sources.json](ui-renewal/reference-sources.json)
- [evidence/ui-renewal-2026-11-14/ur-01/research-start.json](evidence/ui-renewal-2026-11-14/ur-01/research-start.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
