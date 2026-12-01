# 全画面刷新の進捗（自動生成）

状態の正本は[UR JSON](ui-renewal-tasks.json)。手編集せず、JSON更新後に `node docs/design/necromance-reframe/validate-ui-renewal-plan.mjs --write-progress` で更新する。

計画版: `2026-12-01-ur14-midboss-trial-1`。品質点: 未採点。目標100点。gameゲート: NOT_READY。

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
| UR-10 | 武具・鍛冶・死霊・成長の実装 | DONE | UR-08 |
| UR-11 | 戦闘画面と演出の実装 | DONE | UR-08 |
| UR-12 | 獲得・戦利品・帰還リザルトの実装 | DONE | UR-09, UR-10, UR-11 |
| UR-13 | 全画面の接続と保存互換の回帰 | DONE | UR-12 |
| UR-14 | 実機・初見・戦術と品質の評価 | IN_PROGRESS | UR-13 |
| UR-15 | 配布候補の整備と公開条件の判定 | NOT_STARTED | UR-14 |

## 現在の作業と次の行動

**UR-14 実機・初見・戦術と品質の評価**

取り込み済みの第4エリア中ボス独立試作を実機で遊び、同じ予兆に対する拘束と防御の使い分けを確かめる。その結果から鐘楼跡の区画盤面を比較する。第3エリアでは初戦後の進路選びを実機で評価する

残件:

- 拠点から装備・鍛冶・技・編成へ直接入り、冒険→帰還成果→育成→再出撃まで迷わずつながるかをiPhone Safariで再試遊する
- エリア入場でマップから現地探索に切り替わったことが伝わり、来た場所・現地の操作・帰路を迷わず見つけられるかiPhone Safariで確認する
- iPhone Safariを優先し、初見理解・誤操作・待ち・読み順を実測する
- 専門スキルと正規Runtimeを使い、通常到達と監査条件を区別して戦術と消耗を比較する
- 物理端末・PC/WebKit・模擬/隔離・30/90分・未実証を分け、点数へ根拠を付ける
- 実装版を無助言の初見と実機で一周し、必要情報の読みやすさ、操作前の予想と結果の一致、技の誤発動、準備を変える理由、再出撃の見つけやすさを記録する。序章・マップ・探索・戦闘・成果・育成・再出撃を対象とする

成果・作業記録:

- [evidence/ui-renewal-2026-11-23/ur-14/owner-01/owner-review.md](evidence/ui-renewal-2026-11-23/ur-14/owner-01/owner-review.md)
- [evidence/ui-renewal-2026-11-23/ur-14/owner-01/portal-transport.json](evidence/ui-renewal-2026-11-23/ur-14/owner-01/portal-transport.json)
- [evidence/ui-renewal-2026-11-23/ur-14/owner-navigation-01/review.md](evidence/ui-renewal-2026-11-23/ur-14/owner-navigation-01/review.md)
- [evidence/ui-renewal-2026-11-23/ur-14/owner-navigation-01/verification.json](evidence/ui-renewal-2026-11-23/ur-14/owner-navigation-01/verification.json)
- [evidence/ui-renewal-2026-11-24/ur-14/hub-01/review.md](evidence/ui-renewal-2026-11-24/ur-14/hub-01/review.md)
- [evidence/ui-renewal-2026-11-24/ur-14/hub-01/verification.json](evidence/ui-renewal-2026-11-24/ur-14/hub-01/verification.json)
- [evidence/ui-renewal-2026-11-26/ur-14/map-field-01/review.md](evidence/ui-renewal-2026-11-26/ur-14/map-field-01/review.md)
- [evidence/ui-renewal-2026-11-26/ur-14/map-field-01/verification.json](evidence/ui-renewal-2026-11-26/ur-14/map-field-01/verification.json)
- [evidence/ui-renewal-2026-11-27/ur-14/terrain-map-01/review.md](evidence/ui-renewal-2026-11-27/ur-14/terrain-map-01/review.md)
- [evidence/ui-renewal-2026-11-28/ur-14/map-exploration-01/review.md](evidence/ui-renewal-2026-11-28/ur-14/map-exploration-01/review.md)
- [evidence/ui-renewal-2026-11-28/ur-14/area-layers-01/review.md](evidence/ui-renewal-2026-11-28/ur-14/area-layers-01/review.md)
- [evidence/ui-renewal-2026-11-28/ur-14/field-boundary-01/review.md](evidence/ui-renewal-2026-11-28/ur-14/field-boundary-01/review.md)
- [evidence/ui-renewal-2026-11-28/ur-14/field-terrain-review-01/review.md](evidence/ui-renewal-2026-11-28/ur-14/field-terrain-review-01/review.md)
- [evidence/ui-renewal-2026-11-28/ur-14/field-terrain-review-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/field-terrain-review-01/verification.json)
- [evidence/ui-renewal-2026-11-28/ur-14/field-label-production-01/review.md](evidence/ui-renewal-2026-11-28/ur-14/field-label-production-01/review.md)
- [ui-renewal/depth-one-exploration.md](ui-renewal/depth-one-exploration.md)
- [ui-renewal/depth-one-exploration-research.md](ui-renewal/depth-one-exploration-research.md)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-ux-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-ux-01/verification.json)
- [ui-renewal/depth-one-entry-options.md](ui-renewal/depth-one-entry-options.md)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-entry-options-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-entry-options-01/verification.json)
- [ui-renewal/depth-one-sortie-trials.md](ui-renewal/depth-one-sortie-trials.md)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-sortie-trials-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-sortie-trials-01/verification.json)
- [ui-renewal/depth-one-district-board.md](ui-renewal/depth-one-district-board.md)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-district-board-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-district-board-01/verification.json)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-board-discovery-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-board-discovery-01/verification.json)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-tile-polish-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-tile-polish-01/verification.json)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-tile-keys-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-tile-keys-01/verification.json)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-tile-open-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-tile-open-01/verification.json)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-board-production-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-board-production-01/verification.json)
- [evidence/ui-renewal-2026-11-28/ur-14/depth-one-area-flow-01/verification.json](evidence/ui-renewal-2026-11-28/ur-14/depth-one-area-flow-01/verification.json)
- [evidence/ui-renewal-2026-11-29/ur-14/waterway-rescue-01/verification.json](evidence/ui-renewal-2026-11-29/ur-14/waterway-rescue-01/verification.json)
- [evidence/ui-renewal-2026-11-29/ur-14/canal-rescue-comparison-01/verification.json](evidence/ui-renewal-2026-11-29/ur-14/canal-rescue-comparison-01/verification.json)
- [evidence/ui-renewal-2026-11-29/ur-14/canal-rescue-tuning-01/verification.json](evidence/ui-renewal-2026-11-29/ur-14/canal-rescue-tuning-01/verification.json)
- [evidence/ui-renewal-2026-11-29/ur-14/barracks-hunt-01/verification.json](evidence/ui-renewal-2026-11-29/ur-14/barracks-hunt-01/verification.json)
- [evidence/ui-renewal-2026-11-29/ur-14/district-discovery-01/verification.json](evidence/ui-renewal-2026-11-29/ur-14/district-discovery-01/verification.json)
- [ui-renewal/depth-progression-design.md](ui-renewal/depth-progression-design.md)
- [evidence/ui-renewal-2026-11-29/ur-14/depth-progression-trial-01/verification.json](evidence/ui-renewal-2026-11-29/ur-14/depth-progression-trial-01/verification.json)
- [evidence/ui-renewal-2026-11-29/ur-14/old-sluice-production-01/verification.json](evidence/ui-renewal-2026-11-29/ur-14/old-sluice-production-01/verification.json)
- [evidence/ui-renewal-2026-11-30/ur-14/area-board-production-01/verification.json](evidence/ui-renewal-2026-11-30/ur-14/area-board-production-01/verification.json)
- [evidence/ui-renewal-2026-11-30/ur-14/depth-one-trial-01/verification.json](evidence/ui-renewal-2026-11-30/ur-14/depth-one-trial-01/verification.json)
- [evidence/ui-renewal-2026-11-30/ur-14/guardhouse-production-01/verification.json](evidence/ui-renewal-2026-11-30/ur-14/guardhouse-production-01/verification.json)

## 判定の範囲

DONEは各タスクの完了。作業の完了率をゲームの品質や完成率に換算しない。GCは機能修復履歴、NBは規則と全体工程として状態を保持する。人手・実機の未確認は残す。
