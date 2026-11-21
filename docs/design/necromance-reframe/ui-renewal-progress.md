# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-21-ur07-field-feedback-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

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

最新版で接敵・地図・帰還と画面往復を短く再確認し、本人評価と無助言の初見を分けて記録する。確定した操作と必要な表示をUR-08へ引き継ぐ

残件:

- 本人の画面評価と無助言の初見評価を区別する
- 助言・理解・迷い・待ち・誤タップを記録し、重大な構成問題を修正する
- 実装の基準となる各画面と未解決の限界を明示する
- 拠点会話とページ式の比較試作は実装・自動検証済み。タイトルからマップまでの操作数、迷い、親友との関係と旅の目的の理解を人手比較する
- マップからの直接出発・任意準備と、現地の調査・分岐・戦うか戻るかの選択を試作した。序盤区間で、手掛かりを見て行き先を自分で選べるかを人手で評価する。強敵・救援の専用準備と序盤以外の経路設計は未採否
- 同一条件の「風景をタップ」と「行き先ボタン」を用意した。手掛かりから自分で道を選ぶか、片手で押せるか、帰路で迷うかを比較する
- 本人コメントを受け、明示した接敵から直接戦闘へ進み、通常表示では現在地・HP/SP・道と操作を一画面に置いた。修正後の本人操作と初見評価を残す

成果・作業記録:

- [ui-renewal/prototype-play-review.md](ui-renewal/prototype-play-review.md)
- [ui-renewal/story-presentation-study.md](ui-renewal/story-presentation-study.md)
- [evidence/ui-renewal-2026-11-20/ur-07/opening-01/review.md](evidence/ui-renewal-2026-11-20/ur-07/opening-01/review.md)
- [evidence/ui-renewal-2026-11-20/ur-07/opening-01/verification.json](evidence/ui-renewal-2026-11-20/ur-07/opening-01/verification.json)
- [ui-renewal/departure-preparation-study.md](ui-renewal/departure-preparation-study.md)
- [evidence/ui-renewal-2026-11-20/ur-07/departure-01/review.md](evidence/ui-renewal-2026-11-20/ur-07/departure-01/review.md)
- [evidence/ui-renewal-2026-11-20/ur-07/departure-01/verification.json](evidence/ui-renewal-2026-11-20/ur-07/departure-01/verification.json)
- [evidence/ui-renewal-2026-11-20/ur-07/map-departure-01/review.md](evidence/ui-renewal-2026-11-20/ur-07/map-departure-01/review.md)
- [evidence/ui-renewal-2026-11-20/ur-07/map-departure-01/verification.json](evidence/ui-renewal-2026-11-20/ur-07/map-departure-01/verification.json)
- [ui-renewal/exploration-reference-study.md](ui-renewal/exploration-reference-study.md)
- [evidence/ui-renewal-2026-11-20/ur-07/exploration-01/review.md](evidence/ui-renewal-2026-11-20/ur-07/exploration-01/review.md)
- [evidence/ui-renewal-2026-11-20/ur-07/exploration-01/verification.json](evidence/ui-renewal-2026-11-20/ur-07/exploration-01/verification.json)
- [ui-renewal/mobile-exploration-study.md](ui-renewal/mobile-exploration-study.md)
- [evidence/ui-renewal-2026-11-21/ur-07/spatial-exploration-01/review.md](evidence/ui-renewal-2026-11-21/ur-07/spatial-exploration-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-07/spatial-exploration-01/verification.json](evidence/ui-renewal-2026-11-21/ur-07/spatial-exploration-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-07/field-feedback-01/review.md](evidence/ui-renewal-2026-11-21/ur-07/field-feedback-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-07/field-feedback-01/verification.json](evidence/ui-renewal-2026-11-21/ur-07/field-feedback-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
