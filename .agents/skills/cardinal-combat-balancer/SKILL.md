---
name: cardinal-combat-balancer
description: エネミーの行動木（Behavior Tree）、状態異常シナジー、ソードスキル派生変異、およびCTB模擬戦による勝率バランス監査を行う際に使用するスキル。
---

# Cardinal Combat Balancer Instructions

ボスやエリートのスキル構成・行動木（`behaviorNodes`）を設計または調整する際は、プレイヤーの戦術（パリィ・スイッチ・状態異常・サブダンジョン封印）が正しく報われるよう以下の原則を守ること。

## 1. ボス行動木とギミック封印（Gap 2）の設計原則
1. 階層主には必ず `sealMilestone: "M02_SUB_BOSS"` タグ付きの環境オーラ（`environmentalAura`）とギミック連動技を持たせる。
2. 大技（`isTelegraphedSkill: true`）には必ず `6c〜8c` の予兆カウントを設定し、プレイヤーが「残り5c以内のジャストパリィ」または「3段トリプル・チェインスイッチによる強制100% BREAK」で対抗できる余地を作る。
3. 俊敏型（`AI_01_ASSASSIN`）やPK伏兵には `targetRule: "SNIPE_DELAY"`（硬直20c以上の前衛を狙い撃つスキル）を持たせ、プレイヤーに大技後の `[Switch]` 硬直キャンセルを促す。

## 2. モンテカルロCTB模擬戦による必須検証
行動木JSONを作成・変更した後は、必ず `cardinal_audit_combat_simulation` を実行し、以下の合格基準を満たすまでウェイトや威力を微調整すること：
- ギミック未封印時（直行挑戦）の想定パーティ勝率: `15% 〜 30%`
- ギミック封印時（サブダンジョン攻略後）の想定パーティ勝率: `75% 〜 90%`
