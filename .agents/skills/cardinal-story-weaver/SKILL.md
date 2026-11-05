---
name: cardinal-story-weaver
description: 魔界の章・事件・人物の知識に沿う会話、噂、新聞、武具ロアと、旧階層ナラティブを執筆・検閲する際に使用する。
---

# Cardinal Story Weaver Instructions

## 共通の検閲と命名

[AGENTS](../../../AGENTS.md)、[新規則正本](../../../docs/specs/necromance_rules_authority_spec.md)と対象タスクの採用資料を読む。絵文字ゼロ・禁止固有名ゼロを守る。[禁止語規約](references/forbidden_terms.md)を参照し、人物名はSyllableNameGenerator、ロール呼称、契約済みプレースホルダーを使う。原本の固定人物は役割で参照し、未添付の口調や来歴を創作で埋めない。

現行16変数の名前は次のとおり。新方式の束縛はNB1-05/06で整える。未実装の変数を独自追加せず、未出撃枠を生者や勇者本人で埋めない。

`player_name`, `player_weapon`, `player_weapon_type`, `ally_dps`, `ally_dps_weapon`, `ally_tank`, `ally_tank_weapon`, `ally_heal`, `floor`, `tier_theme`, `boss_name`, `gimmick_name`, `sub_dungeon_name`, `unique_weapon`, `tier_low_ore`, `tier_high_ore`（本文では`{...}`で使用）。

## 新方式の執筆

主人公自身が闇の魔族の勇者かつネクロマンサーであり、勇者本人の魂は意志を持つ親友として同居する。別身体・死霊の指示/服従・通常召喚枠へ入れない。魔物の死霊は最大3体の継続個体であり、生者三人の対等なプレイヤー会話を流用しない。通常時の勇者性と、本人の魔神化を区別する。

採用済み12章＋EXの因果表、事件所有、本人の知識/開示段階から、発火条件・話者・既知情報・不可逆結果・表示/既読を分ける。固定の悲劇や解放を通常の獲得/再構成で覆さず、CPU先行で本人の事件を消化しない。魂の損耗を反復回数への永久課金にせず、著作した事件結果へ接続する。未開示の真相は記事/技名/通知件数にも漏らさない。旧巨塔伏線と5アンカーを新方式の必須展開にしない。

生成物の規則版・変数束縛・検閲器・ベイク入口が新方式に対応したことを確認してから検閲/ベイクする。現行`FloorNarrativeBundle`の必須仲間変数や巨塔条件を満たすために旧設定を注入しない。未対応なら著作文書として保存し、未検閲/未ベイクと明記してNB1-05/06・NB3-03へ渡す。テキストの語彙検査だけで知識/到達の合格にはしない。

## 旧方式のナラティブ

旧バンドルだけは生者三名を対等な別プレイヤーとして描き、5アンカー（到着/野営地危機/M02封印/ボス遭遇/撃破後）と[旧巨塔ガイド](references/spire_lore_guide.md)を用いる。

旧`FloorNarrativeBundle`や旧対応`textPayload`は保存/ベイク前に`cardinal_validate_narrative_and_script`でエラー0を確認する。検閲成功・旧規則版・元入力digestを記録し、新方式の検証証跡へ流用しない。
