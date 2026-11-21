# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-11-21-ur07-owner-cycle-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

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
| UR-07 | 試作の人手評価と設計修正 | VERIFYING | UR-06 |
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

本人の完走は記録済み。初めて触る人に操作の案内をせず、帰還後に成果を理解し、準備を一つ変えて再出撃できるかを確認する。発見した問題を反映してUR-08へ渡す

残件:

- 本人の画面評価と無助言の初見評価を区別する
- 助言・理解・迷い・待ち・誤タップを記録し、重大な構成問題を修正する
- 実装の基準となる各画面と未解決の限界を明示する
- 拠点会話とページ式の比較試作は実装・自動検証済み。タイトルからマップまでの操作数、迷い、親友との関係と旅の目的の理解を人手比較する
- マップからの直接出発・任意準備と、現地の調査・分岐・戦うか戻るかの選択を試作した。序盤区間で、手掛かりを見て行き先を自分で選べるかを人手で評価する。強敵・救援の専用準備と序盤以外の経路設計は未採否
- 探索の操作試作への本人了承を記録した。風景の手掛かり・寄り道・帰路の無助言初見評価は残す
- 戦闘では、本人の手番と敵・死霊の自動行動、技・対象・指示の画面往復、決着後に同じ現地へ戻る流れを本人・初見で確認する
- 戦闘の手番と予兆、勝利と帰還の報酬・身体選択を通常の縦画面にまとめた。修正後の本人・初見での理解を記録する。死霊化の確率化は既存正規仕様からの変更として、率・失敗時・開幕進行・再生契約を決める
- 戦利品から武具比較へ進み帰還成果へ戻る導線は、本人から操作できたとの確認を得た。装備候補と比較・装着の一画面化はUR-10へ引き継ぐ
- 本人の試遊で指摘された技選択時の画面切り替えを、戦場を残した下部パネルへ変更した。実機と無助言初見で、技選択・対象・確定のテンポを再評価する
- 合法な対象が一つの技を主ボタンで即時発動し、詳細だけを読むボタンを隣に置いた。誤タップ、詳細の発見、複数対象の選択を実機と無助言初見で再評価する
- 技の即時発動と詳細を分ける方式に本人の了承を得た。初見・実機での押し分けとは別に扱う
- 帰還・準備・再出撃の標準経路を自動検証し、案内後に本人から一周できたと報告を得た。迷いと準備を変えた理由は無助言初見で確認する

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
- [evidence/ui-renewal-2026-11-21/ur-07/combat-results-01/review.md](evidence/ui-renewal-2026-11-21/ur-07/combat-results-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-07/combat-results-01/verification.json](evidence/ui-renewal-2026-11-21/ur-07/combat-results-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-07/combat-choice-01/review.md](evidence/ui-renewal-2026-11-21/ur-07/combat-choice-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-07/combat-choice-01/verification.json](evidence/ui-renewal-2026-11-21/ur-07/combat-choice-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-07/combat-panel-01/review.md](evidence/ui-renewal-2026-11-21/ur-07/combat-panel-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-07/combat-panel-01/verification.json](evidence/ui-renewal-2026-11-21/ur-07/combat-panel-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-07/skill-tap-01/review.md](evidence/ui-renewal-2026-11-21/ur-07/skill-tap-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-07/skill-tap-01/verification.json](evidence/ui-renewal-2026-11-21/ur-07/skill-tap-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-07/redeparture-01/review.md](evidence/ui-renewal-2026-11-21/ur-07/redeparture-01/review.md)
- [evidence/ui-renewal-2026-11-21/ur-07/redeparture-01/verification.json](evidence/ui-renewal-2026-11-21/ur-07/redeparture-01/verification.json)
- [evidence/ui-renewal-2026-11-21/ur-07/redeparture-owner-01/owner-review.md](evidence/ui-renewal-2026-11-21/ur-07/redeparture-owner-01/owner-review.md)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
