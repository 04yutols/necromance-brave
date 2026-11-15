# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-14-ur05-preparation-confirmations-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

[最新ロードマップ](ui-renewal-roadmap.md) / [着手入口](../../../CURRENT_WORK.md)

| ID | 作業 | 状態 | 依存 |
| --- | --- | --- | --- |
| UR-00 | 最新入口・刷新計画・進捗管理 | DONE | なし |
| UR-01 | 参考作品と現行体験の比較調査 | DONE | UR-00 |
| UR-02 | 冒険一周の情報設計 | DONE | UR-01 |
| UR-03 | 世界観と造形・演出の方向性 | DONE | UR-02 |
| UR-04 | 全画面のワイヤーフレーム | DONE | UR-02, UR-03 |
| UR-05 | 全画面の完成見本 | IN_PROGRESS | UR-04 |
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

**UR-05 全画面の完成見本**

全画面の日本語・長い名称と状態別の採否を点検し、装備/人物/非狼素材の不足を具体化してUR-05の残件を仕上げる

残件:

- JP01〜04の適用を保持し、全16領域と展開面の日本語を文脈付きで推敲する
- 探索の選択肢の薄さを試遊の仮説へ残し、全画面の採否とUR-06/07への引継ぎをまとめる
- 長い呼称と、未確認の操作別処理中/保存失敗/復旧の表示を整合する（準備21状態は追加済み）
- 文字200%の読み順とスクロール負担の設計上の限界を全画面で整理する
- 装備と本人の造形対応、非狼の状態差、接触相手/物語人物の専用表示を整え、同等品質の採否を確定する

成果・作業記録:

- [ui-renewal/mockup-brief.md](ui-renewal/mockup-brief.md)
- [ui-renewal/mockup-foundation.css](ui-renewal/mockup-foundation.css)
- [evidence/ui-renewal-2026-11-14/ur-05/start-01/review.md](evidence/ui-renewal-2026-11-14/ur-05/start-01/review.md)
- [ui-renewal/mockup-review.md](ui-renewal/mockup-review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/composition-01/review.md](evidence/ui-renewal-2026-11-14/ur-05/composition-01/review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/composition-01/verification.json](evidence/ui-renewal-2026-11-14/ur-05/composition-01/verification.json)
- [ui-renewal/journey-review.md](ui-renewal/journey-review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/map-01/review.md](evidence/ui-renewal-2026-11-14/ur-05/map-01/review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/map-01/verification.json](evidence/ui-renewal-2026-11-14/ur-05/map-01/verification.json)
- [ui-renewal/cycle-decision-contract.md](ui-renewal/cycle-decision-contract.md)
- [evidence/ui-renewal-2026-11-14/ur-05/cycle-01/review.md](evidence/ui-renewal-2026-11-14/ur-05/cycle-01/review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/cycle-01/verification.json](evidence/ui-renewal-2026-11-14/ur-05/cycle-01/verification.json)
- [ui-renewal/battle-decision-contract.md](ui-renewal/battle-decision-contract.md)
- [evidence/ui-renewal-2026-11-14/ur-05/battle-01/review.md](evidence/ui-renewal-2026-11-14/ur-05/battle-01/review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/battle-01/verification.json](evidence/ui-renewal-2026-11-14/ur-05/battle-01/verification.json)
- [ui-renewal/language-quality.md](ui-renewal/language-quality.md)
- [evidence/ui-renewal-2026-11-14/ur-05/language-gate-01/review.md](evidence/ui-renewal-2026-11-14/ur-05/language-gate-01/review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/language-gate-01/verification.json](evidence/ui-renewal-2026-11-14/ur-05/language-gate-01/verification.json)
- [evidence/ui-renewal-2026-11-14/ur-05/preparation-01/review.md](evidence/ui-renewal-2026-11-14/ur-05/preparation-01/review.md)
- [evidence/ui-renewal-2026-11-14/ur-05/preparation-01/verification.json](evidence/ui-renewal-2026-11-14/ur-05/preparation-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
