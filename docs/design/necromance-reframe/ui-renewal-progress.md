# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-16-ur06-defeat-reconstruction-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

[最新ロードマップ](ui-renewal-roadmap.md) / [着手入口](../../../CURRENT_WORK.md)

| ID | 作業 | 状態 | 依存 |
| --- | --- | --- | --- |
| UR-00 | 最新入口・刷新計画・進捗管理 | DONE | なし |
| UR-01 | 参考作品と現行体験の比較調査 | DONE | UR-00 |
| UR-02 | 冒険一周の情報設計 | DONE | UR-01 |
| UR-03 | 世界観と造形・演出の方向性 | DONE | UR-02 |
| UR-04 | 全画面のワイヤーフレーム | DONE | UR-02, UR-03 |
| UR-05 | 全画面の完成見本 | DONE | UR-04 |
| UR-06 | 冒険一周の操作試作 | IN_PROGRESS | UR-05 |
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

**UR-06 冒険一周の操作試作**

世界との接触/取引と冒頭、停止/中断の残る操作を正規APIへ接続する。J07/J10の観測条件を整え、人手評価へ渡せる範囲を実証してからUR-07へ進む

残件:

- 一周・観測済み本文/記録・成長/技セット・序盤の主人公敗北と離散後の復帰は一時メモリの正規Runtimeで接続/実証済み。自動確認前の冒頭、世界との接触など、残る16領域の操作をつなぐ
- 停止/保存中断/競合からの復帰を可視操作で実証する。本文の途中再開や一時セッションの敗北復帰を、永続保存の復旧へ代用しない。救援失敗・他地域の退避は今回未実証
- J07の探索の薄さとJ10の往復/スクロール負担を、試作の入力・初期化条件・人手の理解と区別して観測できるようにする
- 新しい画面/復帰文の日本語を一周の文脈で点検し、キーボード/フォーカスと誤操作の観測条件を整える。初見・iPhone Safari評価は未実施

成果・作業記録:

- [evidence/ui-renewal-2026-11-15/ur-06/navigation-01/review.md](evidence/ui-renewal-2026-11-15/ur-06/navigation-01/review.md)
- [evidence/ui-renewal-2026-11-15/ur-06/navigation-01/navigation-check.json](evidence/ui-renewal-2026-11-15/ur-06/navigation-01/navigation-check.json)
- [evidence/ui-renewal-2026-11-15/ur-06/cycle-01/review.md](evidence/ui-renewal-2026-11-15/ur-06/cycle-01/review.md)
- [evidence/ui-renewal-2026-11-15/ur-06/cycle-01/verification.json](evidence/ui-renewal-2026-11-15/ur-06/cycle-01/verification.json)
- [evidence/ui-renewal-2026-11-16/ur-06/reading-01/review.md](evidence/ui-renewal-2026-11-16/ur-06/reading-01/review.md)
- [evidence/ui-renewal-2026-11-16/ur-06/reading-01/verification.json](evidence/ui-renewal-2026-11-16/ur-06/reading-01/verification.json)
- [evidence/ui-renewal-2026-11-16/ur-06/recovery-01/review.md](evidence/ui-renewal-2026-11-16/ur-06/recovery-01/review.md)
- [evidence/ui-renewal-2026-11-16/ur-06/recovery-01/verification.json](evidence/ui-renewal-2026-11-16/ur-06/recovery-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
