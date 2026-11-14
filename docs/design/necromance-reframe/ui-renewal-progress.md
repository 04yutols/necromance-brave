# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-14-ur02-architecture-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

[最新ロードマップ](ui-renewal-roadmap.md) / [着手入口](../../../CURRENT_WORK.md)

| ID | 作業 | 状態 | 依存 |
| --- | --- | --- | --- |
| UR-00 | 最新入口・刷新計画・進捗管理 | DONE | なし |
| UR-01 | 参考作品と現行体験の比較調査 | DONE | UR-00 |
| UR-02 | 冒険一周の情報設計 | IN_PROGRESS | UR-01 |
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

**UR-02 冒険一周の情報設計**

初版の16領域/API対応を検査し、未決身体・敗北・準備から戻る場合の状態遷移を点検して情報設計を固める

残件:

- 未決身体・敗北・出発前準備の往復を、状態に応じた戻り先と合法操作で点検する
- 対象消滅・保存失敗/競合・途中再開時の下書きと閲覧位置の扱いを確定する
- 320幅の戦況と技/指示/状態の競合を情報設計として絞り、UR-03/04へ渡す

成果・作業記録:

- [ui-renewal/interaction-architecture.md](ui-renewal/interaction-architecture.md)
- [ui-renewal/screen-contracts.json](ui-renewal/screen-contracts.json)
- [evidence/ui-renewal-2026-11-14/ur-02/architecture-01/review.md](evidence/ui-renewal-2026-11-14/ur-02/architecture-01/review.md)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
