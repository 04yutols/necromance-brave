# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-15-ur05-story-person-design-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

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

敗北/撤退・非対応保存/競合の異常面を整合し、全画面の採否とUR-06/07へ渡す観測条件を仕上げる

残件:

- 全16領域/既存展開面の一次推敲を保持し、残る異常展開面の文言と動的な名称/単複の確認範囲を整える
- 探索の選択肢の薄さを試遊の仮説へ残し、全画面の採否とUR-06/07への引継ぎをまとめる
- 正規の長い名称の境界見本は追加済み。未確認の敗北/撤退・非対応保存/競合など、残る操作別異常面を整合する
- 文字200%の装備重複は削減済み。所持12体の一覧など長いスクロールの採否とUR-06/07の観測条件を整理する
- 通常/魔神化の武器、殻/霊体、補給隊、物語人物4役の静止造形は追加済み。人物の通常表示接続/本番リグは後続と区別し、全画面の同等品質の採否を仕上げる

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
- [evidence/ui-renewal-2026-11-15/ur-05/language-01/review.md](evidence/ui-renewal-2026-11-15/ur-05/language-01/review.md)
- [evidence/ui-renewal-2026-11-15/ur-05/language-01/verification.json](evidence/ui-renewal-2026-11-15/ur-05/language-01/verification.json)
- [evidence/ui-renewal-2026-11-15/ur-05/visual-01/review.md](evidence/ui-renewal-2026-11-15/ur-05/visual-01/review.md)
- [evidence/ui-renewal-2026-11-15/ur-05/visual-01/verification.json](evidence/ui-renewal-2026-11-15/ur-05/visual-01/verification.json)
- [evidence/ui-renewal-2026-11-15/ur-05/people-01/review.md](evidence/ui-renewal-2026-11-15/ur-05/people-01/review.md)
- [evidence/ui-renewal-2026-11-15/ur-05/people-01/verification.json](evidence/ui-renewal-2026-11-15/ur-05/people-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
