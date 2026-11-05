# 『ネクロマンスブレイブ』カーディナルMCPサーバー・外部エージェントIF ＆ 自然言語ストーリー解釈・Codex Skills統合設計書（v1.0）

> NB1-01適用区分: 本文は旧個人攻略/旧競争世界の契約・履歴。新方式は[魔界・死霊方式の規則正本](necromance_rules_authority_spec.md)を優先し、[棚卸し](necromance_legacy_contract_inventory.md)に従う。数式の正本・命名・検閲・旧保存保全は継承するが、旧規則の数値や生成/API対応を新方式の実装済みと扱わない。
〜Codex等のコーディングエージェントからカーディナルの数理エンジンを直接呼び出すMCP（Model Context Protocol）仕様、自然言語の物語構想を厳密なゲームデータへ変換する2段階コンパイル機構、およびエージェント用Skills定義〜

## 1. 本仕様書の目的とアーキテクチャ全体像

本書は、これまでに定義した『カーディナル・システム』の全数理モデル（階層スケーリング、武器論理寿命、生態系・ソウル合成、剣技派生変異、6大ギャップ結合）を、**Codex・Claude Code・Cursor等のコーディングエージェントから直接呼び出して自律的に階層実装・シナリオ執筆・バランス監査を行える「MCP（Model Context Protocol）サーバーおよびCLIインターフェース」** としてパッケージ化する仕様を定義する。

さらに、数式だけでは表現しきれない **「各階層のストーリー、NPCの人間ドラマ、ボスの背景伝承、クエストの文脈」といった自然言語的な解釈が必要な領域** を、コーディングエージェントの推論能力（Skills）とカーディナルの決定論的制約（MCP Tools）の協調によって破綻なくデータ化するハイブリッド設計を確立する。

### 1.1 「数理のカーディナル（MCP）」×「物語解釈のエージェント（Skills）」協調モデル

コーディングエージェントにすべてを自由記述させると「数値バランスの崩壊」「未定義フラグの参照」「世界観・禁止語彙の逸脱」が発生し、逆に数式だけで生成すると「テキストが機械的なテンプレの繰り返し」になる。
これを解決するため、**「意味解釈・物語執筆はエージェント側（Skills）が担い、数値算出・スキーマ検証・アセット拘束はカーディナル側（MCP Server）が強制する」** 役割分担を採用する。

```
+===================================================================================+
|               【開発者 / ディレクターの自然言語プロンプト入力】                   |
|   例: 「第14層は水没した大聖堂。盲目の聖歌隊竜が排水弁を守っており、              |
|        先行した斥候が鍵を持って孤立しているストーリーと階層データを組んで」       |
+=========================================+=========================================+
                                          |
                                          v
+===================================================================================+
|          [ AGENT LAYER: Codex / Coding Agent + 専用 Agent Skills ]                |
|  ・Skill 1: `cardinal-story-weaver` (自然言語の物語構想を構造化意図Intentへ変換)  |
|  ・Skill 2: `cardinal-floor-architect` (MCPツール群を呼び出し階層マスタを構築)    |
|  ・Skill 3: `cardinal-balance-auditor` (3層/5層武器寿命・CTB硬直・禁則語を監査)   |
+===================+===========================================+===================+
                    | 1. 構造化意図 (Semantic Intent) 送信      | 3. 自然言語シナリオ執筆
                    |    (種族骨格/ギミック/戦闘ルール指定)     |    ＆ 静的パック焼き込み
                    v                                           v
+===================================================================================+
|         [ TOOL LAYER: Cardinal MCP Server (`@necromance/cardinal-mcp`) ]          |
|  ・Resources: `cardinal://schemas/*`, `cardinal://floor/{f}/scaling`, `blacklist` |
|  ・Tools    :                                                                     |
|    1) `cardinal_compute_floor_scaling`  (HP/ATK/Col/熟練度上限の厳密値算出)       |
|    2) `cardinal_compile_semantic_intent`(自然言語の意図からエネミー・M01〜M10生成)|
|    3) `cardinal_generate_unique_weapon` (階層ユニーク武具・刀身SVG・パッシブ出力) |
|    4) `cardinal_validate_story_script`  (16変数整合性・禁則語・巨塔伏線率の検閲)  |
|    5) `cardinal_audit_combat_simulation`(CTB模擬戦による勝率・ターン数自動検証)   |
+=========================================+=========================================+
                                          | 4. 検証済みの静的JSONマスタ出力
                                          v
+===================================================================================+
|       [ RUNTIME LAYER: ゲーム本体 (`FloorStaticManifest` + `StoryPackJSON`) ]     |
|  ・実機プレイ時は外部API通信ゼロ・0msで「リッチな物語体験」と「厳密な数理」が動作 |
+===================================================================================+
```

## 2. カーディナル MCP サーバー（`@necromance/cardinal-mcp`）インターフェース仕様

カーディナルの数理・生成エンジンを TypeScript（Node.js）製のローカルMCPサーバー（標準入出力 `stdio` 通信およびCLIコマンド両対応）として実装し、コーディングエージェントへ **Resources（参照知識）**、**Tools（生成・検証関数）**、**Prompts（定型ワークフロー）** の3種を公開する。

### 2.1 MCP Resources（エージェントが常時参照できる読み取り専用リソース）

エージェントがコンテキストウィンドウを浪費せずに必要な階層の定数やスキーマだけをオンデマンド取得できるURIエンドポイント。

| リソースURIパターン | 返却データ型 | 内容とエージェント側の利用目的 |
| :--- | :--- | :--- |
| `cardinal://constants/scaling-formulas` | `application/json` | ボスHP、敵ATK、武器基準値 $W_{\text{base}}(F)$、熟練度上限 $\text{ProfCap}(F)$、基準Colの確定数式と定数一覧。 |
| `cardinal://floor/{floor}/context-snapshot`| `application/json` | 指定階層 $F \in [1, 100]$ の環境Tier（1〜10）、標準カラーパレット、ボス環境ギミックID、前後の階層の武器クロスオーバー閾値。 |
| `cardinal://catalog/skeletons-and-rules` | `application/json` | 14大種族骨格（`SKEL_WOLF`〜`SKEL_DEMON`）、4大AIアーキタイプ、8大探索ノードギミック、5大特殊戦闘ルール（Rule A〜E）の定義一覧。 |
| `cardinal://governance/narrative-rules` | `application/json` | 16個の動的プレースホルダー変数（`{player_name}`, `{ally_dps}` 等）、アニメ固有名ブラックリスト、絵文字禁止規約、『天空の巨塔』4段階伏線注入率。 |
| `cardinal://skills/weapon-tree-master` | `application/json` | 7大武器種×6技（全42ソードスキル）と熟練度350/600での派生変異（剛閃・迅閃・穿閃・剛毅×5属性）の完全スキーマ。 |

### 2.2 MCP Tools（エージェントが呼び出す決定論的ジェネレータ ＆ バリデータ）

コーディングエージェントは、自身で電卓計算や乱数生成を行うことを禁じられ、必ず以下の6つのMCPツールを呼び出して数値とベースJSONを取得する。

#### Tool 1: `cardinal_compute_floor_scaling`
* **用途**: 指定した階層範囲 `[floorStart, floorEnd]` の全基礎スケーリング数値と、武器論理寿命（3層交代・5層交代）の境界値を算出する。
* **入力引数 (`inputSchema`)**:
  * `floorStart` (`integer`, `1..100`)
  * `floorEnd` (`integer`, `1..100`)
* **出力 (`outputSchema`)**:
  * 各階層の `levelCapInitial`, `levelCapMax`, `proficiencyCap`, `baseCol`, `mapRewardTotal`, `enemyBaseAtk`, `enemyBaseHp`, `subBossHp`, `floorBossHp`, `weaponBaseAtk`, および即戦力(`+5`)/大器晩成(`+15`)/階層ユニーク(`+10`)の攻撃力テーブル。

#### Tool 2: `cardinal_compile_semantic_intent`（自然言語解釈ブリッジの中核ツール）
* **用途**: エージェントが自然言語のストーリー構想から解釈・抽出した「構造化意図（`SemanticFloorIntent`）」を受け取り、数理的に整合したモンスター生態系（8枠）、ソウル結晶、および10大マイルストーン（`M01`〜`M10`）の骨格JSONへコンパイルする。
* **入力引数 (`inputSchema`)**:
  * `floor` (`integer`, `1..100`)
  * `storyThemeTitle` (`string`: エージェントが考案した階層サブタイトル)
  * `spotNames` (`string[6]`: 主街・フィールド・前線基地・サブダンジョン・古祠・迷宮区の名称)
  * `selectedSkeletons` (`object`: フィールドモブ・エリートA/B・中ボス・階層主に割り当てる `SpeciesSkeleton` コードと変異接辞)
  * `subDungeonCombatRule` (`enum`: `"RULE_A_SEAL_CORE"` / `"RULE_B_PART_BREAK"` / `"RULE_C_VIP_RESCUE"` / `"RULE_D_TREASURE_HUNT"` / `"RULE_E_MIRROR_DUEL"`)
  * `bossPhase2Concept` (`string`: ボスHP 50%以下での武器持ち替え・形態変化の演出コンセプト)
* **出力 (`outputSchema`)**:
  * 数式で厳密算出された全エネミーのステータス・弱点・行動木JSON、対応するソウル結晶データ、および `M01`〜`M10` のクエスト達成条件マスタ。

#### Tool 3: `cardinal_generate_unique_weapon`
* **用途**: 指定階層 $F$ の階層ユニーク武具マニフェスト（周期7の武器種、基礎ATK、最大`+10` ATK、固有シグネチャーパッシブ、16色パレット拘束済みのパラメトリック刀身SVGコード）を出力する。
* **入力引数 (`inputSchema`)**:
  * `floor` (`integer`, `1..100`)
  * `customMythicNameOverride` (`string?`: ストーリーに合わせたカスタム神話銘。省略時はカーディナルが自動命名)
  * `customLoreOverride` (`string?`: エージェントが執筆した武具伝承テキスト)

#### Tool 4: `cardinal_validate_narrative_and_script`
* **用途**: エージェントが執筆したストーリーイベント、情報屋の噂、黒鉄新聞記事、仲間会話テキストが、カーディナルの世界観統制ルールに違反していないかを静的解析・検閲する。
* **入力引数 (`inputSchema`)**:
  * `floor` (`integer`, `1..100`)
  * `narrativeBundle` (`FloorNarrativeBundle`: オープニング・前線基地イベント・中ボス封印演出・大扉発見・ボス戦開幕/撃破・新聞記事・噂話のテキスト群)
* **検閲・チェック項目**:
  1. **絵文字ゼロ検証**: Unicode絵文字領域の文字が1文字でも含まれていればエラー位置を返して却下。
  2. **アニメ固有名詞ブラックリスト検証**: 原作固有キャラ名・固有技名が含まれていれば即座にエラー返却。
  3. **一人称・仲間非干渉整合性チェック**: 仲間3名の参照に直書きの名前を使わず、標準プレースホルダー（`{player_name}`, `{ally_dps}`, `{ally_tank}`, `{ally_heal}`）を正しく使用しているか検証。
  4. **『天空の巨塔』伏線密度チェック**: 階層フェーズ（Phase 1: 1〜49層、Phase 2: 50〜89層、Phase 3: 90〜99層、Phase 4: 100層）に応じた巨塔キーワードが含まれているか診断。

#### Tool 5: `cardinal_audit_combat_simulation`
* **用途**: 生成または編集された階層主・中ボスの行動木JSONと、その階層の想定プレイヤーパーティ（適正Lv・大器晩成武器`+10`・ギミック封印有無）で高速モンテカルロCTB模擬戦（1,000試行 / 所要時間約50ms）を実行し、難易度バランスを監査する。
* **出力 (`outputSchema`)**:
  * `winRateGimmickUnsealed`（ギミック未封印時の勝率：目標 `15%〜30%`）
  * `winRateGimmickSealed`（サブダンジョン制覇・ギミック封印後の勝率：目標 `75%〜90%`）
  * `averageTurnsToBreak`（平均体幹BREAK到達ターン数）
  * `oneShotRiskDetected`（理不尽な即死コンボの有無と修正サジェスト）

#### Tool 6: `cardinal_bake_floor_package`
* **用途**: 検証を通過した数値マスタと自然言語ストーリーパックを統合し、ゲームランタイムがオフライン0msで読み込める確定マスタファイル（`dist/floors/floor_{F}_manifest.json`）として書き出す。

## 3. 自然言語的な解釈（ストーリー・文脈・演出）を扱う2段階変換パイプライン

「ストーリーやクエストの人間ドラマ、ボスの不気味な予兆セリフなど、自然言語的な解釈が必要な部分」を、ゲームエンジンの確定的なフラグ管理・CTB演出と噛み合わせるための専用設計。

### 3.1 自然言語ストーリーの「5大ナラティブ・アンカー（Narrative Anchors）」構造
各階層 $F$ のストーリーを自由形式の小説として書くのではなく、ゲームの進行マイルストーン（Gap 1 & Gap 2）と1対1で同期する **5つの構造化ドラマフック（Narrative Anchors）** として定義する。

| アンカーID | 発火タイミング（イベントHook） | 自然言語で表現すべきドラマ・文脈の役割 | ゲームシステムへの機械的接続（パラメータ変換） |
| :--- | :--- | :--- | :--- |
| **`ANC_01_ARRIVAL`** | 第 $F$ 層・主街への初到着時<br>（`ON_FLOOR_UNLOCKED`） | 新たな階層の視覚的風景、街の雰囲気、およびその階層を支配する脅威（環境ギミック）の第一印象を描写する。 | 情報屋の初期噂話プールと、主街背景の環境カラーパレット・環境音タグをセット。 |
| **`ANC_02_OUTPOST_CRISIS`**| 前線野営地（`SPOT_03`）到達時<br>（`M01_KEY_OUTPOST` 前後） | 前線部隊がなぜ足止めされているのか（例：「酸性鍾乳洞から湧き出る毒霧で迷宮深部へ進めない」）という具体的な危機と人間ドラマを提示する。 | クリア時に `M01_KEY_OUTPOST` ビットをONにし、ワールドマップ上の `SPOT_04_SUB_DUNGEON` と `SPOT_06_LABYRINTH` の霧を晴らす。 |
| **`ANC_03_GIMMICK_SEAL`** | サブダンジョン最奥中ボス撃破時<br>（`M02_SUB_BOSS` 達成瞬間） | ギミックの発生源（母胎核、古代動力炉、呪いの祭壇など）を破壊した際のカタルシスと、迷宮区の空気が浄化・変化した情景を描写する。 | `M02_SUB_BOSS` ビットをONにし、階層主の `environmentalAura` と連動スキルをパージ。同時に階層Lv上限を $10F$ へ解放する。 |
| **`ANC_04_BOSS_ENCOUNTER`**| 階層主部屋突入時 ＆<br>HP 50% Phase 2 変形時 | 階層主の威容、ギミック封印有無による開幕分岐セリフ、および **HP 50%以下で武装変形する際の劇的なバトルカットイン演出文** を描写する。 | `ON_BOSS_BATTLE_INIT`（封印分岐ログ）および `Phase2Transition`（行動カウント0c割り込み咆哮演出）へテキストをバインド。 |
| **`ANC_05_AFTERMATH_LORE`**| 階層主撃破 ＆ 次層開門時<br>（`ON_FLOOR_BOSS_VICTORY`）| 死闘を制した主人公と仲間3名（`{ally_dps}`, `{ally_tank}`, `{ally_heal}`）の労い合い、黒鉄新聞の号外記事、および『天空の巨塔』への伏線を開示する。 | `bossRoomState = CONQUERED` へ遷移し、新聞号外オブジェクトと次層解放イベントを発火。 |

### 3.2 自然言語から「戦闘ギミック・AI行動木」への意味マッピング規則
コーディングエージェントがストーリー設定（自然言語）から敵データを作る際、以下の **意味解釈マッピング辞書（Semantic-to-Mechanic Mapping）** に従ってカーディナルのオペコードへ翻訳する：

* **例1：ストーリー記述「ボスは巨大な盾で身を固め、こちらの大振りの隙を突いて処刑刃を振り下ろす」**
  *  エージェントの解釈：
    * 種族骨格：`SKEL_ARMOR` または `SKEL_GOLEM`（`AI_02_CRUSHER`）
    * Phase 1 スキルに `apply_buff(DEF +30%)` と `targetRule: "SNIPE_DELAY"`（硬直スナイプ）を配置
    * 弱点設定：盾の装甲を砕く打撃属性（`STRIKE`）を弱点に設定
* **例2：ストーリー記述「ボスは後半、翼を広げて冷気を放ち、凍りついた獲物を尾の一撃で粉々に砕く」**
  *  エージェントの解釈：
    * Phase 2 解禁スキル1：全体氷属性攻撃＋『凍結（`AIL_05_FREEZE`）』付与
    * Phase 2 解禁スキル2：凍結中の相手に対する打撃属性強撃（プレイヤー側だけでなくボス側も『氷砕き』コンボを狙ってくる緊張感の創出）
    * 情報屋アルゴの攻略手記に「後半の凍結ブレスの後は、ヒーラーの浄化薬かスイッチで前衛を逃がせ」という具体アドバイスを自動生成

### 3.3 ランタイムにおける `HybridCardinalTextProvider`（静的ベイク ＋ 動的テンプレートフォールバック）
ゲーム実行時には外部LLMを呼ばずオフライン0msで動作させるため、`ICardinalTextProvider` は以下の2層フォールバック構造を持つ：
1. **Layer 1: `BakedAgentStoryPack`（優先参照）**
   * 開発時にCodex等のエージェントが執筆し、`cardinal_validate_narrative_and_script` の検閲を通過してJSON化された高密度な階層固有シナリオ・セリフ・新聞記事。
2. **Layer 2: `MockCardinalTextProvider`（自動フォールバック）**
   * まだエージェントによる個別ストーリー執筆が行われていない階層（または無限生成ダンジョン階層）において、Gap 6 の決定論的テンプレートと16変数置換によって0msでテキストを返す安全網。
   * これにより、**「全100層が最初から100%遊べる状態」を維持したまま、重要な階層から順次コーディングエージェントにリッチな物語を書き足させる段階的アップデート** が可能になる。

## 4. Codex / コーディングエージェント用 Skills 設計（`.agents/skills/` 構成）

CodexやClaude Code等のエージェントが、毎回長いシステムプロンプトを与えられなくても自律的にカーディナルMCPを使いこなせるよう、リポジトリ内の `.agents/skills/`（または `.codex/skills/`）に配置する3つの専門スキルパッケージを定義する。

### 4.1 エージェント用スキルディレクトリ構造

```
.agents/skills/
  ├── cardinal-floor-architect/
  │     ├── SKILL.md                  # 階層設計・数値生成・MCP呼び出し手順書
  │     └── references/
  │           ├── biome_tiers.md      # Tier 1〜10の環境・パレット・ギミック一覧
  │           └── crossover_math.md   # 3層/5層武器寿命と熟練度キャップ数式
  ├── cardinal-story-weaver/
  │     ├── SKILL.md                  # 自然言語ストーリー執筆・5大アンカー・16変数規約
  │     └── references/
  │           ├── spire_lore_guide.md # 『天空の巨塔』4段階伏線ガイドライン
  │           └── forbidden_terms.md  # 絵文字禁止・アニメ固有名詞ブラックリスト
  └── cardinal-combat-balancer/
        ├── SKILL.md                  # ボス行動木・ソードスキル変異・模擬戦監査スキル
        └── references/
              └── ctb_and_opcodes.md  # CTB硬直・4バケットバフ・状態異常シナジー定義
```

### 4.2 Skill 1: `cardinal-floor-architect/SKILL.md`（階層アーキテクト・スキル定義）

```markdown
---
name: cardinal-floor-architect
description: 『ネクロマンスブレイブ』の新規階層データ（スポット、モンスター生態系、ソウル結晶、10大マイルストーン、街ショップ、階層ユニーク武具）をカーディナルMCPサーバー経由で設計・生成する際に使用するスキル。
---

# Cardinal Floor Architect Instructions

ユーザーから特定階層（第1層〜第100層）のデータ作成・拡張・修正を指示された場合、手作業でHPや攻撃力を当て推量で記述してはならない。必ず以下の手順で `cardinal-mcp` ツール群を実行すること。

## Step 1: 階層コンテキストとスケーリング基準値の取得
1. リソース `cardinal://floor/{floor}/context-snapshot` を読み取り、その階層が属する環境ブロック（Tier 1〜10）、標準属性、環境ギミックID（`GMK_01`〜`GMK_10`）を確認する。
2. ツール `cardinal_compute_floor_scaling(floorStart: F, floorEnd: F)` を呼び出し、確定した数値基準（`BossHP`, `EnemyATK`, `WeaponBaseATK`, `BaseCol`, `ProfCap`）を取得する。

## Step 2: 物語コンセプトから構造化意図（SemanticFloorIntent）への変換
ユーザーの自然言語による要望（例：「毒の沼地と巨大蜘蛛の巣」）を解釈し、以下の構造化パラメータへマッピングする：
- 6大スポット名称（`SPOT_01_TOWN` 〜 `SPOT_06_LABYRINTH`）
- 14大種族骨格（`SKEL_WOLF` 〜 `SKEL_DEMON`）からの通常モブ4種・エリート2種・中ボス1種・階層主1種の選定
- サブダンジョンに適用する特殊戦闘ルール（`RULE_A` 〜 `RULE_E`）

## Step 3: 生態系・クエスト・ユニーク武具のMCPコンパイル
1. `cardinal_compile_semantic_intent` を実行し、モンスター定義・ソウル結晶・10大マイルストーン（`M01`〜`M10`）のJSONを生成する。
2. `cardinal_generate_unique_weapon` を実行し、周期7（`(F-1)%7`）の武器種に従った階層ユニーク武具と刀身ジオメトリを生成する。
3. ストーリーテキストを追加する場合は、`cardinal-story-weaver` スキルを併用して検閲を通すこと。
```

### 4.3 Skill 2: `cardinal-story-weaver/SKILL.md`（自然言語ストーリー＆ロア執筆スキル定義）

```markdown
---
name: cardinal-story-weaver
description: 『ネクロマンスブレイブ』の階層ストーリー、クエストテキスト、情報屋の噂、黒鉄新聞記事、仲間会話、武具フレーバーロアを執筆・編集する際に使用する自然言語統制スキル。
---

# Cardinal Story Weaver Instructions

自然言語によるシナリオ、会話、フレーバーテキストを作成する際は、以下の世界観統制ルールと5大ナラティブ・アンカー規約を厳守すること。

## 1. 絶対遵守のフォーマット・世界観ルール
1. **絵文字の完全禁止**: すべての生成テキスト、JSON文字列、Markdown内において絵文字は1文字たりとも使用してはならない。
2. **アニメ固有名詞の完全排除**: 特定のアニメキャラクター名や固有スキル名は一切使用せず、ロール呼称または動的変数を使用すること。
3. **16個の標準プレースホルダー変数の使用**:
   - 主人公名: `{player_name}` / 主武器: `{player_weapon}` (`{player_weapon_type}`)
   - 仲間名: `{ally_dps}` (前衛/遊撃アタッカー), `{ally_tank}` (前衛盾役), `{ally_heal}` (後衛支援・回復役)
   - 階層要素: `{floor}`, `{tier_theme}`, `{boss_name}`, `{gimmick_name}`, `{sub_dungeon_name}`, `{unique_weapon}`
4. **一人称リーダー＆仲間自律性の尊重**:
   - 仲間3名は「主人公の従者」ではなく「対等な別プレイヤーの相棒」として描写する。
   - 仲間が自力で装備を更新・強化したことへの言及や、スイッチ連携・パリィへの信頼をセリフに反映する。

## 2. 『天空の巨塔（セレスティアル・スパイア）』4段階伏線ルール
現在の階層番号 F に応じて、地下迷宮の天蓋の上にある地上世界と『天空の巨塔』の伏線を以下のトーンで織り交ぜる：
- **第1層〜第49層 (Phase 1: 3%)**: 古代石碑（M07）や遺物の銘文にのみ「青き天蓋」「雲を貫く白き塔」の断片神話を混ぜる。
- **第50層〜第89層 (Phase 2: 15%)**: この地下空洞自体が地上の『天空の巨塔』を支える巨大な地下錨（アンカー）であるという構造解析を情報屋や壁画で語る。
- **第90層〜第99層 (Phase 3: 40%)**: 地上への生還が目前であることと、地上の中央にそびえる巨塔への挑戦予兆を前面に出す。
- **第100層 (Phase 4: 100%)**: 地下迷宮からの脱出と『天空の巨塔』開門を特別号外とメインシナリオで描く。

## 3. 必須バリデーション手順
執筆したテキスト群（`FloorNarrativeBundle`）は、ファイル保存前に必ず MCP ツール `cardinal_validate_narrative_and_script` に渡して検閲を実行し、エラー数が `0` であることを確認してから `cardinal_bake_floor_package` で書き出すこと。
```

### 4.4 Skill 3: `cardinal-combat-balancer/SKILL.md`（戦闘AI・バランス監査スキル定義）

```markdown
---
name: cardinal-combat-balancer
description: エネミーの行動木（Behavior Tree）、状態異常シナジー、ソードスキル派生変異、および武器クロスオーバー寿命のバランス調整・模擬戦検証を行う際に使用するスキル。
---

# Cardinal Combat Balancer Instructions

ボスやエリートのスキル構成・行動木（`behaviorNodes`）を設計または調整する際は、プレイヤーの戦術（パリィ・スイッチ・状態異常・サブダンジョン封印）が正しく報われるよう以下の原則を守ること。

## 1. ボス行動木とギミック封印（Gap 2）の設計原則
1. 階層主には必ず `sealMilestone: "M02_SUB_BOSS"` タグ付きの環境オーラ（`environmentalAura`）とギミック連動技を持たせる。
2. 大技（`isTelegraphedSkill: true`）には必ず `6c〜8c` の予兆カウントを設定し、プレイヤーが「残り5c以内のジャストパリィ」または「3段トリプル・チェインスイッチによる強制100% BREAK」で対抗できる余地を作る。
3. 俊敏型（`AI_01_ASSASSIN`）やPK伏兵には `targetRule: "SNIPE_DELAY"`（硬直20c以上の前衛を狙い撃つスキル）を持たせ、プレイヤーに大技後の `[Switch]` 硬直キャンセルを促す。

## 2. モンテカルロCTB模擬戦による必須検証
行動木JSONを作成・変更した後は、必ず MCP ツール `cardinal_audit_combat_simulation` を実行し、以下の合格基準を満たすまでウェイトや威力を微調整すること：
- ギミック未封印時（直行挑戦）の想定パーティ勝率: `15% 〜 30%`（歯ごたえのある高難度）
- ギミック封印時（サブダンジョン攻略後）の想定パーティ勝率: `75% 〜 90%`（準備が報われる正統バランス）
```

## 5. エージェントによる階層・ストーリー生成のエンドツーエンド実行フロー例

開発者がCodex等のエージェントに「第11層（Tier 2：水没回廊の最初の階層）のストーリーとマスタを作って」と1行指示した際、エージェント内部で自動的に走る処理シーケンス：

```
[Developer Input]
  "第11層（水没回廊の入口）のストーリーと階層マスタを生成して"
      |
      v
[Codex Agent: `cardinal-floor-architect` & `cardinal-story-weaver` Skills 起動]
  1. Read Resource: `cardinal://floor/11/context-snapshot`
     --> Tier 2 (水没回廊・湿原), 属性: ICE, ギミック: GMK_02_SUBMERGE (深淵高水圧: 硬直+25%延長),
         周期7ユニーク武器種: (11-1)%7 = 3 (`SCYTHE`: 大鎌) を把握。
  2. Call Tool: `cardinal_compute_floor_scaling(11, 11)`
     --> 第11層の BossHP=9,588, WeaponBaseATK=175, BaseCol=516 Col, ProfCap=280.8 を取得。
  3. Interpret Story Concept (Agent Natural Language Reasoning):
     --> 「第10層の黒鉄宮殿を抜け、水没した古代神殿都市『アクア・ヴェイル』へ到達。
          前線野営地は浸水で孤立しており、サブダンジョン『古代排水機構・第一動力室』を
          占拠する中ボス《深淵の大渦クラーケン幼体》を倒して排水バルブを起動すれば、
          階層主《海淵の竜騎士・リヴァイアサン・ガード》の『深淵高水圧』を封印できる」と構想。
  4. Call Tool: `cardinal_compile_semantic_intent(...)` & `cardinal_generate_unique_weapon(11)`
     --> エネミー8枠、ソウル結晶、M01〜M10、第11層ユニーク大鎌《蒼波の魔鎌・カリュブディス》を生成。
  5. Draft Narrative Bundle (Agent Writing):
     --> ANC_01〜ANC_05 の5大アンカーシナリオ、アルゴの排水室誘導ヒント、
         ヴェルナー(TANK)/セリス(DPS)/ノア(HEAL)の浸水回廊セリフ、黒鉄新聞号外を執筆。
  6. Call Tool: `cardinal_validate_narrative_and_script` & `cardinal_audit_combat_simulation`
     --> 絵文字ゼロ・禁則語ゼロ・16変数整合を確認。模擬戦勝率（未封印22%  封印後84%）を確認。
  7. Call Tool: `cardinal_bake_floor_package(11)`
     --> `floor_011_manifest.json` を出力して完了！
```

階層パッケージ2.16.0と作者定義1.0.0の共通入力、個人seed、受入検証、旧保存と差し替え規約は [INT-02追補](int02_authored_floor_package_spec.md) を正本とする。作者定義なしの旧保存は既定生成を維持する。

## INT-03 物語配信・保存追補（2026-10-28）

物語の発火時点、対象アイテムの変数置換、新聞の獲得確定、一度限りの記録、旧保存・独立乱数・表示エラー隔離は [INT-03追補](int03_narrative_delivery_spec.md) を正本とする。MCP検閲は `narrativeBundle` と同等の入口として `textPayload` にも対応する。
