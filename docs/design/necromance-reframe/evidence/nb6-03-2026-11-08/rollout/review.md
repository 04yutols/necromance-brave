# NB6-03 死霊・武器・技・敵・魔神化・音の横展開

主人公の常用技、5枠装備・アーキタイプ武器造形、魔神化の造形・動作・音の変化、出撃死霊（狼・甲殻・浮遊）、敵・ボス（番獣・先代軍団長・寺院騎士・先代勇者・魔王）のピクセル素材接続を戦場キャンバス（`nb-hero-sword`）へ横展開し、[戦闘演出の契約](../../../../../specs/necromance_battle_presentation_spec.md)に表現台帳を記録した。

## 実装内容

1. **主人公常用技と装備アーキタイプの接続**:
   - `NRA_HERO_ATTACK`: 横斬り（`FIRE_SWEEP`）、三角波 `120 -> 64 Hz`
   - `NRA_HERO_BREAK` / `NRA_RESONANCE`: 大断ち（`HEAVY_CLEAVE`）、三角波 `123 -> 62 Hz`
   - `NRA_WEAPON_APPLICATION`: 踏み込み突き（`THUNDER_THRUST`）、三角波 `185 -> 110 Hz`
   - 5枠装備（`NB-EQUIPMENT-1.0.0`）有効時は武器アーキタイプに応じて刀身種別（`ASSASSIN` -> `DAGGER`、`GALE` -> `RAPIER`、`EXECUTIONER` -> `KATANA`、`WARDEN`/`WARLORD` -> `SWORD_1H`）と腕防具（`ARM` -> `SHIELD`）を反映し、旧保存では `SWORD_1H` と `EMPTY` を保持する。
2. **魔神化の造形・動作・音の変化**:
   - 魔神化発動中（`ACTIVE`）は深淵の紅紫パレット、頭部の双角、拡大された紅魂紋を描画する。
   - `NRA_DEMON_STRIKE` は深淵断ち（`HEAVY_CLEAVE`）と紅紫十字重衝突閃光を再生し、覚醒時（`196 -> 392 Hz`）と打撃時（`98 -> 49 Hz`）にノコギリ波の低音共鳴を鳴らす。
3. **出撃死霊と敵・ボスのピクセル素材接続**:
   - 出撃死霊（`NRS_WOLF` / `NRS_SHELL` / `NRS_WISP`）を右向き反転で描画し、敵・ボス（`NRE_ABYSS_MONARCH` -> `DEMON_LARGE`、`NRE_FIRST_COMMANDER` -> `KOBOLD_LORD_BLADE`、`NRE_TEMPLE_KNIGHT` -> `KOBOLD_LORD_SHIELD`、`NRE_BOUND_PREDECESSOR` -> `WRAITH_LARGE`、一般敵 -> `WOLF` / `INSECT` / `WRAITH`）を構え予兆（`data-tell="true"`）・被弾（`HURT`）・待機（`IDLE`）の姿勢で描画する。
   - 救援対象（`RESCUE`）のランタンSVGと、`prefers-reduced-motion: reduce` 時のSVGフォールバックを維持する。

## 検証

`verify:necromance:presentation-ui` 全12ステップが通過し、`presentationUi` と `lateCombatUi` がともに `PASSED`。

- [魔神化の発動中画面（320×568）](run/presentation-ui-tests/browser-artifacts/tests/necromance-presentation-fo-f33d2--and-fit-all-portrait-sizes/demon-320x568.png)
- [救援の検証戦画面（320×568）](run/presentation-ui-tests/browser-artifacts/tests/necromance-presentation-fo-f33d2--and-fit-all-portrait-sizes/rescue-320x568.png)
- [通常戦闘の待機画面（320×568）](run/presentation-ui-tests/browser-artifacts/tests/necromance-presentation-th-6290b-the-battle-in-the-normal-UI/hero-sword-idle-320x568.png)
- [通常攻撃の接触フレーム](run/presentation-ui-tests/browser-artifacts/tests/necromance-presentation-th-6290b-the-battle-in-the-normal-UI/hero-sword-impact.png)
- [深度100 魔王戦の一画面表示（320×568）](run/late-combat-ui-tests/browser-artifacts/tests/necromance-late-combat-lat-35374-e-normal-route-at-depth-100/monarch-320x568.png)
- [実行報告](run/report.json)
- [照合結果](verification.json)

物語本編での魔神化初習得イベント演出と実機端末での振動・音響評価は後続タスク（NB7）の範囲とし、gameゲートは `NOT_READY` を維持する。
