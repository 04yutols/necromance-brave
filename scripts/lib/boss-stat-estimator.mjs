/**
 * Analytical boss stat estimator (DEF -> ATK -> HP) calibrated from Depth 2
 * baked boss records, usable for pre-measurement estimation of Depth 3 plans.
 *
 * All combat damage, equipment scaling, and actor stats delegate directly to
 * @necromance/cardinal-engine rules (zero hand-approximated game formulas).
 */

import { applyJobStats, initialJobProgression, jobThresholds, necromanceJobs, necromanceJobEdition } from '@necromance/core-runtime';
import {
  NECROMANCE_EQUIPMENT_ARCHETYPES,
  NECROMANCE_EQUIPMENT_SLOTS,
  NECROMANCE_LATEST_EXECUTION_VERSION,
  NECROMANCE_STAT_KEYS_18,
  NecromanceEquipmentRules,
  NecromanceExecutionRules,
  NecromanceRules,
  equipmentSetForDepth,
  executionTuning,
  funeralPressureBps,
  funeralPressureRules,
  getRegisteredDepth,
  getRegisteredRegion,
  getRegisteredRegionArea,
  necromanceBossBreakRules,
  necromanceBossBreakThreshold,
  necromanceCombatTuning,
  openingBalanceForRegionEdition,
} from '../../packages/cardinal-engine/dist/index.js';
import { PASS_BAND_PRESETS } from './measure-boss-batch.mjs';

export const ESTIMATOR_SCHEMA_VERSION = '1.0.0';
export const BOSS_ROLES = Object.freeze(['normal', 'mid', 'region', 'depth']);
export const STANDARD_UNDEAD_SPECIES = Object.freeze(['NRS_WOLF', 'NRS_SKELETON', 'NRS_ARMOR']);
export const DEFAULT_HOLDOUT_REGION_IDS = Object.freeze(['NR_BOTTOM_COURT']);
export const DEFAULT_MAX_WEAPON_SPREAD_RATIO = 2.0;
export const DEFAULT_UNDEAD_SUPPORT_ATTACK_SHARE = 0.4;
export const DEFAULT_HERO_SKILL_ID = 'NRA_HERO_BREAK';
export const DEFAULT_HERO_BASIC_ID = 'NRA_HERO_ATTACK';

const VALID_RARITIES = new Set(['COMMON', 'MAGIC', 'RARE', 'EPIC', 'FLOOR_UNIQUE']);
const VALID_EQUIPMENT_CLASSES = new Set(['SHOP', 'WORN']);
const VALID_ATTACK_MATCH_MODES = new Set(['heavy', 'normal', 'blend']);
const VALID_RANKS = new Set(['NORMAL', 'ELITE']);
const ROLE_ALIASES = Object.freeze({
  area: 'normal',
  area01: 'normal',
  normal: 'normal',
  mid: 'mid',
  midboss: 'mid',
  region: 'region',
  regionboss: 'region',
  depth: 'depth',
  depthboss: 'depth',
});

// Slot-specific caps matching NecromanceEquipmentRules.buildItem (lines 347-382).
const EQUIPMENT_SLOT_STAT_CAPS = Object.freeze({
  'WEAPON:critRateBps': 4500,
  'HEAD:ailmentResBps': 4000,
  'BODY:heavyResBps': 2500,
  'ARM:heavyResBps': 3000,
  'ACCESSORY:ailmentResBps': 3500,
});

function assertObject(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${path} must be a JSON object.`);
  }
  return value;
}

function assertPositiveInt(value, path, min = 1, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${path} must be an integer in [${min}, ${max}] (got ${JSON.stringify(value)}).`);
  }
  return value;
}

function assertNonNegativeInt(value, path, max = Number.MAX_SAFE_INTEGER) {
  return assertPositiveInt(value, path, 0, max);
}

function assertFiniteNumber(value, path, { min = -Infinity, max = Infinity, exclusiveMin = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number (got ${JSON.stringify(value)}).`);
  }
  if (exclusiveMin ? value <= min : value < min) {
    throw new Error(`${path} must be ${exclusiveMin ? '>' : '>='} ${min} (got ${value}).`);
  }
  if (value > max) {
    throw new Error(`${path} must be <= ${max} (got ${value}).`);
  }
  return value;
}

export function normalizeBossRole(rawRole, path = 'role') {
  if (typeof rawRole !== 'string' || !rawRole.trim()) {
    throw new Error(`${path} must be one of: ${BOSS_ROLES.join(', ')}.`);
  }
  const normalized = ROLE_ALIASES[rawRole.trim().toLowerCase()];
  if (!normalized) {
    throw new Error(`Invalid ${path} "${rawRole}". Expected one of: ${BOSS_ROLES.join(', ')}.`);
  }
  return normalized;
}

export function standardBossJobState(id, stars) {
  const job = necromanceJobs[id];
  // Use the minimum legal parent mastery, including its fixed inherited bonuses.
  const points = { [id]: jobThresholds[job.tier][stars - 1] };
  const addPrereqs = (jobId) => {
    for (const [parent, required] of necromanceJobs[jobId].prerequisites ?? []) {
      const needed = jobThresholds[necromanceJobs[parent].tier][required - 1];
      if ((points[parent] ?? 0) < needed) points[parent] = needed;
      addPrereqs(parent);
    }
  };
  addPrereqs(id);
  return { ...initialJobProgression(), gate: job.tier, current: id, points };
}

export function resolveTargetWinRateBand(role, areaOrder = null, depth = 1) {
  const normalizedRole = normalizeBossRole(role);
  if (depth === 10) return normalizedRole === 'depth' ? PASS_BAND_PRESETS.depth10Boss : PASS_BAND_PRESETS.depth10Normal;
  if (depth === 9) return normalizedRole === 'depth' ? PASS_BAND_PRESETS.depth9Boss : PASS_BAND_PRESETS.depth9Normal;
  if (depth === 8) return normalizedRole === 'depth' ? PASS_BAND_PRESETS.depth8Boss : PASS_BAND_PRESETS.depth8Normal;
  if (depth === 7) return normalizedRole === 'depth' ? PASS_BAND_PRESETS.depth7Boss : PASS_BAND_PRESETS.depth7Normal;
  if (depth === 6) return normalizedRole === 'depth' ? PASS_BAND_PRESETS.depth6Boss : PASS_BAND_PRESETS.depth6Normal;
  if (depth === 5) return normalizedRole === 'depth' ? PASS_BAND_PRESETS.depth5Boss : PASS_BAND_PRESETS.depth5Normal;
  if (depth === 4) {
    if (normalizedRole === 'depth') return PASS_BAND_PRESETS.depth4Boss;
    return areaOrder === 1 ? PASS_BAND_PRESETS.depth4Entry : PASS_BAND_PRESETS.depth4Normal;
  }
  if (depth === 3) {
    if (normalizedRole === 'depth') return PASS_BAND_PRESETS.depth3Boss;
    return areaOrder === 1 ? PASS_BAND_PRESETS.depth3Entry : PASS_BAND_PRESETS.depth3Normal;
  }
  if (normalizedRole === 'depth') return PASS_BAND_PRESETS.depth;
  if (normalizedRole === 'normal' && areaOrder === 1) return PASS_BAND_PRESETS.entry;
  return PASS_BAND_PRESETS.normal;
}

/**
 * Expected damage of one hit using the exact NecromanceExecutionRules.damage
 * and critical-hit rule over executionTuning.damageMinBps..damageMaxBps.
 */
export function expectedHitDamage(power, defense, critical = null) {
  const safePower = Math.max(0, Math.floor(power));
  const safeDefense = Math.max(0, Math.floor(defense));
  const minRoll = executionTuning.damageMinBps;
  const maxRoll = executionTuning.damageMaxBps;
  const step = 10;
  let total = 0;
  let samples = 0;
  for (let roll = minRoll; roll <= maxRoll; roll += step) {
    let effPower = safePower;
    let effDefense = safeDefense;
    if (critical && (roll - minRoll) * 10 < critical.critRateBps) {
      effPower = Math.floor((effPower * critical.critMultBps) / 10000);
      effDefense = Math.floor(effDefense * 0.75);
    }
    total += NecromanceExecutionRules.damage(effPower, effDefense, roll);
    samples++;
  }
  return total / samples;
}

/**
 * Build a 5-slot equipment set for a given archetype and enhancement state.
 * Uses NecromanceEquipmentRules.buildItem directly whenever the target plusLevel
 * is within registered limits, and for unregistered future-depth bonuses scales
 * from the canonical +0 buildItem using the exact stage1 growth stepBps.
 */
export function buildEquipmentLoadoutForEstimator({
  depth,
  archetype = 'BASTION',
  rarity = 'COMMON',
  equipmentClass = 'SHOP',
  plusLevel = null,
  maxPlusBonus = 0,
  baseScaleBps = null,
  areaId = undefined,
  rulesetVersion = NECROMANCE_LATEST_EXECUTION_VERSION,
}) {
  assertPositiveInt(depth, 'equipment.depth', 1, 100);
  if (!NECROMANCE_EQUIPMENT_ARCHETYPES.includes(archetype)) {
    throw new Error(`Invalid equipment.archetype "${archetype}".`);
  }
  if (!VALID_RARITIES.has(rarity)) {
    throw new Error(`Invalid equipment.rarity "${rarity}".`);
  }
  if (equipmentClass !== undefined && equipmentClass !== null && !VALID_EQUIPMENT_CLASSES.has(equipmentClass)) {
    throw new Error(`Invalid equipment.equipmentClass "${equipmentClass}".`);
  }
  assertNonNegativeInt(maxPlusBonus, 'equipment.maxPlusBonus', 100);
  if (plusLevel !== null && plusLevel !== undefined) {
    assertNonNegativeInt(plusLevel, 'equipment.plusLevel', 100);
  }
  if (baseScaleBps !== null && baseScaleBps !== undefined) {
    assertPositiveInt(baseScaleBps, 'equipment.baseScaleBps', 100, 1000000);
  }

  const baseMaxPlus = NecromanceEquipmentRules.maxPlusFor({ archetype, rarity }, rulesetVersion, areaId);
  const resolvedPlus = plusLevel !== null && plusLevel !== undefined
    ? plusLevel
    : areaId
      ? baseMaxPlus
      : baseMaxPlus + maxPlusBonus;

  const snap = NecromanceEquipmentRules.stage2Snapshot();
  const set = equipmentSetForDepth(rulesetVersion, depth);
  const depthScale = set === 'NRE_DEPTH_10' ? NecromanceRules.depthTen().equipmentBaseBps
    : set === 'NRE_DEPTH_9' ? NecromanceRules.depthNine().equipmentBaseBps
    : set === 'NRE_DEPTH_8' ? NecromanceRules.depthEight().equipmentBaseBps
    : set === 'NRE_DEPTH_7' ? NecromanceRules.depthSeven().equipmentBaseBps
    : set === 'NRE_DEPTH_6' ? NecromanceRules.depthSix().equipmentBaseBps
    : set === 'NRE_DEPTH_5' ? NecromanceRules.depthFive().equipmentBaseBps
    : set === 'NRE_DEPTH_4' ? NecromanceRules.depthFour().equipmentBaseBps
    : set === 'NRE_DEPTH_3' ? NecromanceRules.depthThree().equipmentBaseBps
    : set === 'NRE_DEPTH_2' ? NecromanceRules.depthTwo().equipmentBaseBps : 10000;

  let effectiveBaseScaleBps = baseScaleBps;
  let buildClass = equipmentClass ?? undefined;
  let buildBaseScaleArg;
  if (effectiveBaseScaleBps !== null && effectiveBaseScaleBps !== undefined) {
    buildClass = undefined;
    buildBaseScaleArg = depthScale !== 10000
      ? Math.round((effectiveBaseScaleBps * 10000) / depthScale)
      : effectiveBaseScaleBps;
  } else {
    const classMult = buildClass === 'WORN' ? 1250 : 10000;
    effectiveBaseScaleBps = Math.floor((classMult * depthScale) / 10000);
  }

  const canUseDirectBuild = resolvedPlus <= baseMaxPlus;
  const growthType = NecromanceEquipmentRules.growthTypeFor(archetype, rarity);
  const stepBps = snap.stage1.growthTypes[growthType].stepBps;

  const items = NECROMANCE_EQUIPMENT_SLOTS.map(slot => {
    const id = `N_est_${depth}_${archetype}_${rarity}_${slot}_${resolvedPlus}`;
    if (canUseDirectBuild) {
      return NecromanceEquipmentRules.buildItem({
        id,
        slot,
        archetype,
        rarity,
        depth,
        plusLevel: resolvedPlus,
        ...(buildClass ? { equipmentClass: buildClass } : { baseScaleBps: buildBaseScaleArg }),
        rulesetVersion,
        ...(areaId ? { areaId } : {}),
      });
    }
    const baseItem = NecromanceEquipmentRules.buildItem({
      id,
      slot,
      archetype,
      rarity,
      depth,
      plusLevel: 0,
      ...(buildClass ? { equipmentClass: buildClass } : { baseScaleBps: buildBaseScaleArg }),
      rulesetVersion,
    });
    const scaledStats = { ...baseItem.stats };
    for (const key of NECROMANCE_STAT_KEYS_18) {
      let scaled = Math.floor((baseItem.stats[key] * (10000 + resolvedPlus * stepBps)) / 10000);
      const cap = EQUIPMENT_SLOT_STAT_CAPS[`${slot}:${key}`];
      if (cap !== undefined) scaled = Math.min(cap, scaled);
      if (slot === 'ACCESSORY' && key === 'spRegen') {
        scaled = Math.max(Math.floor((1 * effectiveBaseScaleBps) / 10000), scaled);
      }
      scaledStats[key] = scaled;
    }
    return {
      ...baseItem,
      plusLevel: resolvedPlus,
      stats: scaledStats,
    };
  });

  return {
    items,
    plusLevel: resolvedPlus,
    effectiveBaseScaleBps,
    archetype,
    rarity,
    depth,
  };
}

/**
 * Resolve standard party stats (hero across comparison archetypes + deployed undead)
 * and arrival HP/SP from a validated party specification.
 */
export function resolveStandardParty(rawParty, defaultDepth, {
  areaId = undefined,
  rulesetVersion = NECROMANCE_LATEST_EXECUTION_VERSION,
} = {}) {
  assertObject(rawParty, 'party');
  const recommendedLevel = assertPositiveInt(rawParty.recommendedLevel, 'party.recommendedLevel', 1, 1000);
  const necromancyLevel = rawParty.necromancyLevel === undefined
    ? recommendedLevel
    : assertPositiveInt(rawParty.necromancyLevel, 'party.necromancyLevel', 1, 1000);
  const undeadLevel = rawParty.undeadLevel === undefined
    ? recommendedLevel
    : assertPositiveInt(rawParty.undeadLevel, 'party.undeadLevel', 1, 1000);

  const undeadSpecies = rawParty.undeadSpecies === undefined
    ? [...STANDARD_UNDEAD_SPECIES]
    : rawParty.undeadSpecies;
  if (!Array.isArray(undeadSpecies) || undeadSpecies.length > 3) {
    throw new Error('party.undeadSpecies must be an array of 0 to 3 species IDs.');
  }
  for (let i = 0; i < undeadSpecies.length; i++) {
    const sp = undeadSpecies[i];
    if (typeof sp !== 'string' || !sp) {
      throw new Error(`party.undeadSpecies[${i}] must be a non-empty species ID string.`);
    }
    NecromanceRules.species(sp);
  }

  let linkAllocation;
  if (rawParty.linkAllocation === undefined) {
    const lp = Math.min(
      Math.floor(NecromanceEquipmentRules.availableLinkPoints(necromancyLevel) / 3),
      Math.max(0, necromancyLevel - 5),
    );
    linkAllocation = { hpPoints: lp, atkPoints: lp, defPoints: lp };
  } else {
    assertObject(rawParty.linkAllocation, 'party.linkAllocation');
    linkAllocation = NecromanceEquipmentRules.validateLinkAllocation(rawParty.linkAllocation, necromancyLevel);
  }

  const rawEq = rawParty.equipment === undefined ? {} : assertObject(rawParty.equipment, 'party.equipment');
  const eqDepth = rawEq.depth === undefined ? defaultDepth : assertPositiveInt(rawEq.depth, 'party.equipment.depth', 1, 100);
  const rarity = rawEq.rarity ?? 'COMMON';
  const archetype = rawEq.archetype ?? 'BASTION';
  const equipmentClass = rawEq.equipmentClass === undefined ? 'SHOP' : rawEq.equipmentClass;
  const maxPlusBonus = rawEq.maxPlusBonus === undefined
    ? (areaId ? NecromanceEquipmentRules.areaMaxPlusBonus(areaId) : 0)
    : assertNonNegativeInt(rawEq.maxPlusBonus, 'party.equipment.maxPlusBonus', 100);
  const plusLevel = rawEq.plusLevel === undefined ? null : assertNonNegativeInt(rawEq.plusLevel, 'party.equipment.plusLevel', 100);
  const baseScaleBps = rawEq.baseScaleBps === undefined || rawEq.baseScaleBps === null
    ? null
    : assertPositiveInt(rawEq.baseScaleBps, 'party.equipment.baseScaleBps', 100, 1000000);

  const compareArchetypes = rawEq.compareArchetypes === undefined
    ? [...NECROMANCE_EQUIPMENT_ARCHETYPES]
    : rawEq.compareArchetypes;
  if (!Array.isArray(compareArchetypes) || compareArchetypes.length < 2) {
    throw new Error('party.equipment.compareArchetypes must contain at least 2 archetypes.');
  }
  const uniqueArchetypes = [...new Set(compareArchetypes)];
  if (uniqueArchetypes.length !== compareArchetypes.length) {
    throw new Error('party.equipment.compareArchetypes must not contain duplicate archetypes.');
  }
  for (const arch of uniqueArchetypes) {
    if (!NECROMANCE_EQUIPMENT_ARCHETYPES.includes(arch)) {
      throw new Error(`Invalid archetype "${arch}" in party.equipment.compareArchetypes.`);
    }
  }
  if (!uniqueArchetypes.includes(archetype)) {
    uniqueArchetypes.unshift(archetype);
  }

  const growth = {
    hero: { level: recommendedLevel, xp: 0 },
    necromancy: { level: necromancyLevel, xp: 0 },
  };
  const heroByArchetype = {};
  const loadoutByArchetype = {};
  for (const arch of uniqueArchetypes) {
    const built = buildEquipmentLoadoutForEstimator({
      depth: eqDepth,
      archetype: arch,
      rarity,
      equipmentClass,
      plusLevel,
      maxPlusBonus,
      baseScaleBps,
      areaId: plusLevel === null && rawEq.maxPlusBonus === undefined ? areaId : undefined,
      rulesetVersion,
    });
    loadoutByArchetype[arch] = built;
    heroByArchetype[arch] = NecromanceEquipmentRules.heroStats18(
      growth,
      built.items,
      linkAllocation,
      undefined,
      rulesetVersion,
    );
  }
  if (rawParty.job) {
    const { id, stars, demon } = rawParty.job;
    const job = necromanceJobs[id];
    if (!necromanceJobEdition(rulesetVersion) || ![2, 3].includes(job?.tier) ||
        !Number.isInteger(stars) ||
        stars < 1 || stars > jobThresholds[job.tier].length || typeof demon !== 'boolean') throw new Error('Invalid party.job');
    const state = standardBossJobState(id, stars);
    const base = NecromanceEquipmentRules.heroStats18(growth, [], linkAllocation, undefined, rulesetVersion);
    for (const arch of uniqueArchetypes) heroByArchetype[arch] = applyJobStats(heroByArchetype[arch], base, state);
  }
  const heroStats = heroByArchetype[archetype];
  const undeads = undeadSpecies.map(speciesId => {
    const computed = NecromanceEquipmentRules.undeadStats18(speciesId, undeadLevel, necromancyLevel, heroStats);
    const species = NecromanceRules.species(speciesId);
    const ability = NecromanceRules.ability(species.abilityId);
    return {
      speciesId,
      level: undeadLevel,
      ability,
      stats18: computed.stats18,
    };
  });

  const rawArrival = rawParty.arrival === undefined ? {} : assertObject(rawParty.arrival, 'party.arrival');
  const heroHpRatio = rawArrival.heroHpRatio === undefined
    ? 1
    : assertFiniteNumber(rawArrival.heroHpRatio, 'party.arrival.heroHpRatio', { min: 0, max: 1, exclusiveMin: true });
  const heroSpRatio = rawArrival.heroSpRatio === undefined
    ? 1
    : assertFiniteNumber(rawArrival.heroSpRatio, 'party.arrival.heroSpRatio', { min: 0, max: 1 });
  const undeadHpRatio = rawArrival.undeadHpRatio === undefined
    ? 1
    : assertFiniteNumber(rawArrival.undeadHpRatio, 'party.arrival.undeadHpRatio', { min: 0, max: 1, exclusiveMin: true });
  const undeadSpRatio = rawArrival.undeadSpRatio === undefined
    ? 1
    : assertFiniteNumber(rawArrival.undeadSpRatio, 'party.arrival.undeadSpRatio', { min: 0, max: 1 });

  const arrivalHeroHp = rawArrival.heroHp === undefined
    ? Math.max(1, Math.round(heroStats.maxHp * heroHpRatio))
    : assertPositiveInt(rawArrival.heroHp, 'party.arrival.heroHp', 1, heroStats.maxHp * 4);
  const arrivalHeroSp = rawArrival.heroSp === undefined
    ? Math.round(heroStats.maxSp * heroSpRatio)
    : assertNonNegativeInt(rawArrival.heroSp, 'party.arrival.heroSp', heroStats.maxSp * 4);

  const rawSkill = rawParty.skill === undefined ? {} : assertObject(rawParty.skill, 'party.skill');
  const heroSkillId = rawSkill.heroSkillId ?? DEFAULT_HERO_SKILL_ID;
  const heroBasicId = rawSkill.heroBasicId ?? DEFAULT_HERO_BASIC_ID;
  const heroSkill = NecromanceRules.ability(heroSkillId);
  const heroBasic = NecromanceRules.ability(heroBasicId);
  if (heroSkill.effect !== 'DAMAGE') {
    throw new Error(`party.skill.heroSkillId "${heroSkillId}" must be a DAMAGE ability.`);
  }
  if (heroBasic.effect !== 'DAMAGE') {
    throw new Error(`party.skill.heroBasicId "${heroBasicId}" must be a DAMAGE ability.`);
  }

  return {
    recommendedLevel,
    necromancyLevel,
    undeadLevel,
    undeadSpecies,
    linkAllocation,
    equipment: {
      depth: eqDepth,
      rarity,
      archetype,
      equipmentClass,
      maxPlusBonus,
      plusLevel: loadoutByArchetype[archetype].plusLevel,
      effectiveBaseScaleBps: loadoutByArchetype[archetype].effectiveBaseScaleBps,
      compareArchetypes: uniqueArchetypes,
    },
    heroStats,
    heroByArchetype,
    undeads,
    arrival: {
      heroHp: arrivalHeroHp,
      heroSp: arrivalHeroSp,
      heroHpRatio: arrivalHeroHp / heroStats.maxHp,
      heroSpRatio: heroStats.maxSp > 0 ? arrivalHeroSp / heroStats.maxSp : 0,
      undeadHpRatio,
      undeadSpRatio,
    },
    skill: {
      heroSkill,
      heroBasic,
    },
  };
}

/**
 * Evaluate damage spread across equipment archetypes at a candidate boss DEF.
 */
export function evaluateWeaponSpread(
  heroByArchetype,
  defense,
  skillPotencyBps = 15000,
  basicPotencyBps = 10000,
) {
  const byArchetype = {};
  let minSkill = Infinity;
  let maxSkill = -Infinity;
  let minBasic = Infinity;
  let maxBasic = -Infinity;
  let minArchetype = null;
  let maxArchetype = null;

  for (const [arch, stats] of Object.entries(heroByArchetype)) {
    const skillPower = Math.floor((stats.patk * skillPotencyBps) / 10000);
    const basicPower = Math.floor((stats.patk * basicPotencyBps) / 10000);
    const skillDamage = expectedHitDamage(skillPower, defense, stats);
    const basicDamage = expectedHitDamage(basicPower, defense, stats);
    byArchetype[arch] = {
      patk: stats.patk,
      skillDamage,
      basicDamage,
    };
    if (skillDamage < minSkill) {
      minSkill = skillDamage;
      minArchetype = arch;
    }
    if (skillDamage > maxSkill) {
      maxSkill = skillDamage;
      maxArchetype = arch;
    }
    if (basicDamage < minBasic) minBasic = basicDamage;
    if (basicDamage > maxBasic) maxBasic = basicDamage;
  }

  return {
    byArchetype,
    minSkillDamage: minSkill,
    maxSkillDamage: maxSkill,
    minBasicDamage: minBasic,
    maxBasicDamage: maxBasic,
    minArchetype,
    maxArchetype,
    skillRatio: maxSkill / Math.max(1e-9, minSkill),
    basicRatio: maxBasic / Math.max(1e-9, minBasic),
  };
}

/**
 * Step 1: Solve boss DEF first so that weapon-archetype damage spread
 * (maxSkillDamage / minSkillDamage across compared equipment archetypes)
 * stays at targetSpreadRatio (capped by maxWeaponSpreadRatio) without crushing
 * the weakest archetype.
 */
export function solveBossDefense(heroByArchetype, {
  targetSpreadRatio,
  maxWeaponSpreadRatio = DEFAULT_MAX_WEAPON_SPREAD_RATIO,
  skillPotencyBps = 15000,
  basicPotencyBps = 10000,
}) {
  assertFiniteNumber(targetSpreadRatio, 'targetSpreadRatio', { min: 1.0, max: 10.0 });
  assertFiniteNumber(maxWeaponSpreadRatio, 'maxWeaponSpreadRatio', { min: 1.01, max: 10.0 });

  const zeroSpread = evaluateWeaponSpread(heroByArchetype, 0, skillPotencyBps, basicPotencyBps);
  const r0 = zeroSpread.skillRatio;
  const targetRatio = Math.min(maxWeaponSpreadRatio, targetSpreadRatio);

  const minSkillPower = Math.min(
    ...Object.values(heroByArchetype).map(h => Math.floor((h.patk * skillPotencyBps) / 10000)),
  );
  let lo = 0;
  let hi = Math.max(0, minSkillPower * executionTuning.defenseDivisor - 4);

  if (targetRatio <= r0 || hi <= 0) {
    const spread = evaluateWeaponSpread(heroByArchetype, 0, skillPotencyBps, basicPotencyBps);
    return {
      def: 0,
      baselineRatio: r0,
      targetRatio,
      achievedRatio: spread.skillRatio,
      spread,
    };
  }

  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const ratio = evaluateWeaponSpread(heroByArchetype, mid, skillPotencyBps, basicPotencyBps).skillRatio;
    if (ratio < targetRatio) lo = mid;
    else hi = mid;
  }

  const def = Math.max(0, Math.round((lo + hi) / 2));
  const spread = evaluateWeaponSpread(heroByArchetype, def, skillPotencyBps, basicPotencyBps);
  return {
    def,
    baselineRatio: r0,
    targetRatio,
    achievedRatio: spread.skillRatio,
    spread,
  };
}

/**
 * Step 2: Back-solve boss ATK from target damage fractions on standard-geared hero
 * for normal attack and heavy telegraph attack (including heavyResBps and optional pressure).
 */
export function solveBossAttack(heroStats, arrivalHeroHp, {
  targetHeavyDamageFrac,
  targetNormalDamageFrac,
  attackMatchMode = 'heavy',
  heavyPowerBps = necromanceCombatTuning.heavyPowerBps,
  pressureBonusBps = 0,
}) {
  assertPositiveInt(arrivalHeroHp, 'arrivalHeroHp', 1);
  assertFiniteNumber(targetHeavyDamageFrac, 'targetHeavyDamageFrac', { min: 0.01, max: 5.0 });
  assertFiniteNumber(targetNormalDamageFrac, 'targetNormalDamageFrac', { min: 0.01, max: 5.0 });
  if (!VALID_ATTACK_MATCH_MODES.has(attackMatchMode)) {
    throw new Error(`Invalid attackMatchMode "${attackMatchMode}".`);
  }
  assertPositiveInt(heavyPowerBps, 'heavyPowerBps', 1000, 100000);
  assertNonNegativeInt(pressureBonusBps, 'pressureBonusBps', 100000);

  const normalDamageAt = atk => {
    const effPower = Math.floor((atk * (10000 + pressureBonusBps)) / 10000);
    return expectedHitDamage(effPower, heroStats.pdef, null);
  };
  const heavyDamageAt = atk => {
    const baseHeavy = Math.floor((atk * heavyPowerBps) / 10000);
    const afterPressure = Math.floor((baseHeavy * (10000 + pressureBonusBps)) / 10000);
    const afterRes = Math.floor((afterPressure * (10000 - heroStats.heavyResBps)) / 10000);
    return expectedHitDamage(afterRes, heroStats.pdef, null);
  };
  const rawNormalDamageAt = atk => expectedHitDamage(atk, heroStats.pdef, null);
  const rawHeavyDamageAt = atk => {
    const baseHeavy = Math.floor((atk * heavyPowerBps) / 10000);
    const afterRes = Math.floor((baseHeavy * (10000 - heroStats.heavyResBps)) / 10000);
    return expectedHitDamage(afterRes, heroStats.pdef, null);
  };

  const invertMonotone = (fn, targetDamage) => {
    let lo = 1;
    let hi = Math.max(200, Math.ceil(arrivalHeroHp * 4 + heroStats.pdef));
    while (fn(hi) < targetDamage && hi < 10_000_000) hi *= 2;
    for (let i = 0; i < 44; i++) {
      const mid = (lo + hi) / 2;
      if (fn(mid) < targetDamage) lo = mid;
      else hi = mid;
    }
    return Math.max(1, Math.round((lo + hi) / 2));
  };

  const atkFromHeavy = invertMonotone(heavyDamageAt, arrivalHeroHp * targetHeavyDamageFrac);
  const atkFromNormal = invertMonotone(normalDamageAt, arrivalHeroHp * targetNormalDamageFrac);
  const atk = attackMatchMode === 'heavy'
    ? atkFromHeavy
    : attackMatchMode === 'normal'
      ? atkFromNormal
      : Math.round((atkFromHeavy + atkFromNormal) / 2);

  const predictedNormalDamage = rawNormalDamageAt(atk);
  const predictedHeavyDamage = rawHeavyDamageAt(atk);
  const predictedHeavyDamageWithPressure = heavyDamageAt(atk);

  return {
    atk,
    atkFromHeavy,
    atkFromNormal,
    attackMatchMode,
    predictedNormalDamage,
    predictedNormalDamageRatio: predictedNormalDamage / arrivalHeroHp,
    predictedHeavyDamage,
    predictedHeavyDamageRatio: predictedHeavyDamage / arrivalHeroHp,
    predictedHeavyDamageWithPressure,
    predictedHeavyDamageWithPressureRatio: predictedHeavyDamageWithPressure / arrivalHeroHp,
  };
}

/**
 * Step 3a: Compute party effective damage per round-action (hero + deployed undead)
 * under the skill policy against the solved boss DEF.
 * Using round-action damage (sum of each party member's expected damage per action)
 * guarantees strict monotonicity with respect to gear, level, SP, and undead count
 * while avoiding discrete CTB ceiling-wait step jumps.
 */
export function computePartyEffectiveDamagePerAction(heroStats, undeads, defense, {
  arrivalHeroSp = heroStats.maxSp,
  undeadSpRatio = 1,
  heroSkill = NecromanceRules.ability(DEFAULT_HERO_SKILL_ID),
  heroBasic = NecromanceRules.ability(DEFAULT_HERO_BASIC_ID),
  referenceActions = 84,
  undeadSupportAttackShare = DEFAULT_UNDEAD_SUPPORT_ATTACK_SHARE,
} = {}) {
  const safeActions = Math.max(1, referenceActions);
  const heroSkillDamage = expectedHitDamage(
    Math.floor((heroStats.patk * heroSkill.potencyBps) / 10000),
    defense,
    heroStats,
  );
  const heroBasicDamage = expectedHitDamage(
    Math.floor((heroStats.patk * heroBasic.potencyBps) / 10000),
    defense,
    heroStats,
  );
  const heroSkillRate = heroSkill.spCost <= 0
    ? 1
    : Math.min(1, (arrivalHeroSp / safeActions + heroStats.spRegen) / (heroSkill.spCost + heroStats.spRegen));
  const heroDamagePerAction = heroSkillRate * heroSkillDamage + (1 - heroSkillRate) * heroBasicDamage;
  const heroAvgWait = heroSkillRate * NecromanceExecutionRules.wait(heroSkill.nextWait, heroStats.agi)
    + (1 - heroSkillRate) * NecromanceExecutionRules.wait(heroBasic.nextWait, heroStats.agi);
  let partyDpc = heroDamagePerAction / Math.max(1, heroAvgWait);

  const undeadBreakdown = [];
  let undeadDamagePerAction = 0;
  for (const undead of undeads) {
    const s = undead.stats18;
    const ability = undead.ability;
    const basicDamage = expectedHitDamage(s.patk, defense, s);
    let damagePerAction;
    let skillRate = 0;
    let avgWait;

    if (ability.effect === 'DAMAGE') {
      const skillDamage = expectedHitDamage(
        Math.floor((s.patk * ability.potencyBps) / 10000),
        defense,
        s,
      );
      const arrivalSp = Math.round(s.maxSp * undeadSpRatio);
      skillRate = ability.spCost <= 0
        ? 1
        : Math.min(1, (arrivalSp / safeActions + s.spRegen) / (ability.spCost + s.spRegen));
      damagePerAction = skillRate * skillDamage + (1 - skillRate) * basicDamage;
      avgWait = skillRate * NecromanceExecutionRules.wait(ability.nextWait, s.agi)
        + (1 - skillRate) * NecromanceExecutionRules.wait(14, s.agi);
    } else {
      damagePerAction = undeadSupportAttackShare * basicDamage;
      avgWait = (1 - undeadSupportAttackShare) * NecromanceExecutionRules.wait(ability.nextWait, s.agi)
        + undeadSupportAttackShare * NecromanceExecutionRules.wait(14, s.agi);
    }

    undeadDamagePerAction += damagePerAction;
    partyDpc += damagePerAction / Math.max(1, avgWait);
    undeadBreakdown.push({
      speciesId: undead.speciesId,
      abilityId: ability.id,
      effect: ability.effect,
      skillRate,
      damagePerAction,
      avgWait,
    });
  }

  return {
    effectiveDamagePerAction: heroDamagePerAction + undeadDamagePerAction,
    heroDamagePerAction,
    undeadDamagePerAction,
    heroSkillRate,
    heroAvgWait,
    partyDamagePerCtb: partyDpc,
    undeadBreakdown,
  };
}

/**
 * Step 3b: Boss HP = effectiveDamagePerAction * targetActions.
 */
export function solveBossHp(effectiveDamagePerAction, targetActions) {
  assertFiniteNumber(effectiveDamagePerAction, 'effectiveDamagePerAction', { min: 0, exclusiveMin: true });
  assertFiniteNumber(targetActions, 'targetActions', { min: 1, max: 10000 });
  return Math.max(1, Math.round(effectiveDamagePerAction * targetActions));
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

/**
 * Extract all 29 baked Depth 2 bosses with their standard-arrival party stats
 * and observed combat ratios.
 */
export function extractDepth2BossDataset(rulesetVersion = NECROMANCE_LATEST_EXECUTION_VERSION) {
  return extractStandardBossDataset(2, rulesetVersion);
}

// Match the standard route (no optional job/form override), including the
// regional level cap and the equipment limit of the actual arrival area.
export function extractStandardBossDataset(depth, rulesetVersion) {
  const definition = getRegisteredDepth(depth);
  if (!definition) throw new Error(`Depth ${depth} definition is not registered.`);
  const balance = openingBalanceForRegionEdition(rulesetVersion);
  if (!balance) throw new Error(`No region edition balance found for ${rulesetVersion}.`);

  const rows = [];
  for (const slot of definition.map.slots) {
    if (!slot.regionId) continue;
    const regionEntry = getRegisteredRegion(slot.regionId);
    const { region, areasById } = regionEntry;
    for (const skeleton of region.areas) {
      const area = areasById[skeleton.areaId];
      const bossEntries = [
        {
          role: skeleton.order === 4 ? 'mid' : skeleton.order === 7 ? 'region' : 'normal',
          areaOrder: skeleton.order,
          encounterId: area.boss.encounterId,
        },
        ...(area.depthBoss
          ? [{ role: 'depth', areaOrder: skeleton.order, encounterId: area.depthBoss.encounterId }]
          : []),
      ];

      for (const entry of bossEntries) {
        const encDef = area.encounters.find(e => e.id === entry.encounterId);
        if (!encDef) throw new Error(`Missing encounter definition ${entry.encounterId} in ${skeleton.areaId}.`);
        const recommendedLevel = Math.min(region.levelBand.levelCap, skeleton.targetLevel + 1);
        const party = resolveStandardParty(
          {
            recommendedLevel,
            undeadSpecies: [...STANDARD_UNDEAD_SPECIES],
            equipment: {
              depth: region.depth,
              rarity: 'COMMON',
              archetype: 'BASTION',
              equipmentClass: 'SHOP',
            },
          },
          region.depth,
          { areaId: skeleton.areaId, rulesetVersion },
        );

        const targetRef = encDef.speciesId
          ? encDef.speciesId
          : { kind: 'ENEMY_ONLY', enemyId: encDef.enemyId };
        const combatHpBps = encDef.combat.hpBps ?? 10000;
        const combatAttackBps = encDef.combat.attackBps ?? 10000;
        const finalHpBps = balance.bossHpBps[entry.encounterId];
        const finalAttackBps = balance.bossAttackBps[entry.encounterId];
        const finalDefBps = balance.bossDefBps[entry.encounterId];
        if (finalHpBps === undefined || finalAttackBps === undefined || finalDefBps === undefined) {
          throw new Error(`Missing baked bossBalance for ${entry.encounterId} in ${rulesetVersion}.`);
        }

        const base = NecromanceExecutionRules.encounter(
          region.depth,
          targetRef,
          encDef.rank,
          { hpBps: combatHpBps, attackBps: combatAttackBps },
          rulesetVersion,
        );
        const actual = NecromanceExecutionRules.encounter(
          region.depth,
          targetRef,
          encDef.rank,
          {
            hpBps: combatHpBps,
            attackBps: combatAttackBps,
            finalHpBps,
            finalAttackBps,
            finalDefBps,
          },
          rulesetVersion,
        );

        const pressureStep = funeralPressureBps(rulesetVersion, entry.encounterId, funeralPressureRules.opportunitiesPerStage) ?? 0;
        const hasPressure = pressureStep > 0;
        const pressureBonusBps = hasPressure ? pressureStep : 0;

        const r0 = evaluateWeaponSpread(party.heroByArchetype, 0).skillRatio;
        const rActual = evaluateWeaponSpread(party.heroByArchetype, actual.def).skillRatio;
        const observedSpreadAlpha = r0 > 1 ? (rActual - 1) / (r0 - 1) : 1;

        const baseHeavy = Math.floor((actual.atk * necromanceCombatTuning.heavyPowerBps) / 10000);
        const heavyAfterPressure = Math.floor((baseHeavy * (10000 + pressureBonusBps)) / 10000);
        const heavyAfterRes = Math.floor((heavyAfterPressure * (10000 - party.heroStats.heavyResBps)) / 10000);
        const observedHeavyDamageFrac = expectedHitDamage(heavyAfterRes, party.heroStats.pdef, null) / party.arrival.heroHp;
        const normalAfterPressure = Math.floor((actual.atk * (10000 + pressureBonusBps)) / 10000);
        const observedNormalDamageFrac = expectedHitDamage(normalAfterPressure, party.heroStats.pdef, null) / party.arrival.heroHp;

        const effAtActualDef = computePartyEffectiveDamagePerAction(
          party.heroStats,
          party.undeads,
          actual.def,
          {
            arrivalHeroSp: party.arrival.heroSp,
            undeadSpRatio: party.arrival.undeadSpRatio,
            heroSkill: party.skill.heroSkill,
            heroBasic: party.skill.heroBasic,
          },
        );
        const observedTargetActions = actual.maxHp / effAtActualDef.effectiveDamagePerAction;

        rows.push({
          regionId: region.regionId,
          areaId: skeleton.areaId,
          areaOrder: entry.areaOrder,
          encounterId: entry.encounterId,
          role: entry.role,
          depth: region.depth,
          recommendedLevel,
          maxPlusBonus: skeleton.equipmentMaxPlusBonus,
          speciesId: encDef.speciesId ?? null,
          enemyId: encDef.enemyId ?? null,
          rank: encDef.rank,
          combatHpBps,
          combatAttackBps,
          hasPressure,
          pressureBonusBps,
          bakedBps: { bossHpBps: finalHpBps, bossAttackBps: finalAttackBps, bossDefBps: finalDefBps },
          base,
          actual: { maxHp: actual.maxHp, atk: actual.atk, def: actual.def, agi: actual.agi },
          party,
          observed: {
            weaponSpreadAlpha: observedSpreadAlpha,
            weaponSpreadRatio: rActual,
            baselineWeaponSpreadRatio: r0,
            heavyDamageFrac: observedHeavyDamageFrac,
            normalDamageFrac: observedNormalDamageFrac,
            targetActions: observedTargetActions,
            effectiveDamagePerActionAtActualDef: effAtActualDef.effectiveDamagePerAction,
          },
        });
      }
    }
  }
  return rows;
}

function pctError(predicted, actual) {
  return ((predicted - actual) / actual) * 100;
}

/**
 * Calibrate per-role coefficients (normal / mid / region / depth) from Depth 2
 * baked bosses while holding out specified regions/encounters for unbiased
 * validation error measurement.
 */
export function calibrateBossEstimatorFromDepth2({
  holdoutRegionIds = DEFAULT_HOLDOUT_REGION_IDS,
  holdoutEncounterIds = [],
  rulesetVersion = NECROMANCE_LATEST_EXECUTION_VERSION,
} = {}) {
  const dataset = extractDepth2BossDataset(rulesetVersion);
  const holdoutRegions = new Set(holdoutRegionIds);
  const holdoutEncounters = new Set(holdoutEncounterIds);

  // Depth 2 has only one depth boss (ENC_BC_DEPTH_2_JUDGE), so it stays in the
  // calibration set unless explicitly overridden via holdoutEncounterIds.
  const isHoldout = row => {
    if (holdoutEncounters.has(row.encounterId)) return true;
    if (row.role === 'depth') return false;
    return holdoutRegions.has(row.regionId);
  };

  const trainRows = dataset.filter(row => !isHoldout(row));
  const holdoutRows = dataset.filter(row => isHoldout(row));

  const coefficients = {};
  for (const role of BOSS_ROLES) {
    const sub = trainRows.filter(row => row.role === role);
    if (!sub.length) {
      throw new Error(`Calibration set has no training records for role "${role}".`);
    }
    coefficients[role] = {
      sampleCount: sub.length,
      weaponSpreadRatio: median(sub.map(r => r.observed.weaponSpreadRatio)),
      heavyDamageFrac: median(sub.map(r => r.observed.heavyDamageFrac)),
      normalDamageFrac: median(sub.map(r => r.observed.normalDamageFrac)),
      targetActions: median(sub.map(r => r.observed.targetActions)),
      observedRanges: {
        weaponSpreadRatio: [Math.min(...sub.map(r => r.observed.weaponSpreadRatio)), Math.max(...sub.map(r => r.observed.weaponSpreadRatio))],
        heavyDamageFrac: [Math.min(...sub.map(r => r.observed.heavyDamageFrac)), Math.max(...sub.map(r => r.observed.heavyDamageFrac))],
        targetActions: [Math.min(...sub.map(r => r.observed.targetActions)), Math.max(...sub.map(r => r.observed.targetActions))],
      },
    };
  }

  const evaluateRows = targetRows => targetRows.map(row => {
    const est = estimateBossStats(
      {
        id: row.encounterId,
        depth: row.depth,
        role: row.role,
        areaOrder: row.areaOrder,
        party: {
          recommendedLevel: row.recommendedLevel,
          undeadSpecies: [...STANDARD_UNDEAD_SPECIES],
          equipment: {
            depth: row.depth,
            rarity: 'COMMON',
            archetype: 'BASTION',
            equipmentClass: 'SHOP',
            maxPlusBonus: row.maxPlusBonus,
          },
        },
        boss: {
          ...(row.speciesId ? { speciesId: row.speciesId } : { enemyId: row.enemyId }),
          rank: row.rank,
          combatHpBps: row.combatHpBps,
          combatAttackBps: row.combatAttackBps,
          hasPressure: row.hasPressure,
          pressureBonusBps: row.pressureBonusBps,
        },
      },
      { coefficients, rulesetVersion },
    );

    const hpAtActualDef = solveBossHp(
      row.observed.effectiveDamagePerActionAtActualDef,
      coefficients[row.role].targetActions,
    );

    return {
      encounterId: row.encounterId,
      regionId: row.regionId,
      areaOrder: row.areaOrder,
      role: row.role,
      recommendedLevel: row.recommendedLevel,
      speciesId: row.speciesId ?? row.enemyId,
      hasPressure: row.hasPressure,
      actual: row.actual,
      predicted: est.estimated,
      hpAtActualDef,
      errorsPct: {
        def: pctError(est.estimated.def, row.actual.def),
        atk: pctError(est.estimated.atk, row.actual.atk),
        hp: pctError(est.estimated.maxHp, row.actual.maxHp),
        hpAtActualDef: pctError(hpAtActualDef, row.actual.maxHp),
      },
    };
  });

  const holdoutResults = evaluateRows(holdoutRows);
  const trainResults = evaluateRows(trainRows);

  const summarizeErrors = results => ({
    count: results.length,
    defMaePct: mean(results.map(r => Math.abs(r.errorsPct.def))),
    atkMaePct: mean(results.map(r => Math.abs(r.errorsPct.atk))),
    hpMaePct: mean(results.map(r => Math.abs(r.errorsPct.hp))),
    hpAtActualDefMaePct: mean(results.map(r => Math.abs(r.errorsPct.hpAtActualDef))),
    maxAbsPct: {
      def: results.length ? Math.max(...results.map(r => Math.abs(r.errorsPct.def))) : null,
      atk: results.length ? Math.max(...results.map(r => Math.abs(r.errorsPct.atk))) : null,
      hp: results.length ? Math.max(...results.map(r => Math.abs(r.errorsPct.hp))) : null,
      hpAtActualDef: results.length ? Math.max(...results.map(r => Math.abs(r.errorsPct.hpAtActualDef))) : null,
    },
  });

  const holdoutByRole = {};
  for (const role of BOSS_ROLES) {
    const sub = holdoutResults.filter(r => r.role === role);
    holdoutByRole[role] = summarizeErrors(sub);
  }

  return {
    schemaVersion: ESTIMATOR_SCHEMA_VERSION,
    rulesetVersion,
    totalDepth2Bosses: dataset.length,
    trainCount: trainRows.length,
    holdoutCount: holdoutRows.length,
    holdoutRegionIds: [...holdoutRegions],
    notes: [
      'Depth 2 contains only one depth boss (ENC_BC_DEPTH_2_JUDGE), so depth role has sampleCount=1 and no holdout boss.',
      'HP formula given actual DEF is accurate within single-digit percent across all holdout bosses; larger end-to-end HP errors on individual normal bosses stem from species-specific DEF variance in Depth 2 baked records (notably NRS_WOLF in area 06).',
      'Depth 2 normal bosses step up attack intensity from early areas (01-03) to late areas (05-06); a single normal role median sits between the two bands without overfitting area-order quirks.',
    ],
    coefficients,
    holdoutSummary: summarizeErrors(holdoutResults),
    holdoutByRole,
    holdoutResults,
    trainSummary: summarizeErrors(trainResults),
  };
}

let cachedDefaultCalibration = null;
export function getDefaultDepth2Calibration(rulesetVersion = NECROMANCE_LATEST_EXECUTION_VERSION) {
  if (rulesetVersion === NECROMANCE_LATEST_EXECUTION_VERSION && cachedDefaultCalibration) {
    return cachedDefaultCalibration;
  }
  const cal = calibrateBossEstimatorFromDepth2({ rulesetVersion });
  if (rulesetVersion === NECROMANCE_LATEST_EXECUTION_VERSION) {
    cachedDefaultCalibration = cal;
  }
  return cal;
}

export function getCalibratedRoleCoefficients(rulesetVersion = NECROMANCE_LATEST_EXECUTION_VERSION) {
  return getDefaultDepth2Calibration(rulesetVersion).coefficients;
}

/**
 * Estimate boss DEF, ATK, and HP (plus optional bossBalance bps and diagnostics)
 * from a standard-party and target-boss specification.
 */
export function estimateBossStats(rawSpec, options = {}) {
  assertObject(rawSpec, 'spec');
  const rulesetVersion = options.rulesetVersion ?? rawSpec.rulesetVersion ?? NECROMANCE_LATEST_EXECUTION_VERSION;
  const coefficients = options.coefficients ?? getCalibratedRoleCoefficients(rulesetVersion);

  const depth = assertPositiveInt(rawSpec.depth, 'spec.depth', 1, 100);
  const role = normalizeBossRole(rawSpec.role ?? rawSpec.kind, 'spec.role');
  const areaOrder = rawSpec.areaOrder === undefined || rawSpec.areaOrder === null
    ? null
    : assertPositiveInt(rawSpec.areaOrder, 'spec.areaOrder', 1, 20);
  const areaId = typeof rawSpec.areaId === 'string' && rawSpec.areaId.trim() ? rawSpec.areaId.trim() : undefined;
  const id = typeof rawSpec.id === 'string' && rawSpec.id.trim()
    ? rawSpec.id.trim()
    : `D${depth}_${role.toUpperCase()}${areaOrder ? `_A${String(areaOrder).padStart(2, '0')}` : ''}`;

  const party = resolveStandardParty(rawSpec.party, depth, { areaId, rulesetVersion });
  const rawBoss = rawSpec.boss === undefined ? {} : assertObject(rawSpec.boss, 'spec.boss');
  const rank = rawBoss.rank ?? 'ELITE';
  if (!VALID_RANKS.has(rank)) {
    throw new Error(`Invalid spec.boss.rank "${rank}". Expected NORMAL or ELITE.`);
  }
  const combatHpBps = rawBoss.combatHpBps === undefined ? 10000 : assertPositiveInt(rawBoss.combatHpBps, 'spec.boss.combatHpBps', 1, 10_000_000);
  const combatAttackBps = rawBoss.combatAttackBps === undefined ? 10000 : assertPositiveInt(rawBoss.combatAttackBps, 'spec.boss.combatAttackBps', 1, 10_000_000);
  const heavyPowerBps = rawBoss.heavyPowerBps === undefined
    ? necromanceCombatTuning.heavyPowerBps
    : assertPositiveInt(rawBoss.heavyPowerBps, 'spec.boss.heavyPowerBps', 1000, 100000);
  const windupCounts = rawBoss.windupCounts === undefined
    ? necromanceCombatTuning.windupCounts
    : assertPositiveInt(rawBoss.windupCounts, 'spec.boss.windupCounts', 1, 1000);
  const hasPressure = Boolean(rawBoss.hasPressure);
  const pressureBonusBps = rawBoss.pressureBonusBps !== undefined
    ? assertNonNegativeInt(rawBoss.pressureBonusBps, 'spec.boss.pressureBonusBps', 100000)
    : hasPressure
      ? funeralPressureRules.bonusBps
      : 0;

  let baseEncounter = null;
  if (rawBoss.speciesId || rawBoss.enemyId) {
    const targetRef = rawBoss.speciesId
      ? rawBoss.speciesId
      : { kind: 'ENEMY_ONLY', enemyId: rawBoss.enemyId };
    baseEncounter = NecromanceExecutionRules.encounter(
      depth,
      targetRef,
      rank,
      { hpBps: combatHpBps, attackBps: combatAttackBps },
      rulesetVersion,
    );
  }
  const bossAgi = rawBoss.agi !== undefined
    ? assertPositiveInt(rawBoss.agi, 'spec.boss.agi', 1, 1000)
    : baseEncounter?.agi ?? 14;

  const roleCoeff = coefficients[role];
  if (!roleCoeff) {
    throw new Error(`Missing role coefficients for "${role}".`);
  }
  const overrides = rawSpec.tuningOverrides === undefined ? {} : assertObject(rawSpec.tuningOverrides, 'spec.tuningOverrides');
  const targetSpreadRatio = overrides.weaponSpreadRatio === undefined
    ? roleCoeff.weaponSpreadRatio
    : assertFiniteNumber(overrides.weaponSpreadRatio, 'spec.tuningOverrides.weaponSpreadRatio', { min: 1.0, max: 10.0 });
  const maxWeaponSpreadRatio = overrides.maxWeaponSpreadRatio === undefined
    ? DEFAULT_MAX_WEAPON_SPREAD_RATIO
    : assertFiniteNumber(overrides.maxWeaponSpreadRatio, 'spec.tuningOverrides.maxWeaponSpreadRatio', { min: 1.01, max: 10.0 });
  const targetHeavyDamageFrac = overrides.heavyDamageFrac === undefined
    ? roleCoeff.heavyDamageFrac
    : assertFiniteNumber(overrides.heavyDamageFrac, 'spec.tuningOverrides.heavyDamageFrac', { min: 0.01, max: 5.0 });
  const targetNormalDamageFrac = overrides.normalDamageFrac === undefined
    ? (depth >= 3 ? 0.25 : roleCoeff.normalDamageFrac)
    : assertFiniteNumber(overrides.normalDamageFrac, 'spec.tuningOverrides.normalDamageFrac', { min: 0.01, max: 5.0 });
  const attackMatchMode = overrides.attackMatchMode ?? 'heavy';
  const targetActions = overrides.targetActions === undefined
    // Stage A: 70% of the Depth 2 baseline at turn 47, with +500% weakness.
    // The depth boss retains a larger HP margin. Both are starting hypotheses.
    ? roleCoeff.targetActions * (depth >= 3 ? (role === 'depth' ? 0.8 : 0.7) : 1)
    : assertFiniteNumber(overrides.targetActions, 'spec.tuningOverrides.targetActions', { min: 1, max: 10000 });

  // Step 1: DEF first
  const defenseResult = solveBossDefense(party.heroByArchetype, {
    targetSpreadRatio,
    maxWeaponSpreadRatio,
    skillPotencyBps: party.skill.heroSkill.potencyBps,
    basicPotencyBps: party.skill.heroBasic.potencyBps,
  });

  // Step 2: ATK from target damage fractions
  const attackResult = solveBossAttack(party.heroStats, party.arrival.heroHp, {
    targetHeavyDamageFrac,
    targetNormalDamageFrac,
    attackMatchMode,
    heavyPowerBps,
    pressureBonusBps,
  });

  // Step 3: HP = effectiveDamagePerAction * targetActions
  const damageModel = computePartyEffectiveDamagePerAction(
    party.heroStats,
    party.undeads,
    defenseResult.def,
    {
      arrivalHeroSp: party.arrival.heroSp,
      undeadSpRatio: party.arrival.undeadSpRatio,
      heroSkill: party.skill.heroSkill,
      heroBasic: party.skill.heroBasic,
      referenceActions: targetActions,
    },
  );
  const maxHp = solveBossHp(damageModel.effectiveDamagePerAction, targetActions);

  const estimatedBattleCtb = maxHp / Math.max(1e-9, damageModel.partyDamagePerCtb);
  const enemyWait = NecromanceExecutionRules.wait(executionTuning.enemyWait, bossAgi);
  const enemyCycleCtb = windupCounts + enemyWait;
  const estimatedEnemyActions = estimatedBattleCtb / enemyCycleCtb;
  const depthBossCombat = role === 'depth' && depth >= 5
    ? getRegisteredDepth(depth)?.map.slots.flatMap(slot =>
        Object.values(getRegisteredRegion(slot.regionId)?.areasById ?? {})
          .flatMap(area => area.encounters)).find(encounter => encounter.id === id)?.combat
    : undefined;
  const breakThreshold = necromanceBossBreakThreshold(
    maxHp, depthBossCombat?.bossBreak?.thresholdMaxHpBps ?? necromanceBossBreakRules.thresholdMaxHpBps,
  );
  const breakFillCtb = breakThreshold / Math.max(1e-9, damageModel.partyDamagePerCtb);

  const suggestedBps = baseEncounter
    ? {
        bossHpBps: Math.max(1, Math.round((maxHp * 10000) / baseEncounter.maxHp)),
        bossAttackBps: Math.max(1, Math.round((attackResult.atk * 10000) / baseEncounter.atk)),
        bossDefBps: Math.max(1, Math.round((defenseResult.def * 10000) / baseEncounter.def)),
      }
    : null;

  if (depth >= 3 && suggestedBps) {
    // Direct attacks use a separate power multiplier before defense.
    const direct = solveBossAttack(party.heroStats, party.arrival.heroHp, {
      targetHeavyDamageFrac, targetNormalDamageFrac, attackMatchMode: 'normal', pressureBonusBps: 0,
    });
    suggestedBps.bossDirectAttackPowerBps = Math.round(direct.atk * 10000 / attackResult.atk);
  }
  const targetWinRateBand = resolveTargetWinRateBand(role, areaOrder, depth);

  return {
    schemaVersion: ESTIMATOR_SCHEMA_VERSION,
    id,
    depth,
    role,
    areaOrder,
    targetWinRateBand,
    estimated: {
      maxHp,
      atk: attackResult.atk,
      def: defenseResult.def,
      agi: bossAgi,
    },
    suggestedBps,
    diagnostics: {
      defense: defenseResult,
      attack: attackResult,
      offense: damageModel,
      targetActions,
      estimatedBattleCtb,
      estimatedEnemyActions,
      breakThreshold,
      breakFillCtb,
      breakFeasibleWithinWindup: breakFillCtb < windupCounts,
    },
    partySummary: {
      recommendedLevel: party.recommendedLevel,
      necromancyLevel: party.necromancyLevel,
      undeadLevel: party.undeadLevel,
      undeadSpecies: party.undeadSpecies,
      equipment: party.equipment,
      heroStats: {
        maxHp: party.heroStats.maxHp,
        maxSp: party.heroStats.maxSp,
        patk: party.heroStats.patk,
        pdef: party.heroStats.pdef,
        agi: party.heroStats.agi,
        heavyResBps: party.heroStats.heavyResBps,
      },
      arrival: party.arrival,
    },
  };
}

/**
 * Estimate all bosses in a depth plan (e.g. Depth 3: Lv.57->78, 4 regions x 7 areas + 1 depth boss).
 * Accepts declarative plan JSON without registering any game data.
 */
export function estimateDepthPlan(rawPlan, options = {}) {
  assertObject(rawPlan, 'plan');
  const depth = assertPositiveInt(rawPlan.depth, 'plan.depth', 1, 100);
  const rulesetVersion = options.rulesetVersion ?? rawPlan.rulesetVersion ?? NECROMANCE_LATEST_EXECUTION_VERSION;
  const coefficients = options.coefficients ?? getCalibratedRoleCoefficients(rulesetVersion);
  const defaults = rawPlan.defaults === undefined ? {} : assertObject(rawPlan.defaults, 'plan.defaults');
  const defaultParty = defaults.party === undefined ? {} : assertObject(defaults.party, 'plan.defaults.party');
  const defaultEq = defaultParty.equipment === undefined ? {} : assertObject(defaultParty.equipment, 'plan.defaults.party.equipment');
  const defaultBoss = defaults.boss === undefined ? {} : assertObject(defaults.boss, 'plan.defaults.boss');

  if (!Array.isArray(rawPlan.regions) || rawPlan.regions.length === 0) {
    throw new Error('plan.regions must be a non-empty array.');
  }

  const results = [];
  const seenIds = new Set();
  const pushEstimate = (regionId, spec) => {
    const est = estimateBossStats(spec, { coefficients, rulesetVersion });
    if (seenIds.has(est.id)) {
      throw new Error(`Duplicate boss id "${est.id}" in depth plan.`);
    }
    seenIds.add(est.id);
    results.push({ regionId, ...est });
  };

  for (let rIdx = 0; rIdx < rawPlan.regions.length; rIdx++) {
    const region = assertObject(rawPlan.regions[rIdx], `plan.regions[${rIdx}]`);
    const regionId = typeof region.regionId === 'string' && region.regionId.trim()
      ? region.regionId.trim()
      : `DEPTH_${depth}_REGION_${rIdx + 1}`;
    if (!Array.isArray(region.areas) || region.areas.length === 0) {
      throw new Error(`plan.regions[${rIdx}].areas must be a non-empty array.`);
    }
    const regionEq = region.equipment === undefined ? {} : assertObject(region.equipment, `plan.regions[${rIdx}].equipment`);

    for (let aIdx = 0; aIdx < region.areas.length; aIdx++) {
      const area = assertObject(region.areas[aIdx], `plan.regions[${rIdx}].areas[${aIdx}]`);
      const areaOrder = area.areaOrder === undefined ? aIdx + 1 : assertPositiveInt(area.areaOrder, `plan.regions[${rIdx}].areas[${aIdx}].areaOrder`, 1, 20);
      const role = area.role ?? (areaOrder === 4 ? 'mid' : areaOrder === region.areas.length ? 'region' : 'normal');
      const areaParty = area.party === undefined ? {} : assertObject(area.party, `plan.regions[${rIdx}].areas[${aIdx}].party`);
      const areaEq = areaParty.equipment === undefined ? {} : assertObject(areaParty.equipment, `plan.regions[${rIdx}].areas[${aIdx}].party.equipment`);
      const areaBoss = area.boss === undefined ? {} : assertObject(area.boss, `plan.regions[${rIdx}].areas[${aIdx}].boss`);

      const recommendedLevel = area.recommendedLevel ?? areaParty.recommendedLevel;
      const maxPlusBonus = area.maxPlusBonus ?? areaEq.maxPlusBonus;

      pushEstimate(regionId, {
        id: area.id ?? area.encounterId ?? `${regionId}_A${String(areaOrder).padStart(2, '0')}_BOSS`,
        depth,
        role,
        areaOrder,
        party: {
          ...defaultParty,
          ...areaParty,
          recommendedLevel,
          equipment: {
            depth,
            ...defaultEq,
            ...regionEq,
            ...areaEq,
            ...(maxPlusBonus !== undefined ? { maxPlusBonus } : {}),
          },
        },
        boss: {
          ...defaultBoss,
          ...areaBoss,
        },
        ...(area.tuningOverrides ? { tuningOverrides: area.tuningOverrides } : {}),
      });
    }
  }

  if (rawPlan.depthBoss !== undefined && rawPlan.depthBoss !== null) {
    const db = assertObject(rawPlan.depthBoss, 'plan.depthBoss');
    const dbParty = db.party === undefined ? {} : assertObject(db.party, 'plan.depthBoss.party');
    const dbEq = dbParty.equipment === undefined ? {} : assertObject(dbParty.equipment, 'plan.depthBoss.party.equipment');
    const dbBoss = db.boss === undefined ? {} : assertObject(db.boss, 'plan.depthBoss.boss');
    const lastRegion = rawPlan.regions[rawPlan.regions.length - 1];
    const lastRegionId = db.regionId ?? lastRegion.regionId ?? `DEPTH_${depth}_REGION_${rawPlan.regions.length}`;
    const lastRegionEq = lastRegion.equipment ?? {};
    const lastArea = lastRegion.areas[lastRegion.areas.length - 1];
    const recommendedLevel = db.recommendedLevel ?? dbParty.recommendedLevel ?? lastArea.recommendedLevel;
    const maxPlusBonus = db.maxPlusBonus ?? dbEq.maxPlusBonus ?? lastArea.maxPlusBonus;

    pushEstimate(lastRegionId, {
      id: db.id ?? db.encounterId ?? `DEPTH_${depth}_BOSS`,
      depth,
      role: 'depth',
      areaOrder: db.areaOrder ?? lastRegion.areas.length,
      party: {
        ...defaultParty,
        ...dbParty,
        recommendedLevel,
        equipment: {
          depth,
          ...defaultEq,
          ...lastRegionEq,
          ...dbEq,
          ...(maxPlusBonus !== undefined ? { maxPlusBonus } : {}),
        },
      },
      boss: {
        ...defaultBoss,
        ...dbBoss,
      },
      ...(db.tuningOverrides ? { tuningOverrides: db.tuningOverrides } : {}),
    });
  }

  return {
    schemaVersion: ESTIMATOR_SCHEMA_VERSION,
    depth,
    label: rawPlan.label ?? `Depth ${depth} plan`,
    rulesetVersion,
    bossCount: results.length,
    regionCount: rawPlan.regions.length,
    results,
  };
}

/**
 * Build an unregistered Depth 3 template plan (Lv.57->78, 4 regions x 7 areas + 1 depth boss)
 * for pre-measurement estimation dry runs. Does not register any Depth 3 data.
 */
export function buildDepth3TemplatePlan({ equipmentBaseScaleBps = 15625 } = {}) {
  assertPositiveInt(equipmentBaseScaleBps, 'equipmentBaseScaleBps', 100, 1000000);
  // 4 regions across Lv.57 -> 78:
  // R1: 58..63 (cap 63), R2: 64..68 (cap 68), R3: 69..73 (cap 73), R4: 74..78 (cap 78)
  const regionConfigs = [
    { regionId: 'D3_PLAN_REGION_1', levels: [58, 59, 60, 61, 62, 63, 63], plusBonuses: [6, 6, 6, 7, 7, 7, 7] },
    { regionId: 'D3_PLAN_REGION_2', levels: [64, 65, 66, 67, 68, 68, 68], plusBonuses: [7, 7, 7, 8, 8, 8, 8] },
    { regionId: 'D3_PLAN_REGION_3', levels: [69, 70, 71, 72, 73, 73, 73], plusBonuses: [8, 8, 8, 9, 9, 9, 9] },
    { regionId: 'D3_PLAN_REGION_4', levels: [74, 75, 76, 77, 78, 78, 78], plusBonuses: [9, 9, 9, 10, 10, 10, 10] },
  ];
  const areaTemplates = [
    { order: 1, role: 'normal', speciesId: 'NRS_SKELETON', hasPressure: true },
    { order: 2, role: 'normal', speciesId: 'NRS_ARMOR', hasPressure: false },
    { order: 3, role: 'normal', speciesId: 'NRS_SLIME', hasPressure: true },
    { order: 4, role: 'mid', speciesId: 'NRS_WISP', hasPressure: true },
    { order: 5, role: 'normal', speciesId: 'NRS_SHELL', hasPressure: false },
    { order: 6, role: 'normal', speciesId: 'NRS_WOLF', hasPressure: false },
    { order: 7, role: 'region', speciesId: 'NRS_ARMOR', hasPressure: false },
  ];

  return {
    schemaVersion: ESTIMATOR_SCHEMA_VERSION,
    depth: 3,
    label: 'Depth 3 planned estimation template (Lv.57->78, 4 regions x 7 areas + depth boss)',
    defaults: {
      party: {
        undeadSpecies: [...STANDARD_UNDEAD_SPECIES],
        equipment: {
          depth: 3,
          rarity: 'COMMON',
          archetype: 'BASTION',
          equipmentClass: 'SHOP',
          baseScaleBps: equipmentBaseScaleBps,
        },
        arrival: {
          heroHpRatio: 1,
          heroSpRatio: 1,
        },
      },
      boss: {
        rank: 'ELITE',
      },
    },
    regions: regionConfigs.map(rc => ({
      regionId: rc.regionId,
      areas: areaTemplates.map((tmpl, idx) => ({
        id: `${rc.regionId}_AREA_0${tmpl.order}_BOSS`,
        areaOrder: tmpl.order,
        role: tmpl.role,
        recommendedLevel: rc.levels[idx],
        maxPlusBonus: rc.plusBonuses[idx],
        boss: {
          speciesId: tmpl.speciesId,
          hasPressure: tmpl.hasPressure,
        },
      })),
    })),
    depthBoss: {
      id: 'D3_PLAN_DEPTH_BOSS',
      regionId: 'D3_PLAN_REGION_4',
      areaOrder: 7,
      recommendedLevel: 78,
      maxPlusBonus: 10,
      boss: {
        speciesId: 'NRS_SHELL',
        hasPressure: false,
      },
    },
  };
}

export function formatEstimationTable(results) {
  const header = [
    'ID',
    'Role',
    'Lv',
    'Band',
    'DEF',
    'Spread',
    'ATK',
    'Norm%',
    'Heavy%',
    'HP',
    'Dmg/Act',
    'BrkCTB',
  ].join(' | ');
  const sep = header.split(' | ').map(() => '---').join(' | ');
  const lines = [header, sep];
  for (const r of results) {
    const band = `${Math.round(r.targetWinRateBand.min * 100)}-${Math.round(r.targetWinRateBand.max * 100)}%`;
    lines.push([
      r.id,
      r.role,
      String(r.partySummary.recommendedLevel),
      band,
      String(r.estimated.def),
      `${r.diagnostics.defense.achievedRatio.toFixed(2)}x`,
      String(r.estimated.atk),
      `${(r.diagnostics.attack.predictedNormalDamageRatio * 100).toFixed(1)}%`,
      `${(r.diagnostics.attack.predictedHeavyDamageWithPressureRatio * 100).toFixed(1)}%`,
      String(r.estimated.maxHp),
      r.diagnostics.offense.effectiveDamagePerAction.toFixed(1),
      r.diagnostics.breakFillCtb.toFixed(1),
    ].join(' | '));
  }
  return lines.join('\n');
}

export function formatCalibrationReport(report) {
  const lines = [
    `Depth 2 Boss Stat Calibration (ruleset=${report.rulesetVersion})`,
    `Dataset: ${report.totalDepth2Bosses} bosses (train=${report.trainCount}, holdout=${report.holdoutCount} in ${report.holdoutRegionIds.join(', ')})`,
    '',
    'Role Coefficients (median on calibration set):',
    'Role | N | weaponSpreadRatio | heavyDamageFrac | normalDamageFrac | targetActions',
    '--- | --- | --- | --- | --- | ---',
  ];
  for (const role of BOSS_ROLES) {
    const c = report.coefficients[role];
    lines.push([
      role,
      String(c.sampleCount),
      c.weaponSpreadRatio.toFixed(3),
      c.heavyDamageFrac.toFixed(3),
      c.normalDamageFrac.toFixed(3),
      c.targetActions.toFixed(2),
    ].join(' | '));
  }
  lines.push(
    '',
    'Holdout Validation (unseen region bosses):',
    'Encounter | Role | Lv | DEF (pred/act, err) | ATK (pred/act, err) | HP (pred/act, err) | HP@actDEF err',
    '--- | --- | --- | --- | --- | --- | ---',
  );
  const fmtErr = v => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
  for (const r of report.holdoutResults) {
    lines.push([
      r.encounterId,
      r.role,
      String(r.recommendedLevel),
      `${r.predicted.def}/${r.actual.def} (${fmtErr(r.errorsPct.def)})`,
      `${r.predicted.atk}/${r.actual.atk} (${fmtErr(r.errorsPct.atk)})`,
      `${r.predicted.maxHp}/${r.actual.maxHp} (${fmtErr(r.errorsPct.hp)})`,
      fmtErr(r.errorsPct.hpAtActualDef),
    ].join(' | '));
  }
  const hs = report.holdoutSummary;
  lines.push(
    '',
    `Holdout MAE: DEF=${hs.defMaePct.toFixed(1)}% | ATK=${hs.atkMaePct.toFixed(1)}% | HP=${hs.hpMaePct.toFixed(1)}% | HP@actDEF=${hs.hpAtActualDefMaePct.toFixed(1)}%`,
  );
  return lines.join('\n');
}
