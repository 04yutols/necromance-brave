---
name: cardinal-story-weaver
description: 『ネクロマンスブレイブ』の階層ストーリー、5大ナラティブ・アンカー、情報屋の噂、黒鉄新聞記事、仲間会話、武具フレーバーロアを執筆・編集する際に使用する自然言語統制スキル。
---

# Cardinal Story Weaver Instructions

自然言語によるシナリオ、会話、フレーバーテキストを作成する際は、以下の世界観統制ルールと5大ナラティブ・アンカー規約を厳守すること。

## 1. 絶対遵守のフォーマット・世界観ルール
1. **絵文字の完全禁止**: すべての生成テキスト、JSON文字列、Markdown内において絵文字は1文字たりとも使用してはならない。
2. **アニメ固有名詞の完全排除**: 特定のアニメキャラクター名や固有スキル名は一切使用せず、ロール呼称または動的変数を使用すること（`references/forbidden_terms.md` 参照）。
3. **16個の標準プレースホルダー変数の使用**:
   - 主人公名: `{player_name}` / 主武器: `{player_weapon}` (`{player_weapon_type}`)
   - 仲間名: `{ally_dps}` (前衛/遊撃アタッカー), `{ally_tank}` (前衛盾役), `{ally_heal}` (後衛支援・回復役)
   - 階層要素: `{floor}`, `{tier_theme}`, `{boss_name}`, `{gimmick_name}`, `{sub_dungeon_name}`, `{unique_weapon}`, `{tier_low_ore}`, `{tier_high_ore}`
4. **一人称リーダー＆仲間自律性の尊重**:
   - 仲間3名は「主人公の従者」ではなく「対等な別プレイヤーの相棒」として描写する。

## 2. 5大ナラティブ・アンカー（Narrative Anchors）の執筆構成
- `ANC_01_ARRIVAL`: 第F層・主街への初到着時の風景と環境ギミックの脅威描写。
- `ANC_02_OUTPOST_CRISIS`: 前線野営地（`M01_KEY_OUTPOST`）での危機とサブダンジョンへの誘導。
- `ANC_03_GIMMICK_SEAL`: サブダンジョン最奥中ボス撃破（`M02_SUB_BOSS`）によるボスギミック封印のカタルシス描写。
- `ANC_04_BOSS_ENCOUNTER`: 階層主部屋突入時（ギミック封印有無による2分岐）およびHP 50%以下のPhase 2武装変形カットイン。
- `ANC_05_AFTERMATH_LORE`: 階層主撃破後の仲間との労い合い、黒鉄新聞号外、および『天空の巨塔』への伏線（`references/spire_lore_guide.md` 参照）。

## 3. 必須バリデーション手順
執筆したテキスト群（`FloorNarrativeBundle`）は、保存前に必ず `cardinal_validate_narrative_and_script` に渡して検閲を実行し、エラー数が `0` であることを確認すること。
