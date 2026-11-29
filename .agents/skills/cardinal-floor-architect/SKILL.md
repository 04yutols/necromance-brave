---
name: cardinal-floor-architect
description: 魔界の章・地域・深度・死霊生態と、旧階層データをカーディナルで設計・生成する際に使用する。規則版・数式・生成/ベイクの適用範囲を照合する。
---

# Cardinal Floor Architect Instructions

## 規則と生成能力の選択

[AGENTS](../../../AGENTS.md)、[新規則正本](../../../docs/specs/necromance_rules_authority_spec.md)、タスクJSONを読む。新方式の文書契約版は実行用rulesetVersionではない。現行MCPの公開マニフェスト・入力検証・実装が対象規則へ対応しているか確認する。未対応なら設計成果物として残し、後続NB1-02/05/06へ渡す。旧コンパイラの成果物を新方式として返さない。

新方式では章・地域・深度・事件到達・安全点を分離する。採用済み章表と知識/事件条件から生成し、章番号やB0/EXをScalerのfloorへ代入しない。深度との対応と数値は正規Rulesで監査する。HP/ATK/成長/費用を手計算の近似や人数比で補わない。各エリア内部の区画タイル盤面の設計・検証・適用は [cardinal-area-board](../cardinal-area-board/SKILL.md) の手順とカーディナル盤面検証契約を使用する。

死霊の由来・適格性・遭遇身体/獲得機会/核/個体の参照を保持する。人物、変成体、人格拘束、複製魂、勇者本人を通常獲得へ入れない。主人公＋0〜3体、所持12体、二重成長と個体育成/連結補正の区別を入力にする。旧装備ソウルを新規核へ変換しない。

新方式の生成/ベイク対応後はseed・規則/生成器/マスタ版・意味入力・出所digest・検証結果を固定する。検証後の入力差分を拒否し、生成先を手編集しない。物語を含む場合はstory-weaverの知識/検閲手順を適用する。通常保存や公開先への混入は生成完了と分ける。

## 旧方式の生成手順

旧個人攻略/旧競争世界のデータを明示的に扱う場合だけ、次を使う。

1. `cardinal://floor/{floor}/context-snapshot`と[旧環境表](references/biome_tiers.md)を参照し、`cardinal_compute_floor_scaling`（またはCardinalFloorScaler）から基準値を取得する。[数式参照](references/crossover_math.md)は計算結果の代用にしない。
2. `SemanticFloorIntent`へ旧6スポット、骨格、旧特殊戦闘規則を構造化し、`cardinal_compile_semantic_intent`で生態系/ソウル/10マイルストーンを生成する。
3. `cardinal_generate_unique_weapon`で旧周期7のユニーク武具を生成する。旧Tier環境やM01〜M10を新方式へ自動必須化しない。
