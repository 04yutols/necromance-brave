# 『ネクロマンスブレイブ』マスターアーキテクチャ完全統合仕様書（v2.0・コーディングエージェント実装ブループリント完結版）

> NB1-01適用区分: 本文は旧個人攻略/旧競争世界の契約・履歴。新方式は[魔界・死霊方式の規則正本](necromance_rules_authority_spec.md)を優先し、[棚卸し](necromance_legacy_contract_inventory.md)に従う。数式の正本・命名・検閲・旧保存保全は継承するが、旧規則の数値や生成/API対応を新方式の実装済みと扱わない。

現行のキャラ・武器・戦闘の生成ビジュアルは、ユーザーが採用した[黒鉄の版画（VIS-01）](vis01_black_iron_visual_spec.md)に従う。本書中の64×64 Paper Doll表記は旧方式の記録であり、240×320の共通合成・滑らかな表示を優先する。

自律する複数パーティ、独立受注、世界初攻略、設計モデルによる満足度評価の実装向け契約は [自律世界の詳細設計](world_simulation_detail/README.md) を参照する。カーディナルの正本/生成/評価/MCPとversion 2での独立受注を基盤実装した。version 3の世界時計・複数CPU遠征・共有初攻略とローカル保存/画面も接続した。現行の実装範囲は [競争世界の実装契約](world_runtime_implementation_spec.md) を参照。旧セーブは従来の契約を維持する。

クエストの達成可能性・反復負担・選択・発見、満足度モデル、人の評価を用いた任意の補正は [クエスト体験評価](quest_experience_evaluation_spec.md) を参照する。評価基盤は実装済みで、実プレイの証跡統合と校正は継続する。評価器が既存の進行・戦闘規則を自動変更することはない。

戦術・探索・育成・物語を支える体験配置、物語を追いやすくする設定、起動中に活動する別パーティのCPU冒険者は [自律冒険者の世界の設計案](autonomous_adventurer_world_spec.md) を参照する。CPUとの攻略競争と先行達成の受入れ、およびクエストのパーティ別受注・独立達成はユーザー選択済み。世界で一度の階層主討伐と、他パーティのクリアでは終了しない通常クエストを分けて新規則として設計する。実装前の案であり、現行の個人攻略・依頼・保存契約へ自動適用しない。

新規登録の長編依頼、標準初回攻略300〜400時間の設計予算、五層・二十五層の節目ボスの比較は [長編進行追補](long_campaign_quest_and_boss_spec.md) を優先する。通常基準の勝率帯と、同条件から下げる節目のポイント差を区別する。

通常育成からの追加修練・極限戦技・単独試練の自然取得、四作戦に併用する反撃支援、手動剣技の硬直入力は [VAL-02追補](val02_natural_authority_reachability_spec.md) に従う。資格ゲートとScalerの熟練上限は緩和しない。

戦績の加算/昇格/重複防止、試練候補と授与の保存境界は [SPEC-08追補](spec08_telemetry_and_trial_boundaries_spec.md) を優先する。

権能係数・装備許可・秘奥義の総倍率保存は [SPEC-07追補](spec07_authority_coefficients_spec.md) を優先する。

ボス効果の数値オペコード・同時発生の順序・予兆とパリィSP収支は [SPEC-06追補](spec06_boss_effects_and_resolution_spec.md) に従う。

施設価格・食材取得・料理・魂融合・情報屋・救援回収・個人財布・取引の原子性は [SPEC-05追補](spec05_facilities_and_growth_economy_spec.md) を優先する。
〜全5層システムアーキテクチャ、モノレポディレクトリ構成、全データストアスキーマ、全15イベントバス契約、モジュール間コールグラフ、全確定数理モデル、およびコーディングエージェント（Codex等）向け段階的実装プロトコル〜

数式・マスタの正本、端数処理、固定遭遇、生成経路は [SPEC-01追補](spec01_master_data_authority_spec.md) を参照する。参照表の旧値と競合する場合も同追補に従う。
ソウルの係数・効果・重複・再計算・保存互換性は [SPEC-02追補](spec02_soul_effects_spec.md) に従い、`CardinalSoulRules` を共用する。
経験値・能力成長・敵DEF/AGI基準は [SPEC-03追補](spec03_progression_and_enemy_stats_spec.md) に従う。
罠DC・暗闇・開幕30c効果・宝箱の状態遷移は [SPEC-04追補](spec04_traps_and_chests_spec.md) に従う。

## 1. 本書の目的：コーディングエージェントによる完全自律実装の実現

本書は、『ネクロマンスブレイブ』の全18仕様書・マスタデータ定義を単一の実装設計図（Master Blueprint）として統合した **v2.0 完全統合版** である。
Codex・Claude Code・Cursor等のコーディングエージェントに本書（および関連マスタJSON）を渡すだけで、**追加の仕様確認や数値の当て推量を一切行わずに、バックエンドの数理エンジン・MCPサーバーからフロントエンドの9:16縦画面UIまでを一気通貫で実装・テストできる状態** を保証する。

### 1.1 システム全体5層レイヤー構造（5-Layer Architecture）

```
+===================================================================================+
|         [ LAYER 0: AGENTIC AUTHORING & MCP LAYER (開発・量産統制層) ]             |
|  ・Coding Agent (Codex / Claude Code) + `.agents/skills/` (3大専門スキル)         |
|  ・`@necromance/cardinal-mcp` (5 Resources / 6 Deterministic Tools / Simulator)   |
+=========================================+=========================================+
                                          | Static Bake (`floor_{F}_manifest.json`)
                                          v
+===================================================================================+
|                      [ LAYER 1: UI / PRESENTATION LAYER ]                         |
|  ・9:16 縦画面3ゾーン固定レイアウト (Header 6% / Stage 80% / Thumb Console 14%)   |
|  ・ProceduralWeaponRenderer (UI用ベクターSVG ＆ 64x64 Paper Doll 4層ドット合成)   |
|  ・TownActivityDigestBanner (上部3秒自動消去トースト ＆ 冒険日誌ログビューア)     |
+=========================================+=========================================+
                                          | Event Dispatch / State Subscription
                                          v
+===================================================================================+
|                     [ LAYER 2: CORE GAME RUNTIME ENGINE ]                         |
|  ・CTBTimelineEngine (行動順計算・WTディレイ・技後硬直・コンボ硬直軽減・パリィ)   |
|  ・PartyFormation & AllyCombatAIEngine (前後衛4人ローテ・4大スタンス・投薬・救出) |
|  ・CombatDamage & BuffResolver (4バケット乗算・6大状態異常・氷砕き・大出血)       |
|  ・CardinalEnemyAIEngine (硬直スナイプ・ヘイト重み抽選・4大アーキタイプ行動木)    |
|  ・FloorProgression & ReconManager (霧開拓・DEX索敵看破・8大探索ギミック・ボス遷移)|
|  ・Blacksmith & SoulLabEngine (+1〜+15強化・5:1精錬・ソウル共鳴刻印・限界突破)    |
+=========================================+=========================================+
                                          | Interface Contract (Gap 1 〜 Gap 6 + Telemetry)
                                          v
+===================================================================================+
|                  [ LAYER 3: CARDINAL PROCEDURAL GENERATOR LAYER ]                 |
|  ・SyllableNameGenerator (3層音節文法2,688通り＋ゲーマータグ25%・ロール音素重み)  |
|  ・CardinalFloorScaler (全100層ステータス・熟練度上限・基準Col・3層/5層武器寿命)  |
|  ・CardinalMonsterAndSoulGenerator (14骨格×10Tier×8変異・行動木・ソウル結晶合成)  |
|  ・CardinalQuestAndTrialGenerator (標準10大マイルストーン M01〜M10 自動構築)      |
|  ・CardinalTownEconomyGenerator (7武器種常設・掘り出し物・ソウル共鳴クラフト生成) |
|  ・CardinalSkillMutationEngine (基本42剣技×4優位Stat×5属性＝840通りの派生進化)    |
|  ・CardinalUniqueSkillSynthesizer (Tier1戦績120通り＆Tier2秘匿権能224通り自動合成)|
|  ・HybridCardinalTextProvider (エージェント静的StoryPack＋16変数動的テンプレート) |
+=========================================+=========================================+
                                          | Read / Write (Local-First + Delta Sync)
                                          v
+===================================================================================+
|                [ LAYER 4: DATA STORE LAYER (IndexedDB + Cloud Delta) ]            |
|  [1] ProfileStore       (アカウント・シード・基礎Stat・7武器熟練度・戦績・権能)   |
|  [2] InventoryStore     (主人公資産・武具・ソウル・食材・仲間3名の装備＆個人財布) |
|  [3] FloorProgressStore (全100層のスポット別踏破率・16bitマイルストーン・ボス状態)|
|  [4] EphemeralRunState  (探索中ノード深度・前後衛陣形・結晶無効化・料理・未鑑定品)|
+===================================================================================+
```

## 2. リポジトリ・モノレポ標準ディレクトリ構成（Target Repository Layout）

コーディングエージェントがプロジェクトを初期化する際、以下の TypeScript モノレポ構成（`pnpm workspaces` または `npm workspaces`）を標準とする。ゲームエンジン本体（`cardinal-engine` と `core-runtime`）は DOM に一切依存しない純粋な TypeScript パッケージとして分離し、MCPサーバーとブラウザUIの双方から100%同一コードを参照する。

```
necromance-brave/
  ├── package.json
  ├── tsconfig.base.json
  ├── .agents/
  │     └── skills/                                 # Codex / Coding Agent 用専門スキル群
  │           ├── cardinal-floor-architect/SKILL.md
  │           ├── cardinal-story-weaver/SKILL.md
  │           └── cardinal-combat-balancer/SKILL.md
  ├── packages/
  │     ├── cardinal-engine/                        # [Layer 3] 純粋数理・プロシージャル生成コア (DOM非依存)
  │     │     ├── src/
  │     │     │     ├── prng/SeededPRNG.ts
  │     │     │     ├── naming/SyllableNameGenerator.ts
  │     │     │     ├── scaling/CardinalFloorScaler.ts
  │     │     │     ├── ecosystem/CardinalMonsterAndSoulGenerator.ts
  │     │     │     ├── quests/CardinalQuestAndTrialGenerator.ts
  │     │     │     ├── economy/CardinalTownEconomyGenerator.ts
  │     │     │     ├── weapons/CardinalUniqueGenerator.ts
  │     │     │     ├── skills/CardinalSkillMutationEngine.ts
  │     │     │     ├── skills/CardinalUniqueSkillSynthesizer.ts
  │     │     │     ├── dungeon/CardinalDungeonDAGGenerator.ts
  │     │     │     └── text/HybridCardinalTextProvider.ts
  │     │     └── src/generated/masters/  # docs/specs/から生成、Git管理外
  │     │           ├── weapon_sword_skills_master.json
  │     │           ├── tier1_floor1_to_10_master_data.json
  │     │           └── cardinal_procedural_generators_config.json
  │     ├── core-runtime/                           # [Layer 2 & 4] 戦闘CTB・AI・街バッチ・IndexedDBストア
  │     │     ├── src/
  │     │     │     ├── store/GameSaveStore.ts
  │     │     │     ├── events/GlobalEventBus.ts
  │     │     │     ├── combat/CTBTimelineEngine.ts
  │     │     │     ├── combat/CombatDamageAndBuffResolver.ts
  │     │     │     ├── combat/StatusAilmentManager.ts
  │     │     │     ├── combat/PartyFormationManager.ts
  │     │     │     ├── ai/AllyCombatAIEngine.ts
  │     │     │     ├── ai/CardinalEnemyAIEngine.ts
  │     │     │     ├── town/AllyTownBatchProcessor.ts
  │     │     │     ├── town/BlacksmithAndSoulLabEngine.ts
  │     │     │     └── dungeon/FloorProgressionAndReconManager.ts
  │     ├── cardinal-mcp/                           # [Layer 0] コーディングエージェント接続用 MCP サーバー
  │     │     ├── src/
  │     │     │     ├── index.ts                    # stdio / SSE MCP エントリポイント
  │     │     │     ├── resources.ts                # 5大リソースURIハンドラ
  │     │     │     ├── tools.ts                    # 6大生成・検証・模擬戦ツール
  │     │     │     └── simulator/MonteCarloCTBSimulator.ts
  │     └── ui-client/                              # [Layer 1] 9:16 モバイル縦画面 Web クライアント (Vite)
  │           ├── index.html
  │           └── src/
  │                 ├── screens/WorldMapScreen.ts
  │                 ├── screens/DungeonExploreScreen.ts
  │                 ├── screens/CombatHudScreen.ts
  │                 ├── screens/TownHubAndSoulLabScreen.ts
  │                 └── renderer/ProceduralWeaponAndPaperDollRenderer.ts
```

## 3. 全データストア構造（Full Data Store Schema v2.0）

ローカルファースト（IndexedDB）で永続化され、チェックポイント（`ON_TOWN_ENTER` 街帰還時・`ON_FLOOR_BOSS_VICTORY` 階層主撃破時）でのみクラウドへ差分（Delta）同期される4大データストアの確定スキーマ。

### 3.1 `ProfileStore`（コアプロファイル・育成・7大武器熟練度・戦績テレメトリ・合成ユニーク領域）

| フィールド名 | データ型 | 説明・関連仕様 |
| :--- | :--- | :--- |
| `accountId` | `uint64` | プレイヤー固有識別子。決定論的PRNGのマスターシード計算に使用。 |
| `masterSeed` | `uint32` | $\text{Seed} = (\text{accountId} \times 10007) + (\text{Floor} \times 997) + (\text{Slot} \times 31)$ の基準値。 |
| `playerName` | `string` | 主人公の名前（音節文法または手動入力、4〜6文字、アニメ固有名ブラックリスト適用済）。 |
| `playerLevel` | `int` | 主人公の現在レベル（`1 〜 1000`、初期キャップ $10F-2$、`M02`達成後 $10F$）。 |
| `playerBaseStats` | `int[4]` | 装備補正を除いた素の基礎ステータス（`STR`, `VIT`, `AGI`, `DEX`）。1Lvごとに各`+1`自動成長＋自由割振`+3pt`。 |
| `unallocatedStatPoints`| `int` | 未割り振りの自由ボーナスポイント残数。 |
| `highestFloorReached` | `int` | 現在到達している最高階層番号（`1 〜 100`、75層で秘匿ユニークGate 1解放、100層制覇で天空の巨塔解放）。 |
| `currentActiveFloor` | `int` | 現在滞在または探索中の階層番号（`1 〜 100`）。 |
| `currentTacticsStance`| `enum` | 全体作戦指示（`FOCUS_ASSAULT` / `HATE_DIVERT` / `DEFENSE_HEAL` / `ACTIVE_SWITCH`）。カウント消費`0c`で切替可。 |
| `proficiencyMap` | `float[7]` | 7大武器種（直剣/細剣/両手斧/大鎌/刀/短剣/両手大槌）の熟練度（`0.0 〜 1000.0`、階層上限 $\min(1000, 200+8.08(F-1))$）。 |
| `unlockedSkillIds` | `string[][]` | 7武器種ごとの習得済みソードスキルID配列（熟練度 `0, 50, 120, 200, 350, 500` で自動アンロック）。 |
| `synthesizedTier1Skills`| `UniqueDef[]`| `CardinalUniqueSkillSynthesizer` で自動合成された Tier 1 戦績ユニークスキル配列（全120通りから格納）。 |
| `synthesizedTier2Authorities`| `UniqueDef[]`| 最終盤6大ゲート突破により創発された Tier 2 秘匿ユニークスキル＆専用秘奥義データ（全224通り）。 |
| `activeTier2SkillUid` | `string?` | 現在アクティブ化している Tier 2 秘匿ユニークスキルUID（`TOPOLOGY_DUAL`, `TITAN`, `AEGIS`, `IAI`）。 |
| `combatTelemetry` | `TelemetryStruct`| 10大戦績カウンタ（瀕死勝利数、パリィ成功数、スイッチ数、BREAK数、スキル使用数、無被弾勝利数等）。 |
| `recentTextRingBuffer`| `string[10]`| Gap 6 のテキスト重複排除用リングバッファ（直近表示した10件のテンプレートID）。 |

### 3.2 `InventoryStore`（経済・武具・ソウル・食材・仲間3名自律ステータス領域）

| フィールド名 | データ型 | 説明・関連仕様 |
| :--- | :--- | :--- |
| `playerWallet.col` | `int64` | 主人公の所持通貨（Col）。 |
| `playerWallet.lowOre` / `midOre` / `highOre` | `int32` | 主人公の3段階鉱石所持数（`5:1` 上位精錬、新Tier進出時 `2:1` 自動換算）。 |
| `playerWallet.soulDust`| `int32` | ソウル・ラボでの限界突破・ソケット拡張に使用する「魂の粉塵」。 |
| `playerPotionPouch` | `PotionPouch`| 主人公の携帯ポーション枠（HPポーション最大6個、浄化薬アンチドーテ結晶最大4個）。 |
| `cookingIngredients` | `ItemCountMap` | 野営料理および酒場料理に使用する食材ストック（『魔獣の上肉』『古代ハーブ』『極上兎肉』等）。 |
| `playerEquippedWeapon`| `WeaponItem` | 主人公の現在装備中の主武器オブジェクト（`plusLevel`, `sockets[1..3]`, `imprintAffix?`, `signaturePassive?`）。 |
| `playerSubHandItem` | `Equipment?` | 主人公の副装備（通常は盾、`TOPOLOGY_DUAL` 時は第2の片手武器、`TOPOLOGY_TITAN` 時は大盾を装備可能）。 |
| `playerEquippedArmor` | `ArmorItem` | 主人公の現在装備中の体防具・装飾品。 |
| `playerWeaponArsenal` | `WeaponItem[]` | 主人公の所持武器コレクション配列。 |
| `playerSoulInventory` | `SoulItem[]` | 主人公の所持ソウル結晶リスト（`COMMON_SOUL` / `ELITE_SOUL` / `BOSS_UNIQUE_SOUL`、ランク `1〜5`）。 |
| `allies` | `AllyState[3]` | 仲間CPU 3名（`[0]: DPS`, `[1]: TANK`, `[2]: HEAL`）の独立ステート（`equippedWeapon`, `wallet`, `potionPouch`, `pendingLoot`, `actionDigestLog`）。 |

### 3.3 `FloorProgressStore`（全100層開拓・スポット踏破率・マイルストーン・ボス状態領域）

| フィールド名 | データ型 | 初期値 | 説明・関連仕様 |
| :--- | :--- | :---: | :--- |
| `floorNumber` | `int` | `1〜100` | 対象階層番号 $F$。 |
| `spotExplorePct` | `uint8[6]` | `[100,0,0,0,0,0]`| 6大スポット（主街/フィールド/前線野営地/サブダンジョン/古祠/迷宮区）の個別踏破率（`0〜100%`）。 |
| `exploreProgressPct` | `int` | `0` | 階層全体の重み付きマッピング踏破率（$\lfloor 0.20 P_{\text{field}} + 0.10 P_{\text{out}} + 0.25 P_{\text{sub}} + 0.10 P_{\text{shr}} + 0.35 P_{\text{laby}} \rfloor$）。 |
| `soldMapMilestonePct` | `int` | `0` | 情報屋へ売却済みのマッピング進捗閾値（`25% / 50% / 80% / 100%` 二重売却防止用）。 |
| `milestoneFlags` | `uint16` | `0x0000` | 標準10大マイルストーン（`M01`〜`M10`）の達成ビットマスク（Gap 1 & Gap 2 共通原簿）。 |
| `cachedBaseUniqueRate`| `uint32` | `0` | 1億分率（PPHM）でキャッシュされたユニーク基礎閾値（`0` または `1,000〜10,000`）。 |
| `isPityActive` | `boolean` | `false` | 全10マイルストーン達成時（`milestoneFlags == 0x03FF`）に `true` となる天井解放フラグ。 |
| `uniquePityPoints` | `int32` | `0` | 主人公専用の累積討伐天井ポイント（上限 `20,000 pt`）。 |
| `bossRoomState` | `enum` | `0` | `0: UNOPENED`（未発見） `1: CHALLENGING`（挑戦中・全滅時再戦可） `2: CONQUERED`（完全制覇・再戦不可）。 |
| `purchasedIntelFlags` | `uint8` | `0x00` | 情報屋購入フラグ（Bit 0: 予兆手記, Bit 1: 弱点解析書, Bit 2: 索敵・隠し祠手記, Bit 3: 秘匿ユニーク紋章）。 |

### 3.4 `EphemeralRunState`（ダンジョン探索・戦闘中一時領域 / 端末IndexedDBのみ0ms保存）

| フィールド名 | データ型 | 説明・関連仕様 |
| :--- | :--- | :--- |
| `activeSpotId` / `currentDepth`| `SpotType` / `int`| 現在探索中のスポットIDとノード深度 $d \in [1, D_{\max}]$。 |
| `formationSlots` | `ActorId[4]` | 現在の前衛2枠（`[0]: FRONT_01`, `[1]: FRONT_02`）・後衛2枠（`[2]: BACK_01`, `[3]: BACK_02`）の配置配列。 |
| `isAntiCrystalLocked` | `boolean` | `NODE_04_ANTI_CRYSTAL`（結晶無効化トラップ部屋）突入中の帰還ロックフラグ。 |
| `activeCampMealBuff` | `MealBuffDef?` | `NODE_05_SAFE_CAMP`（野営料理）または酒場で付与された探索中持続バフ。 |
| `unappraisedLoot` | `WeaponItem[]` | ダンジョン内で主人公が拾った未鑑定武具ストック（街帰還時に正式鑑定）。 |
| `collectedOres` / `collectedCol`| `OreBundle` / `int64`| 今回の探索中に獲得した鉱石・Col（緊急送還時も100%街へ持ち帰り保証）。 |

## 4. システムイベントバス一覧（Global Event Bus Specification：全15イベント）

モジュール間の疎結合を保つため、ゲーム内のすべての状態変化は以下の15個の標準イベントとして発火・購読される。

| イベント識別子 | 発火トリガー（Source） | ペイロード（引数データ） | 購読・実行されるハンドラ（Subscribers & Hooks） |
| :--- | :--- | :--- | :--- |
通知のpayload・同期配送・終了順序と復元規約は [VAL-04追補](val04_event_contract_spec.md) を正本とする。下表のシステム処理はドメイン側が実行し、報酬をUIの購読へ委譲しない。

| **`ON_GAME_INITIALIZED`** | 新規ゲーム開始・登録確定時 | `(accountId, inputName?)` | 1. `SyllableNameGenerator` が主人公初期名とマスターシードを生成<br>2. 全100層の `FloorProgressStore` と戦績テレメトリを初期化 |
| **`ON_TAVERN_SCOUT_INIT`** | 第1層酒場での仲間編成時 | `(masterSeed, floor: 1)` | 1. `SyllableNameGenerator` がロール別音素バイアス（DPS/TANK/HEAL）＋ゲーマータグ（25%）で仲間3名を命名・初期装備生成 |
| **`ON_MILESTONE_UPDATED`**| クエスト達成 / マッピング閾値到達時 | `(floor, milestoneIdx: 0..9)`| 1. **[Gap 1]** `DropRateManager` が `milestoneFlags` を更新し、`cachedBaseUniqueRate`（0.001%〜0.010%）と `isPityActive` を再計算<br>2. `M01/M08` 達成時は街ショップに大器晩成掘り出し物を追加、`M09` 達成時はボス部屋を `STATE 1` へ遷移 |
| **`ON_NODE_RESOLVED`** | ダンジョン探索カード選択・通過時 | `(floor, spotId, nodeType)` | 1. `DungeonNodeResolver` が8大ギミック（罠解除判定、結晶無効化ロック、野営料理、救援、石碑解読）を処理<br>2. **[Gap 5]** 鉱石テーブルに基づきパーティ4名へ鉱石・Colを分配<br>3. スポット踏破率と階層全体踏破率を加算し、閾値到達時は `ON_MILESTONE_UPDATED` を連鎖発火 |
| **`ON_BOSS_BATTLE_INIT`** | 階層主（フロアボス）部屋突入時 | `(floor, bossId)` | 1. **[Gap 2]** `BossBattleCompiler` が `milestoneFlags` の Bit 1（`M02_SUB_BOSS`）を照会<br>2. 達成済みなら `environmentalAura` を破棄し、行動木からギミック連動技をパージして残りの行動ウェイトを100%へ再正規化<br>3. ナラティブアンカー `ANC_04_BOSS_ENCOUNTER` の開幕演出を表示 |
| **`ON_COMBAT_START`** | 通常戦・エリート戦・特殊戦・ボス戦開始時 | `(floor, enemyGroup, ruleType)`| 1. 戦闘ルール（通常戦 / Rule A〜E）と状態異常累積耐性カウンタを初期化<br>2. **[Gap 4]** 装備武器の `signaturePassive`、剣技変異（`CardinalSkillMutationEngine`）、合成済みユニーク権能をバインド |
| **`ON_TACTICS_CHANGED`** | プレイヤーが作戦スタンスをタップ切替時 | `(newStance: TacticsStance)`| 1. カウント消費 `0c` で `PartyFormationManager` が Bucket B 補正（与ダメ/被ダメ/ヘイト倍率）を即時更新<br>2. 仲間3名の `ReserveSP`（絶対温存SP）とポーション使用HP閾値をリアルタイム変更 |
| **`ON_ACTOR_TURN_START`** | CTBでアクターの `waitCount == 0` 到達時 | `(actor)` | 1. 後衛待機ボーナス（SP `+5/+8` 自然回復）と `OP_TURN_HEAL`（《オートヒーリング》毎ターン1%回復）を処理<br>2. 蝕毒・火傷スリップ処理、仲間ターンなら `AllyCombatAIEngine`（Phase A投薬Phase B使命Phase Cスキル抽選）、敵ターンなら `CardinalEnemyAIEngine` を実行 |
| **`ON_SKILL_CAST`** | ソードスキルまたはソウル解放技発動時 | `(actor, skill, prevSkillTier)`| 1. 同一武器種で `Tier 12` または `Tier 23` 接続時はコンボルートボーナス（`BaseDelay -20%`, `PostDelay -15%`, `Break +15%`）を適用<br>2. `WeaponProficiencyManager` が行動別熟練度 $\Delta \text{Prof}$ を加算し、閾値到達時は `ON_SKILL_UNLOCKED` を発火 |
| **`ON_SKILL_UNLOCKED`** | 武器熟練度がマイルストーン閾値到達時 | `(weaponType, milestoneId)` | 1. 新規ソードスキル（Tier 1-B 〜 Tier 3-B）またはマスタリー特典（I〜III）、熟練度350/600での剣技派生変異（剛閃/迅閃/穿閃/剛毅×属性）を解禁 |
| **`ON_DAMAGE_CALC`** | 攻撃・ソードスキル命中判定時 | `(attacker, defender, skill)`| 1. `BuffStackingResolver` が4バケット乗算（装備×バフ相殺×ユニーク×属性/熟練度/スイッチ/BREAK/氷砕き）で最終ダメージと体幹削りを算出<br>2. `StatusAilmentManager` が6大状態異常の付与判定、5スタック『大出血』バースト、および凍結への『氷砕き』追撃を処理 |
| **`ON_PARRY_SUCCESS`** | 敵の予兆攻撃に対するパリィ成立時 | `(actor, enemy)` | 1. 被ダメージを `0` に無効化し、`SP +25` 純増回復 ＆ 敵の体幹削り `+45` 蓄積<br>2. **[Gap 4]** 系統Aパッシブ（迎撃崩壊：体幹`+35`＆SP`+25`追加）を発火<br>3. `parrySuccessCount` を `+1` 加算し、パリィ系合成ユニークの非重複バフを付与 |
| **`ON_SWITCH_ENTRY`** | 技後硬直中のスイッチ連携発動時 | `(frontActor, responderAlly, chainStep)`| 1. 麻痺のスイッチ阻害判定（30%不発）通過後、前衛と後衛のスロット位置を入れ替え、前衛退避者の `activePostDelay` を `0` にリセットしてヘイトを50%肩代わり<br>2. チェイン段階（1段目`1.35x` / 2段目`1.65x`＋遅延`+4c` / 3段目主人公フィニッシュ`2.20x`＋敵大技粉砕＆強制100% BREAK）を適用 |
| **`ON_ENEMY_DEFEATED`** | モンスター討伐完了時 | `(floor, enemyTier, enemyId)`| 1. **[Gap 1 & 4]** 1億分率閾値と `ThreatMult` でパーティ4名の独立ユニーク抽選ロール ＆ 天井ポイント加算<br>2. **[Gap 5]** 通常武具・鉱石・料理食材・ソウル結晶・Colの4名独立抽選<br>3. `CardinalUniqueSkillSynthesizer` が戦績カウンタを更新し、Tier 1 / Tier 2 ユニークスキルを自動合成 |
| **`ON_FLOOR_BOSS_VICTORY`**| 階層主のHPを0にして撃破完了時 | `(floor, lastAttackerId)` | 1. **[Gap 2]** `bossRoomState` を `STATE 2: CONQUERED` へ不可逆遷移し、第 $F+1$ 層を解放<br>2. 初回確定報酬（《特級ボスソウル結晶》・鉱石・Col）付与、新Tier進出時は **[Gap 5]** 余剰鉱石の `2:1` 換算を実行<br>3. **[Gap 6]** ナラティブアンカー `ANC_05` と黒鉄新聞の撃破号外を生成し、クラウドへ即時差分同期 |
| **`ON_TOWN_ENTER`** | ダンジョンから主街への生還時 | `(floor, returnReason)` | 1. 戦闘不能だった仲間の `isDownedInRun` を無条件解除（案A復帰）<br>2. 主人公の未鑑定戦利品・獲得鉱石を `InventoryStore` へ正式移管<br>3. **[Gap 3]** `AllyTownBatchProcessor` が5フェーズ自律バッチ（相互譲渡換装売却ポーション最優先補充予算管理型鍛冶強化ソウル憑依）を実行<br>4. **[Gap 6]** 街のダイジェストトーストと仲間セリフを更新し、クラウドへ非同期差分同期 |

## 5. 全コア数理モデル・定数クイックリファレンス（実装定数一覧 v2.0）

| カテゴリ | 項目名 | 確定数式・定数定義 |
| :--- | :--- | :--- |
| **乱数・命名** | 決定論的シード式 | $\text{Seed} = (\text{accountId} \times 10007) + (F \times 997) + (\text{slotIdx} \times 31)$ |
| | 名前生成ブレンド比率 | 3層音節文法モデル（2,688通り）：`75%` ／ MMOゲーマータグ辞書：`25%`（アニメ固有名詞・絵文字は完全除外） |
| **階層スケール** | フロアボスHP | $\text{BossHP}(F) = \lfloor 2400 \times 1.085^{F-1} + 350F \rfloor$（中ボスHPは $\times 0.45$） |
| | 一般エネミー基礎HP / ATK | $\text{EnemyHP}(F) = \lfloor 420 \times 1.082^{F-1} + 65F \rfloor$ ／ $\text{EnemyATK}(F) = \lfloor 120 \times 1.072^{F-1} + 15F \rfloor$ |
| | 武器コモン基準ATK | $W_{\text{base}}(F) = \lfloor 80 \times 1.075^{F-1} + 10F \rfloor$（階層成長率 $g = 1.075$） |
| | 武器熟練度キャップ＆補正 | $\text{ProfCap}(F) = \min(1000.0, \ \text{round}(200.0 + 8.08(F - 1), 1))$ ／ ダメージ乗数 $M_{\text{prof}} = 1.00 + (\text{Prof}/1000)\times 0.25$ |
| | 階層基準Col | $\text{BaseCol}(F) = \lfloor 120 \times 1.095^{F-1} + 20F \rfloor$ |
| **探索・索敵** | 階層全体踏破率式 | $\text{FloorExplorePct} = \lfloor 0.20 P_{\text{field}} + 0.10 P_{\text{outpost}} + 0.25 P_{\text{sub}} + 0.10 P_{\text{shrine}} + 0.35 P_{\text{laby}} \rfloor$ |
| | 3択カード索敵看破率 | $P_{\text{scout}} = \min(100\%, 45\% + (\text{DEX} - \text{ExpectedDEX}(F)) \times 1.2\% + \text{IntelBonus}(35\%))$ |
| | 宝箱の罠解除成功率 | $P_{\text{disarm}} = \max(5\%,\min(95\%, 55\% + (\text{DEX} + 0.5\text{AGI} - \text{TrapDC}(F)) \times 1.0\%))$ |
| **状態異常・バフ**| 状態異常付与率＆耐性累積 | $P_{\text{inflict}} = \text{clamp}(5\%, 95\%, \text{Base} \times (1 + 0.002\text{DEX}) - \text{Resist})$（ボスは付与ごとに耐性 `+25%` 累積） |
| | 4バケット乗算＆キャップ | $\text{Stat} = (\text{Base} + \text{Flat}) \times M_{\text{Gear}} \times \text{clamp}(0.50, 1.80, M_{\text{Active}}) \times M_{\text{Unique}} \times M_{\text{Situational}}$ |
| **武器論理寿命** | 即戦力 / 大器晩成 / ユニーク | 基礎ATKを切り捨て後、COMMON +5: $\lfloor B_c\times1.30\rfloor$ ／ RARE +15: $\lfloor B_r\times1.75\rfloor$ ／ UNIQUE +10: $\lfloor B_u\times1.60\rfloor$。3層/5層後の境界はSPEC-01追補に従う |
| **ユニーク抽選** | マイルストーン確率＆天井 | `M01`達成：`0.001%`  全10達成：`0.010%`（エリート$\times 2.5$ / 中ボス$\times 5.0$、天井 **`20,000pt`** で中ボス確定排出） |
| **戦闘・連携** | SP回復リソース循環 | 通常連斬：`+15 SP`（熟練100で`+16`、双兵装時`+22`、呪詛時`+7`） ／ パリィ成功：`+25 SP`（迎撃崩壊時は計`+50 SP`） |
| | コンボルート硬直軽減 | 同一武器で `Tier 12` または `Tier 23` 連続発動時：次スキルの `BaseDelay -20%`, `PostDelay -15%`, `Break +15%` |
| | 剣技派生変異（840通り） | 熟練度350で4優位Stat変異（剛閃STR/迅閃AGI/穿閃DEX/剛毅VIT）、熟練度600でSlot 1ソウル属性（焔/零/雷/冥）が融合 |
| **権能自律合成** | Tier 1 戦績ユニーク合成 | `10戦績トリガー × 達成時最優位Stat(4種) × 3段階 = 120通り`（瀕死500回×VIT＝《オートヒーリング》、パリィ500回×STR＝《パリィテンション》） |
| | Tier 2 秘匿権能＆秘奥義創発 | 第75層・Lv.750・熟練度800・Tier1習得6個・極限勝利30回・古祠ソロ突破で、`主武器(7)×副装備(8)×Stat(4) = 224通り` の権能と専用秘奥義（$\text{Hits} = \text{Base} + \lfloor \text{AGI}/120 \rfloor + \lfloor \text{DEX}/250 \rfloor$）を自動合成 |
| **鍛冶・経済** | 強化成功率＆鉱石変換 | $+1 \sim +5$：`100%` ／ $+6 \sim +10$：`90%  50%` ／ $+11 \sim +15$：`40%  20%`（上位精錬 `5:1` / Tier跨ぎ `2:1`） |
| **巨塔伏線ロア** | 天空の巨塔ロア出現率 | 第1〜49層：`3.0%` ／ 第50〜89層：`15.0%` ／ 第90〜99層：`40.0%` ／ 第100層制覇時：`100.0%` |

## 6. 仕様書群・JSONマスタ全20成果物インデックス（Complete Document Map）

本プロジェクトで策定・確定した全仕様書および構造化JSONマスタの一覧と対応領域：

1. **`procedural_name_generation_spec.md`** (v1.1): 3層音節文法（2,688通り）＋MMOゲーマータグ辞書、ロール別音素バイアス、アニメ固有名ブラックリスト仕様。
2. **`cardinal_runtime_integration_and_ui_spec.md`** (v1.1): 冒険者登録UI・酒場3名スカウトUI、属性ブレイク倍率、IndexedDB差分同期、仲間活動ダイジェストUI仕様。
3. **`gap1_quest_drop_hook_spec.md`** (v1.0): 標準10大マイルストーン（`M01`〜`M10`）、1億分率整数ドロップ抽選、天井20,000pt、4名独立ロール仕様。
4. **`gap2_boss_gimmick_seal_and_state_spec.md`** (v1.0): 全100層（Tier 1〜10）ボス環境ギミック対照表、`M02_SUB_BOSS` 連動の行動木パージ、ボス部屋3段階ステート仕様。
5. **`gap3_ally_autonomous_town_batch_spec.md`** (v1.0): `PotentialATK`（`+5` 換算）評価関数、仲間内クロス譲渡、`ON_TOWN_ENTER` 5フェーズ自律バッチ仕様。
6. **`gap4_floor_unique_weapon_pipeline_spec.md`** (v1.0): 7大武器種ローテーション、$\gcd(10, 7)=1$ 非重複命名、3系統シグネチャーパッシブ、パラメトリック刀身合成仕様。
7. **`gap5_blacksmith_ore_drop_economy_spec.md`** (v1.0): $+1 \sim +15$ 期待消費リソース数理検証、供給源別鉱石ドロップ表、`5:1` 上位精錬とTier跨ぎ `2:1` 換算仕様。
8. **`gap6_dynamic_text_and_spire_lore_spec.md`** (v1.0): 16変数動的バインド、状態連動型情報屋・黒鉄新聞テンプレート、『天空の巨塔』4段階伏線注入仕様。
9. **`combat_ctb_switch_and_soul_lab_spec.md`** (v1.2): 4大基礎ステータス＆WT連動数式、CTB硬直・パリィ・3段チェインスイッチ、ソウル・ラボ4大機能仕様。
10. **`cardinal_procedural_unique_skill_spec.md`** (v1.0): カーディナル戦績監視による Tier 1 戦績ユニーク（120通り）＆ Tier 2 秘匿権能・専用秘奥義（224通り）の自律合成アルゴリズム仕様。
11. **`dungeon_exploration_and_gimmick_spec.md`** (v1.0): 階層ワールドマップ霧開拓、3択ルートカードDAG生成＆DEX索敵看破数理、8大探索ギミック＆5大特殊戦闘ルール仕様。
12. **`status_effects_buff_stacking_and_enemy_ai_spec.md`** (v1.0): 6大状態異常（蝕毒・火傷・出血・麻痺・凍結・呪詛）数理、4バケット分離バフ計算式、敵AIターゲット・行動木評価仕様。
13. **`party_formation_and_ally_autonomous_combat_ai_spec.md`** (v1.0): 前衛2・後衛2ローテーション、4大作戦スタンス補正、スイッチ応答＆自律レスキュー、個人財布連動のポーション自動補充・投薬AI仕様。
14. **`tier1_floor1_to_10_master_data_spec.md`** (v1.0) ＆ **`tier1_floor1_to_10_master_data.json`**: 第1層〜第10層の全スケーリング数値、6大スポット、中ボス、階層主10体、特級ソウル、階層ユニーク武具10振の確定マスタ定義。
15. **`weapon_sword_skill_tree_and_proficiency_spec.md`** (v1.0) ＆ **`weapon_sword_skills_master.json`**: 7大武器種×6技（全42ソードスキル）のパラメータ、コンボルート硬直軽減、および熟練度10段階マイルストーン定義。
16. **`cardinal_procedural_ecosystem_town_and_skill_mutation_spec.md`** (v1.0) ＆ **`cardinal_procedural_generators_config.json`**: 14種族骨格による生態系・ソウル結晶自動生成、クエスト自動構築、街ショップ＆ソウル共鳴クラフト生成、および基本42スキルの840通り派生変異仕様。
17. **`cardinal_mcp_server_and_agent_skills_spec.md`** (v1.0) ＆ **`cardinal_mcp_and_codex_skills_manifest.json`**: コーディングエージェント用 `@necromance/cardinal-mcp` サーバー仕様、5大ナラティブ・アンカーによる自然言語ストーリー変換機構、および `.agents/skills/` 3大スキル定義。
18. **`master_architecture_integration_spec.md`** (v2.0・本書): 全5層アーキテクチャ、モノレポ構成、全データストア、全15イベントバス、全数理定数、およびコーディングエージェント実装手順の総括ブループリント。

## 7. コーディングエージェント（Codex / Claude Code等）への実装指示プロトコル

本書および関連JSONマスタをコーディングエージェントに渡して実装を進める際は、一度に「ゲーム全部を作って」と投げるのではなく、以下の **5フェーズ（Phase 1 〜 Phase 5）の順序** でタスクを指示することで、型エラーや手戻りをゼロにして最短で完成させることができる。

### Phase 1: `@necromance/cardinal-engine` ＆ `@necromance/cardinal-mcp` の構築（所要目安：1セッション）
* **エージェントへの指示内容**:
  * 「`master_architecture_integration_spec.md` のセクション2・5および3つのマスタJSON（`tier1_floor1_to_10_master_data.json`, `weapon_sword_skills_master.json`, `cardinal_procedural_generators_config.json`）を読み込み、`packages/cardinal-engine` と `packages/cardinal-mcp`、および `.agents/skills/` の3つの `SKILL.md` を実装せよ。単体テストとして、第1層〜第100層の3層/5層武器クロスオーバー不等式検証と、2,688通りの名前生成にブラックリスト語が含まれないことを検証せよ。」
* **完了条件**: DOM非依存の数理ジェネレータ群とMCPサーバーが起動し、全数式テストがパスすること。

### Phase 2: `@necromance/core-runtime`（ヘッドレス戦闘CTB・自律仲間AI・街バッチ・データストア）の構築
* **エージェントへの指示内容**:
  * 「`combat_ctb_switch_and_soul_lab_spec.md`, `status_effects_buff_stacking_and_enemy_ai_spec.md`, `party_formation_and_ally_autonomous_combat_ai_spec.md`, および `gap1`〜`gap5` の仕様書に基づき、`packages/core-runtime` を実装せよ。UIなしで1,000回の模擬戦（`cardinal_audit_combat_simulation`）と街帰還5フェーズバッチ（`ON_TOWN_ENTER`）がエラーなく高速完走することをテストで証明せよ。」
* **完了条件**: CTBカウント進行、パリィ、1〜3段チェインスイッチ、4バケットバフ、6大状態異常（大出血・氷砕き）、仲間投薬AI、および街帰還バッチがヘッドレスで完全動作すること。

### Phase 3: 第1層〜第10層（Tier 1）のストーリーパック生成 ＆ バランス監査
* **エージェントへの指示内容**:
  * 「`.agents/skills/cardinal-story-weaver` と `cardinal-mcp` のツール群を使い、第1層〜第10層の5大ナラティブ・アンカー（`ANC_01`〜`ANC_05`）、情報屋の噂、黒鉄新聞記事を生成・検閲（絵文字ゼロ・アニメ固有名ゼロ・16変数整合）し、`dist/floors/floor_001_manifest.json` 〜 `floor_010_manifest.json` としてベイクせよ。」
* **完了条件**: `cardinal_validate_narrative_and_script` のエラー数が `0` であり、第1層〜第10層のボス模擬戦勝率が未封印時 `15〜30%`・封印時 `75〜90%` に収まること。

### Phase 4: `@necromance/ui-client`（9:16 モバイル縦画面UI ＆ プロシージャル刀身SVG・Paper Doll描画）の構築
* **エージェントへの指示内容**:
  * 「9:16 縦画面3ゾーン固定レイアウト（Header 6% / Stage 80% / Thumb Console 14%）に従い、①冒険者登録＆酒場3名スカウト画面、②Fog of War 対応ワールドマップ画面、③3択ルートカード＆索敵看破ダンジョン探索画面、④CTBタイムライン＆パリィ/スイッチ発光バトル画面、⑤主街（鍛冶・情報屋・ソウルラボ・上部3秒ダイジェストトースト）を実装し、`core-runtime` のイベントバスと接続せよ。」
* **完了条件**: ブラウザ上で画面はみ出しゼロ（`100dvh` 固定）で第1層から第10層までの全ゲームループがオフライン0msでプレイ可能であること。

端末保存の検証・移行・復旧・同時起動は [VAL-03追補](val03_local_save_recovery_spec.md) を正本とする。ゲームversion 2を保持し、管理情報とバックアップを同一IndexedDBトランザクションで更新する。

階層パッケージ2.16.0と作者定義1.0.0の共通入力、個人seed、受入検証、旧保存と差し替え規約は [INT-02追補](int02_authored_floor_package_spec.md) を正本とする。作者定義なしの旧保存は既定生成を維持する。

## INT-03 物語配信・保存追補（2026-10-28）

物語の発火時点、対象アイテムの変数置換、新聞の獲得確定、一度限りの記録、旧保存・独立乱数・表示エラー隔離は [INT-03追補](int03_narrative_delivery_spec.md) を正本とする。MCP検閲は `narrativeBundle` と同等の入口として `textPayload` にも対応する。
