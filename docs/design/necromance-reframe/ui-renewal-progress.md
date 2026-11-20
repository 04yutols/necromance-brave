# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-20-ur07-departure-study-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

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
| UR-07 | 試作の人手評価と設計修正 | IN_PROGRESS | UR-06 |
| UR-08 | 新しい画面基盤と操作契約 | NOT_STARTED | UR-07 |
| UR-09 | 拠点・行き先・探索・物語の実装 | NOT_STARTED | UR-08 |
| UR-10 | 武具・鍛冶・死霊・成長の実装 | NOT_STARTED | UR-08 |
| UR-11 | 戦闘画面と演出の実装 | NOT_STARTED | UR-08 |
| UR-12 | 獲得・戦利品・帰還リザルトの実装 | NOT_STARTED | UR-09, UR-10, UR-11 |
| UR-13 | 全画面の接続と保存互換の回帰 | NOT_STARTED | UR-12 |
| UR-14 | 実機・初見・戦術と品質の評価 | NOT_STARTED | UR-13 |
| UR-15 | 配布候補の整備と公開条件の判定 | NOT_STARTED | UR-14 |

## 現在の作業と次の行動

**UR-07 試作の人手評価と設計修正**

通常探索の出発でマップ内の行き先情報と任意の準備を試作する。帰還時の自動回復、拠点会話とページ式、出発経路、冒険一周の本人・無助言初見評価を行う

残件:

- 本人の画面評価と無助言の初見評価を区別する
- 助言・理解・迷い・待ち・誤タップを記録し、重大な構成問題を修正する
- 実装の基準となる各画面と未解決の限界を明示する
- 拠点会話とページ式の比較試作は実装・自動検証済み。タイトルからマップまでの操作数、迷い、親友との関係と旅の目的の理解を人手比較する
- 6作品比較に沿って通常探索のマップから直接出発できる案と任意準備への導線を比較試作し、配備変更・出発不可時の理由の理解を人手で確かめる。帰還時の自動回復は試作・自動確認済み

成果・作業記録:

- [ui-renewal/prototype-play-review.md](ui-renewal/prototype-play-review.md)
- [ui-renewal/story-presentation-study.md](ui-renewal/story-presentation-study.md)
- [evidence/ui-renewal-2026-11-20/ur-07/opening-01/review.md](evidence/ui-renewal-2026-11-20/ur-07/opening-01/review.md)
- [evidence/ui-renewal-2026-11-20/ur-07/opening-01/verification.json](evidence/ui-renewal-2026-11-20/ur-07/opening-01/verification.json)
- [ui-renewal/departure-preparation-study.md](ui-renewal/departure-preparation-study.md)
- [evidence/ui-renewal-2026-11-20/ur-07/departure-01/review.md](evidence/ui-renewal-2026-11-20/ur-07/departure-01/review.md)
- [evidence/ui-renewal-2026-11-20/ur-07/departure-01/verification.json](evidence/ui-renewal-2026-11-20/ur-07/departure-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
