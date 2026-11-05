# NB1-01 旧契約の適用範囲と改修先

記録日: 2026-11-05。対象文書契約版: `NB-RULES-DESIGN-1.0.0`。[新正本](necromance_rules_authority_spec.md)に従う。棚卸し対象は基準HEAD `0f97fc7`の`docs/specs/`全ファイルと専門スキル全ファイル。[機械可読一覧](../design/necromance-reframe/evidence/nb1-01-2026-11-05/legacy-inventory.json)に全パス・基準ハッシュ・旧語彙の出現行を残す。語彙の不在は新方式対応の証明ではない。

## 1. 競合する契約と処置

| 旧契約・所在 | 新方式の規則/処置 | 実装・監査の受渡し先 |
| --- | --- | --- |
| AGENTSの旧4フェーズ、統合仕様§3/4/7、生者三人・酒場スカウト・旧四ロール | HERO-01/02、UNDEAD-01、COMBAT-01。AGENTSを改訂し、旧手順に適用区分を明記。旧仕様本文/保存は保持 | NB1-02/04/05、NB2、NB4 |
| floor-architectとbiome_tiers、旧6スポット/M01〜M10/固定Tier | WORLD-01〜04。新旧生成の入口を分ける。旧参照表は旧方式専用 | NB1-02/06/07、NB3、NB6 |
| combat-balancerとctb_and_opcodes、必須三段/予兆6〜8c/旧未封印15〜30%・封印75〜90% | COMBAT-01〜05。合法な応答機会と目的を新Runtimeで監査。旧数値を新基準にしない | NB1-05/08、NB2-02/04 |
| story-weaver、spire_lore_guide、Gap6、旧五アンカーと巨塔開門 | WORLD-02、EVENT-02/03、GOV-03。新章と知識/因果へ接続、旧ロアは互換用途だけ | NB1-05/06、NB3-03、NB6-02 |
| 旧武器/技熟練・84技・権能・鏡像 | GROWTH/SKILL規則。使用回数ゲージを持ち込まず、IDごとの再利用/再構築/旧版限定は全件台帳へ | NB1-02/03、NB2、NB4/6 |
| 競争世界の前景1,000ms、旧行動tick、全員四人、世界共通ボス | TIME/EVENT規則。新時計・剰余・事件所有と非殺傷資格へ分離。旧version 3の契約は保持 | NB1-02/04/05、NB5 |
| 旧武器/ソウル/経済/能力/CTBの係数 | GOV-02。Scaler/Rulesの正本・丸めを継承、係数の新方式での採否は未監査 | NB1-02/07、NB2-04 |
| 旧マスタ4件、公開マニフェスト、generated、出所digest | AUTH/GOV規則。今回JSONマスタ/公開APIを変更しない。許可リスト・入力検証・CLI/MCP/生成/ベイクを揃えてから対応を宣言 | NB1-02/05/06/07/08 |
| 旧個人保存version 2/旧競争世界version 3、イベントバス | GOV-04。推測変換/削除をしない。新領域・版・移行/非移行・復旧は次工程 | NB1-04、NB2、NB6-04、NB7-03 |
| 16変数と名前/検閲 | GOV-01/03。語彙規約を維持、現行検閲器の旧仲間必須/巨塔条件は互換用。新束縛の実装前に旧条件へ合わせない | NB1-05/06、NB3-03 |

旧MCP公開マニフェストの技能説明は旧リソース/実装の契約として保持する。今回の技能改訂だけで公開リソースの内容や対応版が更新されたとは扱わない。命名・検閲の禁止レジストリは変更しない。

## 2. 全ファイルの区分

区分は以下の意味を持つ。旧契約の設計・追補・品質目標も含み、各文書の全内容が実装済みという意味ではない。新方式に再利用する箇所は新正本と担当タスクで選び、仕様の総置換やマスタの直接書換えはしない。

- `GOVERNANCE_CONTINUES_NUMERIC_ADOPTION_SEPARATE`: 正本/命名規約は継承、旧数値/ロール/習熟の新適用は別監査。
- `LEGACY_CONTRACT_OR_DESIGN_REFERENCE`: 旧契約/追補/比較設計/検証条件。新方式の必須条件にはしない。
- `LEGACY_INPUT_UNMODIFIED`: マスタ/公開契約/旧設計入力を保持。新方式へ自動変換しない。
- `SKILL_ROUTING_REVISED`: 新旧の条件分岐と未対応時の出力境界を改訂。
- `LEGACY_REFERENCE_NOTICE`: 本文を保持し、旧方式専用の適用注記を追加。
- `COMMON_GOVERNANCE`: 新旧共通の禁止語規約を無改変で継承。

| ファイル | 区分 |
| --- | --- |
| [.agents/skills/cardinal-combat-balancer/SKILL.md](../../.agents/skills/cardinal-combat-balancer/SKILL.md) | `SKILL_ROUTING_REVISED` |
| [.agents/skills/cardinal-combat-balancer/references/ctb_and_opcodes.md](../../.agents/skills/cardinal-combat-balancer/references/ctb_and_opcodes.md) | `LEGACY_REFERENCE_NOTICE` |
| [.agents/skills/cardinal-floor-architect/SKILL.md](../../.agents/skills/cardinal-floor-architect/SKILL.md) | `SKILL_ROUTING_REVISED` |
| [.agents/skills/cardinal-floor-architect/references/biome_tiers.md](../../.agents/skills/cardinal-floor-architect/references/biome_tiers.md) | `LEGACY_REFERENCE_NOTICE` |
| [.agents/skills/cardinal-floor-architect/references/crossover_math.md](../../.agents/skills/cardinal-floor-architect/references/crossover_math.md) | `LEGACY_REFERENCE_NOTICE` |
| [.agents/skills/cardinal-story-weaver/SKILL.md](../../.agents/skills/cardinal-story-weaver/SKILL.md) | `SKILL_ROUTING_REVISED` |
| [.agents/skills/cardinal-story-weaver/references/forbidden_terms.md](../../.agents/skills/cardinal-story-weaver/references/forbidden_terms.md) | `COMMON_GOVERNANCE` |
| [.agents/skills/cardinal-story-weaver/references/spire_lore_guide.md](../../.agents/skills/cardinal-story-weaver/references/spire_lore_guide.md) | `LEGACY_REFERENCE_NOTICE` |
| [autonomous_adventurer_world_spec.md](autonomous_adventurer_world_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [break_recovery_balance_addendum.md](break_recovery_balance_addendum.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [cardinal_mcp_and_codex_skills_manifest.json](cardinal_mcp_and_codex_skills_manifest.json) | `LEGACY_INPUT_UNMODIFIED` |
| [cardinal_mcp_server_and_agent_skills_spec.md](cardinal_mcp_server_and_agent_skills_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [cardinal_procedural_ecosystem_town_and_skill_mutation_spec.md](cardinal_procedural_ecosystem_town_and_skill_mutation_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [cardinal_procedural_generators_config.json](cardinal_procedural_generators_config.json) | `LEGACY_INPUT_UNMODIFIED` |
| [cardinal_procedural_unique_skill_spec.md](cardinal_procedural_unique_skill_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [cardinal_runtime_integration_and_ui_spec.md](cardinal_runtime_integration_and_ui_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [combat_ctb_switch_and_soul_lab_spec.md](combat_ctb_switch_and_soul_lab_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [dungeon_exploration_and_gimmick_spec.md](dungeon_exploration_and_gimmick_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [gap1_quest_drop_hook_spec.md](gap1_quest_drop_hook_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [gap2_boss_gimmick_seal_and_state_spec.md](gap2_boss_gimmick_seal_and_state_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [gap3_ally_autonomous_town_batch_spec.md](gap3_ally_autonomous_town_batch_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [gap4_floor_unique_weapon_pipeline_spec.md](gap4_floor_unique_weapon_pipeline_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [gap5_blacksmith_ore_drop_economy_spec.md](gap5_blacksmith_ore_drop_economy_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [gap6_dynamic_text_and_spire_lore_spec.md](gap6_dynamic_text_and_spire_lore_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl01_equipment_effects_spec.md](impl01_equipment_effects_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl02_sword_skill_execution_spec.md](impl02_sword_skill_execution_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl03_tier1_effect_execution_spec.md](impl03_tier1_effect_execution_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl04_authority_trial_and_equipment_spec.md](impl04_authority_trial_and_equipment_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl05_milestone_conditions_and_rewards_spec.md](impl05_milestone_conditions_and_rewards_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl06_special_encounters_spec.md](impl06_special_encounters_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl07_paper_doll_rasterization_spec.md](impl07_paper_doll_rasterization_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [impl08_authenticated_http_sync_spec.md](impl08_authenticated_http_sync_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [int01_formation_state_compatibility_spec.md](int01_formation_state_compatibility_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [int02_authored_floor_package_spec.md](int02_authored_floor_package_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [int03_narrative_delivery_spec.md](int03_narrative_delivery_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [long_campaign_quest_and_boss_spec.md](long_campaign_quest_and_boss_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [master_architecture_integration_spec.md](master_architecture_integration_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [party_formation_and_ally_autonomous_combat_ai_spec.md](party_formation_and_ally_autonomous_combat_ai_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [procedural_name_generation_spec.md](procedural_name_generation_spec.md) | `GOVERNANCE_CONTINUES_NUMERIC_ADOPTION_SEPARATE` |
| [quest_experience_evaluation_spec.md](quest_experience_evaluation_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [reachable_combat_balance_spec.md](reachable_combat_balance_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [reachable_growth_baseline_spec.md](reachable_growth_baseline_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [skill_expansion_and_mastery_spec.md](skill_expansion_and_mastery_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [spec01_master_data_authority_spec.md](spec01_master_data_authority_spec.md) | `GOVERNANCE_CONTINUES_NUMERIC_ADOPTION_SEPARATE` |
| [spec02_soul_effects_spec.md](spec02_soul_effects_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [spec03_progression_and_enemy_stats_spec.md](spec03_progression_and_enemy_stats_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [spec04_traps_and_chests_spec.md](spec04_traps_and_chests_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [spec05_facilities_and_growth_economy_spec.md](spec05_facilities_and_growth_economy_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [spec06_boss_effects_and_resolution_spec.md](spec06_boss_effects_and_resolution_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [spec07_authority_coefficients_spec.md](spec07_authority_coefficients_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [spec08_telemetry_and_trial_boundaries_spec.md](spec08_telemetry_and_trial_boundaries_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [status_effects_buff_stacking_and_enemy_ai_spec.md](status_effects_buff_stacking_and_enemy_ai_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [tier1_floor1_to_10_master_data.json](tier1_floor1_to_10_master_data.json) | `LEGACY_INPUT_UNMODIFIED` |
| [tier1_floor1_to_10_master_data_spec.md](tier1_floor1_to_10_master_data_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [val01_current_build_audit_spec.md](val01_current_build_audit_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [val01_expanded_growth_matrix_spec.md](val01_expanded_growth_matrix_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [val02_natural_authority_reachability_spec.md](val02_natural_authority_reachability_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [val03_local_save_recovery_spec.md](val03_local_save_recovery_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [val04_event_contract_spec.md](val04_event_contract_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [vis01_black_iron_visual_spec.md](vis01_black_iron_visual_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [weapon_sword_skill_tree_and_proficiency_spec.md](weapon_sword_skill_tree_and_proficiency_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [weapon_sword_skills_master.json](weapon_sword_skills_master.json) | `LEGACY_INPUT_UNMODIFIED` |
| [world_runtime_implementation_spec.md](world_runtime_implementation_spec.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [world_simulation_detail/01_world_runtime.md](world_simulation_detail/01_world_runtime.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [world_simulation_detail/02_quests_and_cpu.md](world_simulation_detail/02_quests_and_cpu.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [world_simulation_detail/03_experience_and_delivery.md](world_simulation_detail/03_experience_and_delivery.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [world_simulation_detail/04_population_and_validation_plan.md](world_simulation_detail/04_population_and_validation_plan.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [world_simulation_detail/README.md](world_simulation_detail/README.md) | `LEGACY_CONTRACT_OR_DESIGN_REFERENCE` |
| [world_simulation_detail/contracts.ts](world_simulation_detail/contracts.ts) | `LEGACY_INPUT_UNMODIFIED` |
| [world_simulation_detail/design_review.json](world_simulation_detail/design_review.json) | `LEGACY_INPUT_UNMODIFIED` |
| [world_simulation_detail/initial_rules.json](world_simulation_detail/initial_rules.json) | `LEGACY_INPUT_UNMODIFIED` |

## 3. NB0資料と未実装の受渡し

引き継ぎに「3枠へ更新済み」とあった運用/指揮の実ファイルには2体記述が残る。3枠改訂と主人公像の後発方針を優先する関係を新正本へ固定し、NB0文書と当時の証跡は保持した。旧文末の未決定や比較例を現在の採用状態へ戻さない。

NB1-02ではアクター/資格、二重成長/個体育成と連結補正、深度とScaler、CTB/時間と技能を型・正規Rulesへ、NB1-03では旧84技の全参照台帳へ、NB1-04では個体/機会/結果/予定/剰余/形態/知識の保存・イベントへ落とす。数値曲線、費用、待ち、変換比率、所要時間、容量、具体的な技能/事件配置は担当工程で根拠と監査を付ける。NB0の決定を再OPENにする意味ではない。

新方式のビルド、MCP実行、保存移行、1,000試行、物語の検閲/ベイク、CPU遠征、自然進行、UI/実機は今回の文書点検では実証しない。
