import { undeadCapacity } from '@necromance/cardinal-engine';
import {
  executionTuning,
  getRegisteredDefinitionEncounter,
  hasNecromanceEquipmentSystem,
  isRegisteredDefinitionBossEncounterId,
  necromanceBellTowerMidbossRules,
  necromanceCollapsedBarracksAreaRules,
  necromanceExecutionHallAreaRules,
  necromanceInnerOssuaryAreaRules,
  necromanceOldSluiceAreaRules,
  necromanceOldTownGuardhouseAreaRules,
  NecromanceOpeningRules,
  NecromanceRules,
} from '@necromance/cardinal-engine';
import {
  actorStats,
  actorStats18,
  depthBossBindingChance,
  firstBindingGuaranteed,
  getNecromanceOpeningProgress,
  hasNecromanceOpeningFlow,
  necromanceDeploymentLimit,
  type NecromanceBattleResult,
  type NecromanceSave,
  type Opportunity,
} from '@necromance/core-runtime';
import { uiEscape as esc } from '../UIPrimitives.js';
import { undeadRoleLabel } from './PreparationViews.js';
import type { BattleFirstClearInfo } from './ResultsView.js';

/**
 * Discovery Priority Mode (PR C) — versioned local preference storage & fail-closed evaluator.
 *
 * Storage contract:
 * - Stored in `localStorage` under `DISCOVERY_PRIORITY_STORAGE_KEY` (`necromance-discovery-priority-v1`),
 *   keyed by `save.worldId` so each save/new game defaults safely to manual confirmation.
 * - Schema version: `DISCOVERY_PRIORITY_VERSION` (`NB-DISCOVERY-PRIORITY-1.0.0`).
 * - Does NOT alter `NecromanceSave` schema or replay ruleset; every auto-materialization dispatches
 *   the canonical `ACQUIRE(opportunityId, choice: 'MATERIAL')` command through `NecromanceSaveStore` CAS.
 * - Any missing, unreadable, malformed, or version-mismatched setting fails closed to manual default.
 */
export const DISCOVERY_PRIORITY_STORAGE_KEY = 'necromance-discovery-priority-v1' as const;
export const DISCOVERY_PRIORITY_VERSION = 'NB-DISCOVERY-PRIORITY-1.0.0' as const;

export type SpeciesHandlingPreference = 'manual' | 'wishlist' | 'auto';

export interface DiscoveryPrioritySettings {
  readonly version: typeof DISCOVERY_PRIORITY_VERSION;
  /** Default false = 毎回確認 (manual). Must be explicitly enabled (opt-in). */
  readonly enabled: boolean;
  /** Known non-boss species explicitly opted in by the player for auto-materialization. */
  readonly autoMaterialSpeciesIds: readonly string[];
  /** Species explicitly protected as wishlist (希望種). Always overrides autoMaterialSpeciesIds. */
  readonly wishlistSpeciesIds: readonly string[];
}

export interface DiscoveryPriorityReadResult {
  readonly settings: DiscoveryPrioritySettings;
  readonly status: 'DEFAULT' | 'OK' | 'UNAVAILABLE' | 'INVALID';
}

export type AutoMaterialBlockReason =
  | 'SETTINGS_UNAVAILABLE'
  | 'MODE_MANUAL'
  | 'NOT_SETTLED_VICTORY'
  | 'COMBAT_ACTIVE'
  | 'WORLD_PAUSED'
  | 'NO_PENDING_OPPORTUNITY'
  | 'MULTIPLE_PENDING_OPPORTUNITIES'
  | 'OPPORTUNITY_MISMATCH'
  | 'OPPORTUNITY_ALREADY_RESOLVED'
  | 'INVALID_OPPORTUNITY_METADATA'
  | 'UNKNOWN_SPECIES'
  | 'WISHLIST_SPECIES'
  | 'SPECIES_NOT_OPTED_IN'
  | 'FIRST_BINDING_GUARANTEED'
  | 'UNACQUIRED_SPECIES'
  | 'OWNED_SPECIES_DISPERSED'
  | 'ROSTER_FULL'
  | 'FORMATION_SLOTS_OPEN'
  | 'BOSS_OR_UNIQUE_ENCOUNTER'
  | 'RARE_OR_ELITE_INDIVIDUAL'
  | 'PROMISING_INDIVIDUAL'
  | 'UNVERIFIABLE_ABILITY_DELTA';

export type AutoMaterialReason = 'OPTED_IN_KNOWN_SPECIES' | AutoMaterialBlockReason;

export interface AutoMaterialDecision {
  readonly action: 'AUTO_MATERIAL' | 'MANUAL';
  readonly reason: AutoMaterialReason;
  readonly reasonLabel: string;
  readonly opportunityId: string | null;
  readonly speciesId: string | null;
  readonly bodyId: string | null;
  readonly revision: number;
  readonly checkedProtections: readonly string[];
}

export interface AutoMaterialEvalInput {
  readonly save: NecromanceSave;
  readonly settings: DiscoveryPrioritySettings | null | undefined;
  readonly settingsStatus?: DiscoveryPriorityReadResult['status'];
  readonly opportunityId?: string;
  readonly battle?: NecromanceBattleResult | null;
  readonly firstClear?: BattleFirstClearInfo;
}

export interface DiscoveryDecisionLogEntry {
  readonly seq: number;
  readonly worldId: string;
  readonly revision: number;
  readonly afterRevision?: number;
  readonly opportunityId: string | null;
  readonly speciesId: string | null;
  readonly speciesName: string | null;
  readonly action: 'AUTO_MATERIAL' | 'MANUAL';
  readonly outcome:
    | 'PROTECTED_MANUAL'
    | 'COMMITTED'
    | 'ABORTED_HIDDEN'
    | 'ABORTED_STALE'
    | 'ABORTED_BUSY_OR_MODAL'
    | 'ABORTED_DUPLICATE'
    | 'COMMIT_FAILED';
  readonly reason: string;
  readonly reasonLabel: string;
  readonly remnantsDelta: number;
  readonly errorCode?: string;
}

export interface KnownSpeciesEntry {
  readonly speciesId: string;
  readonly nameJa: string;
  readonly roleLabel: string;
  readonly ownedCount: number;
  readonly activeOwnedCount: number;
  readonly deployedCount: number;
  readonly preference: SpeciesHandlingPreference;
  readonly canOptInAuto: boolean;
}

interface StoredDiscoveryPriorityMap {
  readonly version: typeof DISCOVERY_PRIORITY_VERSION;
  readonly byWorldId: Record<string, DiscoveryPrioritySettings>;
}

const CANONICAL_BOSS_ENCOUNTER_IDS = new Set<string>([
  'NBO_ENCOUNTER_GUARDIAN',
  necromanceOldSluiceAreaRules.encounters.NBO_ENCOUNTER_SLUICE_BOSS.id,
  necromanceOldTownGuardhouseAreaRules.encounters.NBO_ENCOUNTER_GUARDHOUSE_BOSS.id,
  necromanceBellTowerMidbossRules.encounter.id,
  necromanceCollapsedBarracksAreaRules.encounters.ENC_BARRACKS_BOSS.id,
  necromanceInnerOssuaryAreaRules.encounters.ENC_OSSUARY_BOSS.id,
  necromanceExecutionHallAreaRules.encounters.ENC_EXECUTION_HALL_BOSS.id,
]);

const BASE_ECOLOGICAL_SPECIES_IDS = new Set<string>(
  NecromanceRules.snapshot().species.map(s => s.id),
);

const BOSS_SPECIES_IDS = new Set<string>([
  ...NecromanceRules.depthTwo().species.map(s => s.id),
  ...NecromanceRules.depthThree().species.map(s => s.id),
  ...NecromanceRules.depthFour().species.map(s => s.id),
]);

const STANDARD_OPPORTUNITY_KEYS = new Set<string>([
  'opportunityId',
  'bodyId',
  'encounterId',
  'victoryResultId',
  'speciesId',
  'choice',
  'individualId',
  'bindingAttempt',
]);

const STAT_KEYS = ['maxHp', 'maxSp', 'atk', 'def', 'agi', 'dex'] as const;

const REASON_LABELS: Readonly<Record<AutoMaterialReason, string>> = {
  OPTED_IN_KNOWN_SPECIES: '指定済みの既知種を自動素材化',
  SETTINGS_UNAVAILABLE: '設定を読み取れないため手動確認',
  MODE_MANUAL: '毎回確認（手動設定）',
  NOT_SETTLED_VICTORY: '勝利確定状態を確認できないため手動確認',
  COMBAT_ACTIVE: '戦闘進行中のため保留',
  WORLD_PAUSED: '冒険中断中のため保留',
  NO_PENDING_OPPORTUNITY: '保留中の身体なし',
  MULTIPLE_PENDING_OPPORTUNITIES: '複数の身体候補があるため手動確認',
  OPPORTUNITY_MISMATCH: '対象IDが最新状態と一致しないため手動確認',
  OPPORTUNITY_ALREADY_RESOLVED: 'すでに選択確定済み',
  INVALID_OPPORTUNITY_METADATA: '身体情報が不完全なため手動確認',
  UNKNOWN_SPECIES: '未知・未登録種のため保護',
  WISHLIST_SPECIES: '希望種として保護',
  SPECIES_NOT_OPTED_IN: '自動素材化の未指定種',
  FIRST_BINDING_GUARANTEED: '初回確定化のため保護',
  UNACQUIRED_SPECIES: '未獲得種のため保護',
  OWNED_SPECIES_DISPERSED: '保有個体が離散中のため保護',
  ROSTER_FULL: '所持枠が満杯のため手動確認',
  FORMATION_SLOTS_OPEN: '現編成に空き枠があるため保護',
  BOSS_OR_UNIQUE_ENCOUNTER: '固有ボス・特別戦のため保護',
  RARE_OR_ELITE_INDIVIDUAL: 'レア・強敵個体のため保護',
  PROMISING_INDIVIDUAL: '有望な個体・高深度のため保護',
  UNVERIFIABLE_ABILITY_DELTA: '未獲得身体の能力差を確定できないため保護',
};

export function defaultDiscoveryPrioritySettings(): DiscoveryPrioritySettings {
  return {
    version: DISCOVERY_PRIORITY_VERSION,
    enabled: false,
    autoMaterialSpeciesIds: [],
    wishlistSpeciesIds: [],
  };
}

export function isBossSpeciesId(speciesId: string): boolean {
  return BOSS_SPECIES_IDS.has(speciesId) || !BASE_ECOLOGICAL_SPECIES_IDS.has(speciesId);
}

function isKnownSpeciesId(speciesId: string): boolean {
  try {
    NecromanceRules.species(speciesId);
    return true;
  } catch {
    return false;
  }
}

export function normalizeDiscoveryPrioritySettings(raw: unknown): DiscoveryPrioritySettings | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  if (candidate.version !== DISCOVERY_PRIORITY_VERSION) return null;
  if (typeof candidate.enabled !== 'boolean') return null;
  if (!Array.isArray(candidate.autoMaterialSpeciesIds) || !Array.isArray(candidate.wishlistSpeciesIds)) return null;
  if (!candidate.autoMaterialSpeciesIds.every((id): id is string => typeof id === 'string' && id.length > 0)) return null;
  if (!candidate.wishlistSpeciesIds.every((id): id is string => typeof id === 'string' && id.length > 0)) return null;
  const wishlist = [...new Set(candidate.wishlistSpeciesIds.filter(isKnownSpeciesId))];
  const wishlistSet = new Set(wishlist);
  const autoMaterial = [
    ...new Set(
      candidate.autoMaterialSpeciesIds.filter(
        id => isKnownSpeciesId(id) && !isBossSpeciesId(id) && !wishlistSet.has(id),
      ),
    ),
  ];
  return {
    version: DISCOVERY_PRIORITY_VERSION,
    enabled: candidate.enabled,
    autoMaterialSpeciesIds: autoMaterial,
    wishlistSpeciesIds: wishlist,
  };
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function readDiscoveryPrioritySettings(
  worldId: string | undefined,
  storage: Storage | null = defaultStorage(),
): DiscoveryPriorityReadResult {
  const fallback = defaultDiscoveryPrioritySettings();
  if (!worldId) return { settings: fallback, status: 'DEFAULT' };
  if (!storage) return { settings: fallback, status: 'UNAVAILABLE' };
  let raw: string | null;
  try {
    raw = storage.getItem(DISCOVERY_PRIORITY_STORAGE_KEY);
  } catch {
    return { settings: fallback, status: 'UNAVAILABLE' };
  }
  if (!raw) return { settings: fallback, status: 'DEFAULT' };
  try {
    const parsed = JSON.parse(raw) as Partial<StoredDiscoveryPriorityMap>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== DISCOVERY_PRIORITY_VERSION || !parsed.byWorldId || typeof parsed.byWorldId !== 'object' || Array.isArray(parsed.byWorldId)) {
      return { settings: fallback, status: 'INVALID' };
    }
    const worldEntry = parsed.byWorldId[worldId];
    if (worldEntry === undefined) return { settings: fallback, status: 'DEFAULT' };
    const normalized = normalizeDiscoveryPrioritySettings(worldEntry);
    if (!normalized) return { settings: fallback, status: 'INVALID' };
    return { settings: normalized, status: 'OK' };
  } catch {
    return { settings: fallback, status: 'INVALID' };
  }
}

export function writeDiscoveryPrioritySettings(
  worldId: string,
  settings: DiscoveryPrioritySettings,
  storage: Storage | null = defaultStorage(),
): boolean {
  const normalized = normalizeDiscoveryPrioritySettings(settings);
  if (!worldId || !normalized || !storage) return false;
  try {
    let byWorldId: Record<string, DiscoveryPrioritySettings> = {};
    const existingRaw = storage.getItem(DISCOVERY_PRIORITY_STORAGE_KEY);
    if (existingRaw) {
      const existing = JSON.parse(existingRaw) as Partial<StoredDiscoveryPriorityMap>;
      if (existing && existing.version === DISCOVERY_PRIORITY_VERSION && existing.byWorldId && typeof existing.byWorldId === 'object' && !Array.isArray(existing.byWorldId)) {
        byWorldId = { ...existing.byWorldId };
      }
    }
    byWorldId[worldId] = normalized;
    const payload: StoredDiscoveryPriorityMap = {
      version: DISCOVERY_PRIORITY_VERSION,
      byWorldId,
    };
    storage.setItem(DISCOVERY_PRIORITY_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearDiscoveryPrioritySettings(
  worldId: string | undefined,
  storage: Storage | null = defaultStorage(),
): void {
  if (!worldId || !storage) return;
  try {
    const existingRaw = storage.getItem(DISCOVERY_PRIORITY_STORAGE_KEY);
    if (!existingRaw) return;
    const existing = JSON.parse(existingRaw) as Partial<StoredDiscoveryPriorityMap>;
    if (!existing || existing.version !== DISCOVERY_PRIORITY_VERSION || !existing.byWorldId || typeof existing.byWorldId !== 'object') {
      return;
    }
    const next = { ...existing.byWorldId };
    delete next[worldId];
    storage.setItem(DISCOVERY_PRIORITY_STORAGE_KEY, JSON.stringify({
      version: DISCOVERY_PRIORITY_VERSION,
      byWorldId: next,
    }));
  } catch { /* Storage unavailability must not block save reset. */ }
}

export function updateSpeciesPreference(
  current: DiscoveryPrioritySettings,
  speciesId: string,
  mode: SpeciesHandlingPreference,
): DiscoveryPrioritySettings {
  const auto = new Set(current.autoMaterialSpeciesIds);
  const wishlist = new Set(current.wishlistSpeciesIds);
  auto.delete(speciesId);
  wishlist.delete(speciesId);
  if (mode === 'wishlist' && isKnownSpeciesId(speciesId)) {
    wishlist.add(speciesId);
  } else if (mode === 'auto' && isKnownSpeciesId(speciesId) && !isBossSpeciesId(speciesId)) {
    auto.add(speciesId);
  }
  return {
    version: DISCOVERY_PRIORITY_VERSION,
    enabled: current.enabled,
    autoMaterialSpeciesIds: [...auto],
    wishlistSpeciesIds: [...wishlist],
  };
}

export function listKnownSpeciesForSettings(
  save: NecromanceSave,
  settings: DiscoveryPrioritySettings,
): KnownSpeciesEntry[] {
  const ownedCounts = new Map<string, number>();
  const activeOwnedCounts = new Map<string, number>();
  const deployedCounts = new Map<string, number>();
  const knownOrder: string[] = [];
  const seen = new Set<string>();
  const register = (speciesId: string) => {
    if (!isKnownSpeciesId(speciesId) || isBossSpeciesId(speciesId) || seen.has(speciesId)) return;
    seen.add(speciesId);
    knownOrder.push(speciesId);
  };

  for (const id of save.ownership.ownedIds) {
    const unit = save.actors.undeadById[id];
    if (!unit) continue;
    const sp = unit.origin.speciesId;
    register(sp);
    ownedCounts.set(sp, (ownedCounts.get(sp) ?? 0) + 1);
    if (unit.dispersedExpeditionId === null) {
      activeOwnedCounts.set(sp, (activeOwnedCounts.get(sp) ?? 0) + 1);
    }
    if (save.ownership.deployedIds.includes(id)) {
      deployedCounts.set(sp, (deployedCounts.get(sp) ?? 0) + 1);
    }
  }
  for (const opp of save.ownership.opportunities) {
    if (opp.choice === 'ACQUIRE' && opp.individualId !== null) {
      register(opp.speciesId);
    }
  }
  for (const sp of settings.wishlistSpeciesIds) register(sp);
  for (const sp of settings.autoMaterialSpeciesIds) register(sp);

  const wishlistSet = new Set(settings.wishlistSpeciesIds);
  const autoSet = new Set(settings.autoMaterialSpeciesIds);

  return knownOrder.map(speciesId => {
    const ownedCount = ownedCounts.get(speciesId) ?? 0;
    const activeOwnedCount = activeOwnedCounts.get(speciesId) ?? 0;
    const deployedCount = deployedCounts.get(speciesId) ?? 0;
    const preference: SpeciesHandlingPreference = wishlistSet.has(speciesId)
      ? 'wishlist'
      : autoSet.has(speciesId)
        ? 'auto'
        : 'manual';
    return {
      speciesId,
      nameJa: NecromanceRules.species(speciesId).skeletonDefinition.nameJa,
      roleLabel: undeadRoleLabel(speciesId),
      ownedCount,
      activeOwnedCount,
      deployedCount,
      preference,
      canOptInAuto: activeOwnedCount > 0 && !isBossSpeciesId(speciesId),
    };
  });
}

function decision(
  action: 'AUTO_MATERIAL' | 'MANUAL',
  reason: AutoMaterialReason,
  save: NecromanceSave,
  opp: Opportunity | null,
  checkedProtections: string[],
): AutoMaterialDecision {
  return {
    action,
    reason,
    reasonLabel: REASON_LABELS[reason],
    opportunityId: opp?.opportunityId ?? null,
    speciesId: opp?.speciesId ?? null,
    bodyId: opp?.bodyId ?? null,
    revision: save.revision,
    checkedProtections,
  };
}

function isPositiveFiniteStatBlock(stats: Record<string, unknown> | null | undefined): boolean {
  if (!stats || typeof stats !== 'object') return false;
  return STAT_KEYS.every(key => {
    const val = stats[key];
    return typeof val === 'number' && Number.isFinite(val) && val > 0;
  });
}

/**
 * Pure, deterministic, fail-closed evaluator for PR C Discovery Priority Mode.
 *
 * Protection guarantees (any failure or ambiguity returns `MANUAL`):
 * 1. Manual default & explicit opt-in per known species.
 * 2. Wishlist species (`wishlistSpeciesIds`) unconditionally protected.
 * 3. Multiple pending candidates (`pending.length > 1`) protected.
 * 4. First binding guaranteed (`firstBindingGuaranteed` / 100% / `firstOpportunityId` / 0 owned) protected.
 * 5. Unacquired species & dispersed-only owned species protected.
 * 6. Ownership capacity (`ownedIds.length >= capacity`) & open formation slots (`deployedIds.length < deploymentLimit` or `ownedIds.length < deploymentLimit`) protected.
 * 7. Boss / unique / story / once encounters & depth boss species protected.
 * 8. Rare / elite individuals (`combat.definition.rank !== 'NORMAL'`) & deeper-than-safe encounters protected.
 * 9. Fail-closed metadata & stat-delta verification: inspects `opportunity` keys (`speciesId`, `bodyId`, `choice`, `individualId`, etc.)
 *    and compares deterministic Lv.1 candidate stats against active owned same-species stats. If ability delta cannot be positively verified
 *    (missing/mismatched combat, unknown extra opportunity properties, invalid stats), returns `MANUAL`.
 */
export function evaluateAutoMaterialization(input: AutoMaterialEvalInput): AutoMaterialDecision {
  const { save, settings, settingsStatus, opportunityId: expectedOpportunityId, battle, firstClear } = input;
  const checked: string[] = [];

  // 0. Pending opportunities snapshot from canonical save
  const pending = save.ownership.opportunities.filter(o => o.choice === null);
  const primaryOpp = expectedOpportunityId
    ? save.ownership.opportunities.find(o => o.opportunityId === expectedOpportunityId) ?? pending[0] ?? null
    : pending[0] ?? null;

  checked.push('settings');
  if (settingsStatus === 'UNAVAILABLE' || settingsStatus === 'INVALID' || !settings) {
    return decision('MANUAL', 'SETTINGS_UNAVAILABLE', save, primaryOpp, checked);
  }
  const normalized = normalizeDiscoveryPrioritySettings(settings);
  if (!normalized) {
    return decision('MANUAL', 'SETTINGS_UNAVAILABLE', save, primaryOpp, checked);
  }
  if (!normalized.enabled) {
    return decision('MANUAL', 'MODE_MANUAL', save, primaryOpp, checked);
  }

  checked.push('runtime-state');
  if (save.world?.manualPause) {
    return decision('MANUAL', 'WORLD_PAUSED', save, primaryOpp, checked);
  }
  if (save.combat && save.combat.phase !== 'SETTLED') {
    return decision('MANUAL', 'COMBAT_ACTIVE', save, primaryOpp, checked);
  }
  if (pending.length === 0) {
    if (primaryOpp && primaryOpp.choice !== null) {
      return decision('MANUAL', 'OPPORTUNITY_ALREADY_RESOLVED', save, primaryOpp, checked);
    }
    return decision('MANUAL', 'NO_PENDING_OPPORTUNITY', save, null, checked);
  }

  checked.push('single-candidate');
  if (pending.length > 1) {
    return decision('MANUAL', 'MULTIPLE_PENDING_OPPORTUNITIES', save, primaryOpp, checked);
  }

  const opp = pending[0];
  if (expectedOpportunityId && opp.opportunityId !== expectedOpportunityId) {
    return decision('MANUAL', 'OPPORTUNITY_MISMATCH', save, opp, checked);
  }
  if (battle?.body && battle.body.opportunityId !== opp.opportunityId) {
    return decision('MANUAL', 'OPPORTUNITY_MISMATCH', save, opp, checked);
  }

  // Verify Opportunity fields strictly (speciesId/bodyId/choice/individualId/encounterId/victoryResultId + no unmodeled keys)
  checked.push('opportunity-metadata');
  if (opp.choice !== null || opp.individualId !== null) {
    return decision('MANUAL', 'OPPORTUNITY_ALREADY_RESOLVED', save, opp, checked);
  }
  if (
    typeof opp.opportunityId !== 'string' || opp.opportunityId.length === 0 ||
    typeof opp.bodyId !== 'string' || opp.bodyId.length === 0 ||
    typeof opp.encounterId !== 'string' || opp.encounterId.length === 0 ||
    typeof opp.victoryResultId !== 'string' || opp.victoryResultId.length === 0 ||
    typeof opp.speciesId !== 'string' || opp.speciesId.length === 0
  ) {
    return decision('MANUAL', 'INVALID_OPPORTUNITY_METADATA', save, opp, checked);
  }

  const rawOpp = opp as unknown as Record<string, unknown>;
  const unknownKeys = Object.keys(rawOpp).filter(key => !STANDARD_OPPORTUNITY_KEYS.has(key));
  if (unknownKeys.length > 0) {
    if (unknownKeys.some(k => /boss|unique/i.test(k) && Boolean(rawOpp[k]))) {
      return decision('MANUAL', 'BOSS_OR_UNIQUE_ENCOUNTER', save, opp, checked);
    }
    if (unknownKeys.some(k => /rare|elite|shiny|variant/i.test(k) && Boolean(rawOpp[k]))) {
      return decision('MANUAL', 'RARE_OR_ELITE_INDIVIDUAL', save, opp, checked);
    }
    if (unknownKeys.some(k => /stat|bonus|potential|grade|trait|level|power|iv/i.test(k))) {
      return decision('MANUAL', 'PROMISING_INDIVIDUAL', save, opp, checked);
    }
    return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
  }

  checked.push('known-catalog-species');
  if (!isKnownSpeciesId(opp.speciesId)) {
    return decision('MANUAL', 'UNKNOWN_SPECIES', save, opp, checked);
  }

  // Wishlist protection always takes priority over opt-in
  checked.push('wishlist');
  if (normalized.wishlistSpeciesIds.includes(opp.speciesId)) {
    return decision('MANUAL', 'WISHLIST_SPECIES', save, opp, checked);
  }

  // Explicit opt-in required
  checked.push('opt-in');
  if (!normalized.autoMaterialSpeciesIds.includes(opp.speciesId)) {
    return decision('MANUAL', 'SPECIES_NOT_OPTED_IN', save, opp, checked);
  }

  // First-binding guaranteed protection
  checked.push('first-binding');
  const openingProgress = hasNecromanceOpeningFlow(save) || Boolean(save.story)
    ? (() => { try { return getNecromanceOpeningProgress(save); } catch { return null; } })()
    : null;
  const pendingView = openingProgress?.pendingAcquisitions.find(p => p.opportunityId === opp.opportunityId);
  if (
    firstBindingGuaranteed(save) ||
    save.story?.firstOpportunityId === opp.opportunityId ||
    pendingView?.bindingChanceBps === 10000 ||
    save.ownership.ownedIds.length === 0
  ) {
    return decision('MANUAL', 'FIRST_BINDING_GUARANTEED', save, opp, checked);
  }

  // Ownership capacity & formation protection (保有枠・現編成)
  checked.push('ownership-capacity');
  if (save.ownership.ownedIds.length >= undeadCapacity(save.rules.rulesetVersion)) {
    return decision('MANUAL', 'ROSTER_FULL', save, opp, checked);
  }

  checked.push('formation-slots');
  const deployLimit = necromanceDeploymentLimit(save);
  if (
    save.ownership.ownedIds.length < deployLimit ||
    save.ownership.deployedIds.length < deployLimit ||
    save.ownership.deployedIds.some(id => !save.actors.undeadById[id])
  ) {
    return decision('MANUAL', 'FORMATION_SLOTS_OPEN', save, opp, checked);
  }

  // Unacquired species & dispersed-only protection
  checked.push('owned-species');
  const ownedSameSpecies = save.ownership.ownedIds
    .map(id => save.actors.undeadById[id])
    .filter((u): u is NonNullable<typeof u> => Boolean(u && u.origin.speciesId === opp.speciesId));
  if (ownedSameSpecies.length === 0) {
    return decision('MANUAL', 'UNACQUIRED_SPECIES', save, opp, checked);
  }
  const activeOwnedSameSpecies = ownedSameSpecies.filter(u => u.dispersedExpeditionId === null);
  if (activeOwnedSameSpecies.length === 0) {
    return decision('MANUAL', 'OWNED_SPECIES_DISPERSED', save, opp, checked);
  }

  // Boss / unique encounter & boss species protection
  checked.push('boss-unique');
  if (isBossSpeciesId(opp.speciesId) || Boolean(firstClear)) {
    return decision('MANUAL', 'BOSS_OR_UNIQUE_ENCOUNTER', save, opp, checked);
  }
  if (depthBossBindingChance(save, opp.encounterId) !== undefined) {
    return decision('MANUAL', 'BOSS_OR_UNIQUE_ENCOUNTER', save, opp, checked);
  }

  // Combat provenance check (fail-closed if settled victory cannot be matched to this opportunity)
  checked.push('combat-provenance');
  const combat = save.combat;
  if (!combat || combat.phase !== 'SETTLED' || combat.outcome !== 'VICTORY') {
    return decision('MANUAL', 'NOT_SETTLED_VICTORY', save, opp, checked);
  }
  if (combat.encounterId !== opp.encounterId || combat.definition.speciesId !== opp.speciesId) {
    return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
  }
  if (combat.storyActor || combat.definition.enemyTarget?.kind === 'ENEMY_ONLY') {
    return decision('MANUAL', 'BOSS_OR_UNIQUE_ENCOUNTER', save, opp, checked);
  }

  const storyEncounter = save.story?.encounters[opp.encounterId];
  const defId = storyEncounter?.definitionId;
  if (defId) {
    if (CANONICAL_BOSS_ENCOUNTER_IDS.has(defId) || isRegisteredDefinitionBossEncounterId(defId)) {
      return decision('MANUAL', 'BOSS_OR_UNIQUE_ENCOUNTER', save, opp, checked);
    }
    const openingEncDef = NecromanceOpeningRules.snapshot().encounters.find(e => e.id === defId);
    if (openingEncDef && (openingEncDef.once || openingEncDef.rank !== 'NORMAL')) {
      return decision('MANUAL', openingEncDef.once ? 'BOSS_OR_UNIQUE_ENCOUNTER' : 'RARE_OR_ELITE_INDIVIDUAL', save, opp, checked);
    }
    const registeredEnc = getRegisteredDefinitionEncounter(defId, save.rules.rulesetVersion);
    if (registeredEnc) {
      if (registeredEnc.area.boss.encounterId === defId || registeredEnc.area.depthBoss?.encounterId === defId) {
        return decision('MANUAL', 'BOSS_OR_UNIQUE_ENCOUNTER', save, opp, checked);
      }
      if (registeredEnc.encounter.rank !== 'NORMAL') {
        return decision('MANUAL', 'RARE_OR_ELITE_INDIVIDUAL', save, opp, checked);
      }
    }
  }

  // Rare / elite individual protection
  checked.push('rare-elite');
  if (combat.definition.rank !== 'NORMAL') {
    return decision('MANUAL', 'RARE_OR_ELITE_INDIVIDUAL', save, opp, checked);
  }

  // Uncharted deeper depth protection
  checked.push('depth-promising');
  if (combat.depth > Math.max(1, save.progression.highestSafeDepth)) {
    return decision('MANUAL', 'PROMISING_INDIVIDUAL', save, opp, checked);
  }

  // Confirm MATERIAL is genuinely permitted by runtime choices
  checked.push('canonical-material-choice');
  if (pendingView && !pendingView.choices.includes('MATERIAL')) {
    return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
  }

  // Fail-closed ability delta check: verify candidate Lv.1 stats do NOT exceed at least one active owned individual of the same species
  checked.push('ability-delta-fail-closed');
  try {
    const candidateStats = NecromanceRules.undeadStats(opp.speciesId, 1, save.progression.necromancy.level).effective;
    if (!isPositiveFiniteStatBlock(candidateStats)) {
      return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
    }
    const equipActive = hasNecromanceEquipmentSystem(save.rules.rulesetVersion) && Boolean(save.inventory.equipment);
    let verifiedNonSuperior = false;
    for (const unit of activeOwnedSameSpecies) {
      if (!Number.isSafeInteger(unit.growth.level) || unit.growth.level < 1) {
        return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
      }
      const ownedBase = NecromanceRules.undeadStats(unit.origin.speciesId, unit.growth.level, save.progression.necromancy.level).effective;
      const ownedLive = actorStats(save, unit.individualId);
      if (!isPositiveFiniteStatBlock(ownedBase) || !isPositiveFiniteStatBlock(ownedLive)) {
        return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
      }
      if (equipActive) {
        const s18 = actorStats18(save, unit.individualId);
        if (!Number.isFinite(s18.maxHp) || !Number.isFinite(s18.patk) || !Number.isFinite(s18.pdef)) {
          return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
        }
      }
      const candidateBeatsOwned = STAT_KEYS.some(key => candidateStats[key] > ownedBase[key]);
      if (!candidateBeatsOwned) {
        verifiedNonSuperior = true;
      }
    }
    if (!verifiedNonSuperior) {
      return decision('MANUAL', 'PROMISING_INDIVIDUAL', save, opp, checked);
    }
  } catch {
    return decision('MANUAL', 'UNVERIFIABLE_ABILITY_DELTA', save, opp, checked);
  }

  return decision('AUTO_MATERIAL', 'OPTED_IN_KNOWN_SPECIES', save, opp, checked);
}

export function renderDiscoveryPrioritySettingsSection(
  save: NecromanceSave,
  readResult: DiscoveryPriorityReadResult,
  recentLog: readonly DiscoveryDecisionLogEntry[],
): string {
  const settings = readResult.settings;
  const known = listKnownSpeciesForSettings(save, settings);
  const optedInCount = known.filter(item => item.preference === 'auto' && item.canOptInAuto).length;
  const statusBadge = readResult.status === 'UNAVAILABLE' || readResult.status === 'INVALID'
    ? '手動確認（保存読取不可）'
    : settings.enabled
      ? `ON · 自動指定 ${optedInCount}種`
      : 'OFF · 毎回確認';

  const speciesRowsHtml = known.length
    ? `<ul class="nc-discovery-species-list" data-discovery-species-list>${known.map(item => {
        const badges = [
          item.ownedCount > 0 ? `所持 ${item.ownedCount}体` : '未所持（保護中）',
          item.deployedCount > 0 ? '現編成' : '',
        ].filter(Boolean).join(' · ');
        return `<li class="nc-discovery-species-row" data-discovery-species="${esc(item.speciesId)}" data-species-pref="${item.preference}">
          <div class="nc-discovery-species-meta">
            <strong>${esc(item.nameJa)}</strong>
            <small>${esc(item.roleLabel)} / ${esc(badges)}</small>
          </div>
          <div class="nc-discovery-pref-group" role="group" aria-label="${esc(item.nameJa)}の扱い">
            <button type="button" class="nc-discovery-pref-btn${item.preference === 'manual' ? ' is-active' : ''}" data-discovery-species-id="${esc(item.speciesId)}" data-discovery-species-mode="manual" aria-pressed="${item.preference === 'manual'}">確認</button>
            <button type="button" class="nc-discovery-pref-btn is-wishlist${item.preference === 'wishlist' ? ' is-active' : ''}" data-discovery-species-id="${esc(item.speciesId)}" data-discovery-species-mode="wishlist" aria-pressed="${item.preference === 'wishlist'}">希望</button>
            <button type="button" class="nc-discovery-pref-btn is-auto${item.preference === 'auto' ? ' is-active' : ''}" data-discovery-species-id="${esc(item.speciesId)}" data-discovery-species-mode="auto" aria-pressed="${item.preference === 'auto'}"${item.canOptInAuto ? '' : ' disabled aria-description="現在所持していない種は保護されます"'}>自動素材</button>
          </div>
        </li>`;
      }).join('')}</ul>`
    : '<p class="nc-discovery-empty" data-discovery-no-species>獲得済みの既知種はまだありません。1体以上迎えた種から個別に指定できます。</p>';

  const logHtml = recentLog.length
    ? `<ul class="nc-discovery-log-list">${recentLog.slice(0, 8).map(entry =>
        `<li data-discovery-log-outcome="${esc(entry.outcome)}"><strong>${esc(entry.speciesName ?? entry.speciesId ?? '判定')}</strong><span>${esc(entry.reasonLabel)}${entry.remnantsDelta > 0 ? `（残滓 +${entry.remnantsDelta}）` : ''}</span><small>Rev.${entry.afterRevision ?? entry.revision}</small></li>`).join('')}</ul>`
    : '<p class="nc-discovery-empty">自動判断の履歴はまだありません。</p>';

  return `<section class="nc-s2-card nc-discovery-settings" data-discovery-settings data-discovery-version="${DISCOVERY_PRIORITY_VERSION}" aria-label="発見優先モード（自動素材化）">
    <div class="nc-discovery-head">
      <h3>発見優先モード</h3>
      <span class="nc-discovery-badge${settings.enabled ? ' is-on' : ''}" data-discovery-mode-badge>${esc(statusBadge)}</span>
    </div>
    <p class="nc-discovery-desc">初期値は毎回確認です。ONかつ個別に「自動素材」を指定した既知種のみ、通常の素材化（研究残滓 +${executionTuning.materialPerBody}）を1回だけ実行します。</p>
    <label class="nc-discovery-toggle">
      <input type="checkbox" data-discovery-enabled${settings.enabled ? ' checked' : ''}>
      <span>指定した既知種を自動素材化する</span>
    </label>
    <p class="nc-discovery-protection-note" data-discovery-protection-note>常時保護：未獲得種・希望種・所持満杯・現編成の空き枠・初回確定化・固有ボス・レア／強敵・能力差不明・複数候補</p>
    ${speciesRowsHtml}
    <details class="nc-discovery-log" data-discovery-log>
      <summary>自動判断ログ（${recentLog.length}件）</summary>
      ${logHtml}
    </details>
  </section>`;
}
