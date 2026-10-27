# VAL-04: イベント通知契約

更新日: 2026-10-27。基本15種と拡張6種の正確なpayload型は `GameEventPayloads` を正本とする。統合仕様§4の表はドメイン処理の責務を示す。本追補が通知形式と発火の時点を定める。

## 配送

同期・登録順・登録済みリスナーの写しへ配送する。配送中の登録と解除は次回から有効。再入のemitはその場で同期配送する。payloadはドメイン参照を持たない複製で、入れ子も凍結する。同期例外と非同期の拒否は最大32件の診断へ隔離し、後続の配送や戦闘・報酬処理を止めない。`takeDeliveryErrors()` で取得・消費する。非同期ハンドラーの完了順は保証しない。

通知は履歴再送キューでも、報酬を確定するコマンドでもない。書き込み可能なGameRuntimeを捕捉したハンドラーまで安全化する仕組みではない。UI・外部拡張は通知から報酬や資産を書き換えない。戦績の永続加算と報酬はドメインのserial/cursorに基づく。未版付け戦闘の旧Tier 1バフ互換購読だけは残し、現行戦闘の効果はCombatSessionで処理する。

## 対応表

共通の `floor` は1〜100。IDは文字列、数値ダメージは実際のHP損失。完全な必須項目は型定義に従う。

| 通知 | 生産者・時点 | 購読・用途 |
| --- | --- | --- |
| ON_GAME_INITIALIZED | 登録確定、accountId | 新規開始の外部通知。復元では発火しない |
| ON_TAVERN_SCOUT_INIT | 初回スカウト確定、masterSeed/floor | 初期仲間生成済みの通知 |
| ON_MILESTONE_UPDATED | 全対象の資産とフラグ確定後、floor/milestoneIdx/rewards | UIの封印ロア・到達案内 |
| ON_NODE_RESOLVED | 地図・碑文・依頼更新とdepth増加後、floor/spotId/nodeType | 探索表示。依頼通知が先行する |
| ON_BOSS_BATTLE_INIT | 依頼ゲート通過、部屋の挑戦状態設定後、floor | 挑戦開始通知。その後戦闘を生成 |
| ON_COMBAT_START | 初回CombatSession構築時、floor/enemyId | 開幕通知。スナップショット復元では発火しない |
| ON_TACTICS_CHANGED | 明示的な作戦変更・反撃支援命令後、stance/counterSupport | 作戦表示。初期適用・復元は発火しない |
| ON_ACTOR_TURN_START | 経過ダメージ・毒・形態割込後、生存手番のみ、actorId/count | 手番表示・旧効果互換 |
| ON_SKILL_CAST | 剣技SP確定後、actorId/kind/任意skillId | 剣技表示・旧効果互換。命中前なので命中回数に使わない |
| ON_SKILL_UNLOCKED | 熟練度計算で閾値を越えたとき、weaponType/skillId | 解放案内。永続熟練値の代用ではない |
| ON_DAMAGE_CALC | 命中処理後、actorId/targetId/damage | 与ダメージ表示。多段技は技パケット一件、通常攻撃は一件 |
| ON_PARRY_SUCCESS | パリィのSP/硬直解除後、actorId/enemyId | 成立表示・旧効果互換。構えだけでは発火しない |
| ON_SWITCH_ENTRY | スロット・SP・ヘイト・段階更新後、actorId/outgoingId/stage | 交代表示・旧効果互換。突進ダメージが後続する |
| ON_ENEMY_DEFEATED | 勝利が確定した操作の終了時、floor/enemyId/won/rank | 討伐表示。報酬処理を購読へ移さない |
| ON_FLOOR_BOSS_VICTORY | 初回報酬・部屋の討伐状態・次層到達権更新後、floor | UIの終幕ロア・号外。クラウドは保存チェックポイントから同期 |
| ON_TOWN_ENTER | 帰還資産・仲間5フェーズ・回復確定後、floor/returnReason/digest配列 | 帰還バナー。自動帰還も同じRETURN |
| ON_BOSS_PHASE_2 | HP正かつ50%以下の未移行守護者で割込処理後、floor | UIの形態ロア。致死攻撃には発火しない |
| ON_SOUL_BURST | ソウル解放の攻撃と硬直処理後、actorId | 解放表示 |
| ON_DAMAGE_TAKEN | 敵の直接攻撃パケットで実損失が正、actorId/sourceId/damage/singleTarget/front | 被弾表示。多段は一パケット、継続・環境損失は含まない |
| ON_COMBAT_END | 勝敗・逃走で完了した操作の終了時、floor/enemyId/won/rank | 結果表示。勝利でも発火、逃走と敗北はwon:false |
| ON_FLOOR_UNLOCKED | 解放済み階層への能動的移動確定後、floor | 階層表示。名前は既存互換で維持 |

## 終了順序と再開

一回のstep/execute/switch内のダメージ、形態割込、技能解放等の通知を完了してから、勝利ならENEMY_DEFEATED、続いて常にCOMBAT_ENDを一度だけ発火する。入れ子の自動スイッチとミラーの内部攻撃セッションから別の終了通知を出さない。同じ経過時間で主人公と敵が共倒れなら敗北。毒で手番前に倒れた対象の手番開始は通知しない。戦闘終了の通知後、GameRuntimeが戦績・依頼・ドロップ・階層主勝利または帰還を処理する。

通知済みの完了は `outcomeNotified:true` をsnapshotに保存する。旧・新とも完了したsnapshotを復元しても歴史通知は再送しない。途中snapshotでは次の操作から新しい通知だけを出す。精算済みserialの再実行は報酬を増やさない。保存・通信の再試行で物語を再生成しない。

## 検証

core-runtimeのイベント契約テストで、payload改変、配送中の登録解除、同期例外と非同期拒否、直接致死・スイッチ致死・毒・炎上・同時死亡・形態移行、復元と二重精算、作戦初期適用を確認する。既存の全100層40万戦と途中再開監査も維持する。イベントバス単体は任意のJavaScript呼出し元の権限境界ではなく、外部JSONの検証は保存・クラウド層の責務。

`npm run verify` 全258件（core-runtime155件、ブラウザ36件）と基準40万戦が成功。[統合記録](../verification/val04-event-contracts.json)。
