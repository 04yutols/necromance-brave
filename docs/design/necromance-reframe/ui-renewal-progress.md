# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-21-ur09-story-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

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
| UR-09 | 拠点・行き先・探索・物語の実装 | IN_PROGRESS | UR-08 |
| UR-10 | 武具・鍛冶・死霊・成長の実装 | NOT_STARTED | UR-08 |
| UR-11 | 戦闘画面と演出の実装 | NOT_STARTED | UR-08 |
| UR-12 | 獲得・戦利品・帰還リザルトの実装 | NOT_STARTED | UR-09, UR-10, UR-11 |
| UR-13 | 全画面の接続と保存互換の回帰 | NOT_STARTED | UR-12 |
| UR-14 | 実機・初見・戦術と品質の評価 | NOT_STARTED | UR-13 |
| UR-15 | 配布候補の整備と公開条件の判定 | NOT_STARTED | UR-14 |

## 現在の作業と次の行動

**UR-09 拠点・行き先・探索・物語の実装**

拠点と現地に補給隊・携行薬への入口を置き、世界時間の経過・停止、観測済み報告、購入・手当て・任意回収の確定を正規保存で確認する

残件:

- 世界時間と補給隊を正規状態に沿って説明し、架空の報酬を描かない

成果・作業記録:

- [evidence/ui-renewal-2026-11-21/ur-09/map-01/review.md](evidence/ui-renewal-2026-11-21/ur-09/map-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-09/map-01/verification.json](evidence/ui-renewal-2026-11-21/ur-09/map-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-09/field-01/review.md](evidence/ui-renewal-2026-11-21/ur-09/field-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-09/field-01/verification.json](evidence/ui-renewal-2026-11-21/ur-09/field-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-09/story-01/review.md](evidence/ui-renewal-2026-11-21/ur-09/story-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-09/story-01/verification.json](evidence/ui-renewal-2026-11-21/ur-09/story-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
