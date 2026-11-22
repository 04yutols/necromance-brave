# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-22-ur10-roster-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

[最新ロードマップ](ui-renewal-roadmap.md) / [着手入口](../../../CURRENT_WORK.md)

| ID | 作業 | 状態 | 依存 |
| --- | --- | --- | --- |
| UR-00 | 最新入口・刷新計画・進捗管理 | DONE | なし |
| UR-01 | 参考作品と現行体験の比較調査 | DONE | UR-00 |
| UR-02 | 冒険一周の情報設計 | DONE | UR-01 |
| UR-03 | 世界観と造形・演出の方向性 | DONE | UR-02 |
| UR-04 | 全画面のワイヤーフレーム | DONE | UR-02, UR-03 |
| UR-05 | 全画面の完成見本 | DONE | UR-04 |
| UR-06 | 冒険一周の操作試作 | DONE | UR-05 |
| UR-07 | 試作の人手評価と設計修正 | DONE | UR-06 |
| UR-08 | 新しい画面基盤と操作契約 | DONE | UR-07 |
| UR-09 | 拠点・行き先・探索・物語の実装 | DONE | UR-08 |
| UR-10 | 武具・鍛冶・死霊・成長の実装 | IN_PROGRESS | UR-08 |
| UR-11 | 戦闘画面と演出の実装 | NOT_STARTED | UR-08 |
| UR-12 | 獲得・戦利品・帰還リザルトの実装 | NOT_STARTED | UR-09, UR-10, UR-11 |
| UR-13 | 全画面の接続と保存互換の回帰 | NOT_STARTED | UR-12 |
| UR-14 | 実機・初見・戦術と品質の評価 | NOT_STARTED | UR-13 |
| UR-15 | 配布候補の整備と公開条件の判定 | NOT_STARTED | UR-14 |

## 現在の作業と次の行動

**UR-10 武具・鍛冶・死霊・成長の実装**

勇者本人の成長と死霊術の連結補正を読み取れる画面に整理する。死霊の種・個体育成の基礎と連結後の実効を正規計算で照合し、育成・配分の変更が再出撃と再読込で保持されることを検証する

残件:

- 勇者/死霊術の成長と連結を重複計上せず、変更を再出撃へ保持する

成果・作業記録:

- [evidence/ui-renewal-2026-11-22/ur-10/equipment-01/review.md](evidence/ui-renewal-2026-11-22/ur-10/equipment-01/review.md)
- [evidence/ui-renewal-2026-11-22/ur-10/equipment-01/verification.json](evidence/ui-renewal-2026-11-22/ur-10/equipment-01/verification.json)
- [evidence/ui-renewal-2026-11-22/ur-10/forge-01/review.md](evidence/ui-renewal-2026-11-22/ur-10/forge-01/review.md)
- [evidence/ui-renewal-2026-11-22/ur-10/forge-01/verification.json](evidence/ui-renewal-2026-11-22/ur-10/forge-01/verification.json)
- [evidence/ui-renewal-2026-11-22/ur-10/roster-01/review.md](evidence/ui-renewal-2026-11-22/ur-10/roster-01/review.md)
- [evidence/ui-renewal-2026-11-22/ur-10/roster-01/verification.json](evidence/ui-renewal-2026-11-22/ur-10/roster-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
