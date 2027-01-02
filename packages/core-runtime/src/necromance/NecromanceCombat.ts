import { undeadAction, undeadDamage, enhancedGuard, absorbed } from './NecromanceUndead.js';
import { NECROMANCE_EXECUTION_REGISTRY } from '@necromance/cardinal-engine';
import { JOB_PILOT_BREAK_THRESHOLD_BPS, JOB_PILOT_RESONANCE_BPS } from './NecromanceJobPilot.js';
import { funeralPressureBps } from '@necromance/cardinal-engine';
import { openingBalanceAbilityRules, openingBalanceBreakOverride, openingBalanceCandidateFor } from './NecromanceOpeningBalanceCandidate.js';
import { hasFormRuntime, hasFormInterruptRuntime, formAllowsDemon, applyFormModifier, registerFormSource, acceptFormContribution, finishFormOpportunity, resetFormBattle, activeFormActivationWindow, formActivateUnavailable, maybeOpenFormInterruptWindow, applyFormActivate, applyFormPass } from './NecromanceForm.js';
import { NecromanceContractError, NecromanceRules as F, NecromanceExecutionRules as R, executionTuning as T, necromanceCombatTuning as C,
  necromanceBattleRedesignStage1Rules as BR1, hasNecromanceBattleRedesignStage1,
  hasNecromanceBossBreak, openingBalanceBossBreakDefinition, necromanceBossBreakRules,
  necromanceBossBreakThreshold, necromanceBindBreakGaugeAdvance,
  necromanceBossBreakBindDelay, evaluateNecromanceOmenDisruption,
  wedgeRedesignForVersion, hasNecromanceWedgeRedesign,
  bossBreakFForVersion, hasNecromanceBossBreakF, necromanceApplyDirectAttackPower,
  resolveNecromanceBossFrenzyConfig, necromanceBossFrenzyStage, necromanceBossFrenzyDirectPowerBps, necromanceBossFrenzyWindupCounts,
  necromanceBossFrenzyEnemyWait, necromanceBossFrenzyCompressRemainingWait, necromanceBossFrenzyTickDamage,
  necromanceBossFrenzyBreakThreshold, necromanceBossFrenzyBindDelay,
  breakWeakPointForVersion, hasNecromanceBreakWeakPoint, necromanceApplyBreakWeakPointDamage, openingBalanceForRegionEdition,
  necromanceEffectiveAbilityTarget,
  resolveNecromanceAbility,
  calculateNecromanceAbilityForVersion,
  necromanceDemonFormJobSkillSpec,
  necromanceDemonFormJobSkillsForVersion,
  hasNecromanceOpeningPreparation, necromanceOpeningPreparationRules, hasNecromanceBattleRedesignStage2, necromanceTacticOption, necromanceTacticPreset, necromanceSkillRefreshRules, necromanceLearnedAbilitiesForLevel, necromanceEquippableAbilitiesForLevel, necromanceInterruptDelay, necromanceSkillSlotLimit, chooseNecromanceAutonomy, SeededPRNG, necromanceFormTuning as FT, necromanceFormTuningForVersion, necromanceAuditedCombatTuning as AC, campaignCommanderRules, NECROMANCE_REGIONAL_VERSION, isNecromanceWorldVersion, emptyStats18 } from '@necromance/cardinal-engine';
import type { BossBreakFEdition, BossBreakTuning, BossGuardTuning, BreakWeakPointEdition, DemonFormJobSkillEntry } from '@necromance/cardinal-engine';
import type { NecromanceSave, Command, Participant, Directive, CombatControl, Loadout, LegacyLoadout, FreeSlotLoadout, Operation, Battle } from './NecromanceState.js';
import { fail, exact, identifier, member } from './NecromanceValidation.js';
import { stableId, actorStats, emitNecromanceEvent as emit, settleNecromanceVictory, hasEquipmentStats, actorStats18 } from './NecromanceRuntime.js';
import { openingEncounterCombatRules } from '../narrative/NecromanceOpeningRuntime.js';
const hasAuditedCombat = (s: NecromanceSave) => ['NB-AUDIT-1.0.0', 'NB-OPENING-1.0.0', 'NB-NARRATIVE-1.0.0', NECROMANCE_REGIONAL_VERSION].includes(s.rules.rulesetVersion) || isNecromanceWorldVersion(s.rules.rulesetVersion);
const hasBattleRedesignStage1 = (s: NecromanceSave) => hasNecromanceBattleRedesignStage1(s.rules.rulesetVersion);
const hasBossBreak = (s: NecromanceSave) => hasNecromanceBossBreak(s.rules.rulesetVersion);
const hasWedgeRedesign = (s: NecromanceSave) => hasNecromanceWedgeRedesign(s.rules.rulesetVersion);
const isBossOrElite = (b: Battle) => b.definition.rank === 'ELITE' || Boolean(b.storyActor);
function bossBreakConfig(s: NecromanceSave, b: Battle): BossBreakTuning | undefined {
  if (!hasBossBreak(s)) return undefined;
  if (s.progression.jobPilot || (b.jobTrialEncounter && isBossOrElite(b))) return { ...openingBalanceBossBreakDefinition.bossBreak, thresholdMaxHpBps: JOB_PILOT_BREAK_THRESHOLD_BPS };
  const defId = s.story?.encounters[b.encounterId]?.definitionId;
  const tuning = openingEncounterCombatRules(s, defId);
  if (tuning?.bossBreak) return tuning.bossBreak;
  if (b.storyActor) return openingBalanceBossBreakDefinition.bossBreak;
  if (!defId && b.definition.rank === 'ELITE') return openingBalanceBossBreakDefinition.bossBreak;
  return undefined;
}
function breakWeakPointConfig(s: NecromanceSave, b: Battle): BreakWeakPointEdition | undefined {
  if (!bossBreakConfig(s, b)) return undefined;
  if (!hasNecromanceBreakWeakPoint(s.rules.rulesetVersion)) return undefined;
  return openingBalanceForRegionEdition(s.rules.rulesetVersion)?.breakWeakPoint
    ?? breakWeakPointForVersion(s.rules.rulesetVersion);
}
function bossBreakFConfig(s: NecromanceSave, b: Battle): BossBreakFEdition | undefined {
  if (!bossBreakConfig(s, b)) return undefined;
  if (s.progression.jobPilot || b.jobTrialEncounter) return undefined;
  if (!hasNecromanceBossBreakF(s.rules.rulesetVersion)) return undefined;
  return openingBalanceForRegionEdition(s.rules.rulesetVersion)?.bossBreakF
    ?? bossBreakFForVersion(s.rules.rulesetVersion);
}
function bossFrenzyConfig(s: NecromanceSave, b: Battle, breakFCfg: BossBreakFEdition | undefined) {
  if (!breakFCfg) return undefined;
  const defId = s.story?.encounters[b.encounterId]?.definitionId;
  const tuning = openingEncounterCombatRules(s, defId);
  return resolveNecromanceBossFrenzyConfig(
    breakFCfg.frenzy,
    tuning?.frenzy,
    defId ? breakFCfg.bossFrenzy?.[defId] : undefined,
  );
}
export function necromanceBossFrenzyState(s: NecromanceSave) {
  const battle = s.combat;
  if (!battle?.control || battle.phase === 'SETTLED') return undefined;
  return battle.control.bossFrenzy;
}
function activeBossFrenzyStage(s: NecromanceSave, b: Battle) {
  const ctrl = b.control;
  if (!ctrl?.bossFrenzy || ctrl.bossFrenzy.stage <= 0) return undefined;
  const breakFCfg = bossBreakFConfig(s, b);
  const frenzyCfg = bossFrenzyConfig(s, b, breakFCfg);
  return frenzyCfg?.stages[ctrl.bossFrenzy.stage - 1];
}
function updateBossFrenzyOnHeroTurn(s: NecromanceSave, c: Command): boolean {
  const b = s.combat!, ctrl = b.control!;
  const breakFCfg = bossBreakFConfig(s, b);
  const frenzyCfg = bossFrenzyConfig(s, b, breakFCfg);
  if (!frenzyCfg) return false;
  const heroTurn = ctrl.metrics.heroOpportunities;
  const nextStage = necromanceBossFrenzyStage(heroTurn, frenzyCfg);
  const prevStage = ctrl.bossFrenzy?.stage ?? 0;
  const enemy = b.participants.find(p => p.role === 'ENEMY');
  if (nextStage > prevStage) {
    const stageDef = frenzyCfg.stages[nextStage - 1];
    ctrl.bossFrenzy = {
      stage: nextStage,
      maxStage: frenzyCfg.stages.length,
      activatedAtHeroTurn: ctrl.bossFrenzy?.activatedAtHeroTurn ?? heroTurn,
      lastEscalatedAtHeroTurn: heroTurn,
      directAttackPowerBonusBps: stageDef.directAttackPowerBonusBps,
      windupReductionCounts: stageDef.windupReductionCounts,
      ...(stageDef.enemyWaitScaleBps !== undefined ? { enemyWaitScaleBps: stageDef.enemyWaitScaleBps } : {}),
      ...(stageDef.tickDamageBps !== undefined ? { tickDamageBps: stageDef.tickDamageBps } : {}),
      ...(stageDef.breakThresholdScaleBps !== undefined ? { breakThresholdScaleBps: stageDef.breakThresholdScaleBps } : {}),
      ...(stageDef.bindDelayScaleBps !== undefined ? { bindDelayScaleBps: stageDef.bindDelayScaleBps } : {}),
    };
    ctrl.metrics.frenzyMaxStage = nextStage;
    ctrl.metrics.frenzyActivatedAtHeroTurn ??= heroTurn;
    let compressedWaitFrom: number | undefined;
    let compressedWaitTo: number | undefined;
    if (enemy && alive(s, enemy.id)) {
      const remaining = enemy.nextAt - b.count;
      if (remaining > 0) {
        const compressed = necromanceBossFrenzyCompressRemainingWait(remaining, stageDef);
        if (compressed !== remaining) {
          const delta = remaining - compressed;
          enemy.nextAt = b.count + compressed;
          if (ctrl.enemyIntent !== null) {
            ctrl.enemyIntent.resolveAt -= delta;
            if (!ctrl.enemyIntent.broken && ctrl.enemyIntent.initialResolveAt !== undefined && ctrl.enemyIntent.initialResolveAt > b.count) {
              ctrl.enemyIntent.initialResolveAt = b.count + necromanceBossFrenzyCompressRemainingWait(ctrl.enemyIntent.initialResolveAt - b.count, stageDef);
            }
          }
          compressedWaitFrom = remaining;
          compressedWaitTo = compressed;
        }
      }
    }
    emit(s, c, 'BOSS_FRENZY_CHANGED', {
      actorId: enemy?.id ?? null,
      previousStage: prevStage,
      stage: nextStage,
      maxStage: frenzyCfg.stages.length,
      heroTurn,
      directAttackPowerBonusBps: stageDef.directAttackPowerBonusBps,
      windupReductionCounts: stageDef.windupReductionCounts,
      ...(stageDef.enemyWaitScaleBps !== undefined ? { enemyWaitScaleBps: stageDef.enemyWaitScaleBps } : {}),
      ...(stageDef.tickDamageBps !== undefined ? { tickDamageBps: stageDef.tickDamageBps } : {}),
      ...(stageDef.breakThresholdScaleBps !== undefined ? { breakThresholdScaleBps: stageDef.breakThresholdScaleBps } : {}),
      ...(stageDef.bindDelayScaleBps !== undefined ? { bindDelayScaleBps: stageDef.bindDelayScaleBps } : {}),
      ...(compressedWaitFrom !== undefined ? { compressedWaitFrom, compressedWaitTo } : {}),
    });
  }
  const activeStage = ctrl.bossFrenzy?.stage ?? 0;
  if (activeStage > 0) {
    const activeStageDef = frenzyCfg.stages[activeStage - 1];
    if (activeStageDef?.tickDamageBps && activeStageDef.tickDamageBps > 0) {
      const allies = b.participants
        .filter(p => (p.role === 'PROTAGONIST' || p.role === 'UNDEAD') && alive(s, p.id))
        .sort((a, z) => a.tieKey - z.tieKey);
      let totalDamage = 0;
      const targets: Array<{ targetId: string; damage: number; remainingHp: number; dispersed?: boolean }> = [];
      for (const ally of allies) {
        const rawDamage = necromanceBossFrenzyTickDamage(ally.stats.maxHp, activeStageDef);
        if (rawDamage <= 0) continue;
        const r = s.inventory.resourcesByOwner[ally.id];
        const actual = Math.min(r.hp, rawDamage);
        r.hp -= actual;
        totalDamage += actual;
        let dispersed = false;
        if (r.hp === 0 && ally.role === 'UNDEAD') {
          dispersed = true;
          s.actors.undeadById[ally.id].dispersedExpeditionId = s.expedition.id;
          ctrl.metrics.dispersed++;
          if (hasFormRuntime(s)) ctrl.effects = ctrl.effects.filter(e => e.targetId !== ally.id && e.ownerId !== ally.id);
          if (ctrl.pendingDirective?.actorId === ally.id) expireDirective(s, c, 'DISPERSED');
        }
        targets.push({ targetId: ally.id, damage: actual, remainingHp: r.hp, ...(dispersed ? { dispersed: true } : {}) });
      }
      if (totalDamage > 0) {
        ctrl.metrics.frenzyTickDamage = (ctrl.metrics.frenzyTickDamage ?? 0) + totalDamage;
        emit(s, c, 'BOSS_FRENZY_TICK', {
          actorId: enemy?.id ?? null,
          stage: activeStage,
          maxStage: frenzyCfg.stages.length,
          heroTurn,
          tickDamageBps: activeStageDef.tickDamageBps,
          totalDamage,
          targets,
        });
        if (checkEnd(s, c)) return true;
      }
    }
  }
  return false;
}
export function necromanceBreakWeakPointState(s: NecromanceSave) {
  const battle = s.combat;
  if (!battle?.control || battle.phase === 'SETTLED') return undefined;
  return battle.control.breakWeakPoint ?? undefined;
}
export function necromanceOpeningShellState(s: NecromanceSave) {
  const battle = s.combat;
  const definitionId = battle && s.story?.encounters[battle.encounterId]?.definitionId;
  if (!battle?.control || !definitionId || battle.phase === 'SETTLED') return undefined;
  const shell = R.openingShell(s.rules.rulesetVersion, definitionId);
  if (!shell) return undefined;
  return { open: battle.control.enemyIntent !== null, closedReductionBps: shell.closedReductionBps };
}
export const hasTacticalCombat = (s: NecromanceSave) => s.rules.rulesetVersion !== 'NB-ACQUISITION-1.0.0';
export function isFreeSlotLoadout(loadout: Loadout): loadout is FreeSlotLoadout {
  return Boolean(loadout && typeof loadout === 'object' && 'skills' in loadout);
}
export function equippedHeroAbilities(loadout: Loadout): string[] {
  return isFreeSlotLoadout(loadout)
    ? [...loadout.skills]
    : [...loadout.hero, ...[loadout.necromancy, loadout.free].filter((id): id is string => id !== null)];
}
export function learnedHeroAbilities(s: NecromanceSave): string[] {
  return hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)
    ? necromanceLearnedAbilitiesForLevel(s.progression.hero.level, s.rules.rulesetVersion)
    : [...(s.progression.training?.learned ?? [])];
}
export function migrateLoadoutToStage2(loadout: Loadout, heroLevel: number, rulesetVersion?: string): FreeSlotLoadout {
  const ordered = isFreeSlotLoadout(loadout)
    ? loadout.skills
    : [...loadout.hero, loadout.necromancy, loadout.free].filter((id): id is string => id !== null);
  const allowed = new Set(necromanceEquippableAbilitiesForLevel(heroLevel, rulesetVersion));
  const unique = [...new Set(ordered.filter(id => allowed.has(id)))];
  return { skills: unique.slice(0, necromanceSkillSlotLimit(heroLevel)) };
}
export const initialTraining = (rulesetVersion?: string) => ({
  learned: rulesetVersion && hasNecromanceBattleRedesignStage1(rulesetVersion)
    ? ['NRA_HERO_ATTACK', 'NRA_BIND']
    : ['NRA_HERO_ATTACK', 'NRA_HERO_DEFEND', 'NRA_BIND'],
  lessonResults: [] as string[],
  loadout: (rulesetVersion && hasNecromanceBattleRedesignStage2(rulesetVersion)
    ? { skills: [...necromanceSkillRefreshRules.initialEquipped] }
    : { hero: [], necromancy: 'NRA_BIND', free: null }) as Loadout,
});
export const necromanceLessons = { CORE: ['NRA_DOMINION', 'NRA_BINDING', 'NRA_WARD'], HERO: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], RESONANCE: ['NRA_RESONANCE'], WEAPON: ['NRA_WEAPON_APPLICATION'] } as const;
export function trainNecromance(s: NecromanceSave, c: Command, lessonId: string) {
  if (hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) fail('CAPABILITY_UNAVAILABLE');
  member(lessonId, ['CORE', 'HERO', 'RESONANCE', 'WEAPON']);
  if (Math.min(s.progression.hero.level, s.progression.necromancy.level) < C.learnedMinimumLevel) fail('GROWTH_REQUIRED');
  const training = s.progression.training!, resultId = stableId('lesson', s.worldId, lessonId);
  if (training.lessonResults.includes(resultId)) fail('LESSON_ALREADY_LEARNED');
  for (const id of necromanceLessons[lessonId]) { if (!training.learned.includes(id)) { training.learned.push(id); emit(s, c, 'ABILITY_LEARNED', { actorId: s.identity.protagonistId, abilityId: id, sourceResultId: resultId }); } }
  training.lessonResults.push(resultId);
}
export function prepareTactics(s: NecromanceSave, loadout: Loadout, policies: Record<string, string>) {
  exactPolicyMap(s, policies, false);
  const learned = learnedHeroAbilities(s);
  if (hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) {
    exact(loadout, ['skills']);
    const next = loadout as FreeSlotLoadout;
    const limit = necromanceSkillSlotLimit(s.progression.hero.level);
    if (!Array.isArray(next.skills) || next.skills.length > limit) fail('INVALID_LOADOUT');
    if (new Set(next.skills).size !== next.skills.length) fail('DUPLICATE_LOADOUT');
    for (const id of next.skills) {
      if (typeof id !== 'string') fail('INVALID_LOADOUT');
      R.assertAbilityForVersion(s.rules.rulesetVersion, id);
      if (!learned.includes(id)) fail('NOT_LEARNED');
      if (necromanceSkillRefreshRules.alwaysAvailable.includes(id)) fail('INELIGIBLE_LOADOUT');
      const a = resolveNecromanceAbility(id, s.rules.rulesetVersion);
      if (a.user !== 'PROTAGONIST' || a.requiredForm !== 'ANY') fail('INELIGIBLE_LOADOUT');
    }
    s.progression.training!.loadout = { skills: [...next.skills] };
    return;
  }
  exact(loadout, ['hero', 'necromancy', 'free']);
  const legacy = loadout as LegacyLoadout;
  if (!Array.isArray(legacy.hero) || legacy.hero.length > 2) fail('INVALID_LOADOUT');
  const ids = [...legacy.hero, ...[legacy.necromancy, legacy.free].filter((id): id is string => id !== null)];
  if (new Set(ids).size !== ids.length) fail('DUPLICATE_LOADOUT');
  for (const id of ids) { R.assertAbilityForVersion(s.rules.rulesetVersion, id); if (!learned.includes(id)) fail('NOT_LEARNED'); const a = resolveNecromanceAbility(id, s.rules.rulesetVersion);
    if (a.user !== 'PROTAGONIST' || a.requiredForm !== 'ANY' || a.requiredCore && a.requiredCore !== s.progression.core) fail('INELIGIBLE_LOADOUT'); }
  if (legacy.hero.some(id => F.ability(id).source !== 'HERO') || legacy.necromancy && F.ability(legacy.necromancy).source !== 'NECROMANCY' || legacy.free && !['WEAPON', 'HERO', 'NECROMANCY', 'RESONANCE'].includes(F.ability(legacy.free).source)) fail('INVALID_SLOT_SOURCE');
  s.progression.training!.loadout = structuredClone(legacy);
  for (const [id, policy] of Object.entries(policies)) s.actors.undeadById[id].policy = policy as 'ASSAULT' | 'GUARD' | 'DISRUPT';
}
function exactPolicyMap(s: NecromanceSave, policies: Record<string, string>, deployedOnly: boolean) {
  if (!policies || typeof policies !== 'object' || Array.isArray(policies)) fail('INVALID_POLICIES');
  for (const [id, policy] of Object.entries(policies)) { identifier(id); if (!(deployedOnly ? s.ownership.deployedIds : s.ownership.ownedIds).includes(id)) fail('POLICY_NOT_OWNED'); member(policy, ['ASSAULT', 'GUARD', 'DISRUPT']); }
}
export function beginTacticalEncounter(s: NecromanceSave, options?: Extract<Operation, { kind: 'TACTICAL_ENCOUNTER' }>, enemyGuardTuning?: BossGuardTuning) {
  const b = s.combat!, objective = options?.objective ?? 'DEFEAT', hazard = options?.hazard ?? 'NONE';
  member(objective, ['DEFEAT', 'RESCUE']); member(hazard, ['NONE', 'POISON', 'STUN']);
  if (options && typeof options.enemyInitiative !== 'boolean') fail('INVALID_BOOLEAN');
  const usesTactics = hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion);
  b.control = { objective, hazard, pendingDirective: null,
    policies: usesTactics ? {} : Object.fromEntries(s.ownership.deployedIds.map(id => [id, s.actors.undeadById[id].policy])),
    ...(usesTactics ? { tacticBias: 'LIST' } as const : {}),
    enemyIntent: null, ...(enemyGuardTuning ? { enemyGuard: { active: null, nextActionStep: 0 } } : {}),
    interruptImmuneUntil: 0, effects: [], statuses: [], skipActorId: null,
    metrics: { heroDamage: 0, undeadDamage: 0, enemyDamage: 0, prevented: 0, ...(enemyGuardTuning ? { enemyGuardPrevented: 0 } : {}), interrupts: 0, expiredDirectives: 0, heroOpportunities: 0, undeadOpportunities: 0, enemyOpportunities: 0, spSpent: 0, dispersed: 0 } };
  if (objective === 'RESCUE') {
    const stats = F.heroStats(hasAuditedCombat(s) ? s.progression.hero.level : 1, s.inventory.weapon.depth), id = stableId('rescue', b.encounterId);
    const rescueStats18 = hasEquipmentStats(s) ? {
      ...emptyStats18(),
      maxHp: stats.maxHp,
      pdef: stats.def,
      mdef: stats.def,
      agi: stats.agi,
      dex: stats.dex,
      poise: 10,
    } : undefined;
    b.participants.push({ id, role: 'RESCUE', tieKey: b.participants.length, nextAt: 0, opportunitySeq: 0, stats, ...(rescueStats18 ? { stats18: rescueStats18 } : {}), guardPower: 0, guardUntilSeq: 0 });
    s.inventory.resourcesByOwner[id] = { hp: stats.maxHp, sp: 0 };
  }
  if (options?.enemyInitiative) for (const p of b.participants) if (p.role !== 'ENEMY' && p.role !== 'RESCUE') p.nextAt = R.wait(F.ability(p.role === 'PROTAGONIST' ? 'NRA_HERO_ATTACK' : 'NRA_UNDEAD_ATTACK').nextWait, p.stats.agi);
}
function advanceBossBreakGauge(
  s: NecromanceSave,
  c: Command,
  actor: Participant,
  enemy: Participant,
  abilityId: string,
  amount: number,
) {
  const ctrl = s.combat!.control!;
  const intent = ctrl.enemyIntent;
  if (!intent || intent.broken || intent.breakThreshold === undefined || amount <= 0) return;
  const previous = intent.breakGauge ?? 0;
  const threshold = intent.breakThreshold;
  const next = Math.min(threshold, previous + amount);
  intent.breakGauge = next;
  if (next >= threshold) {
    intent.broken = true;
    if (NECROMANCE_EXECUTION_REGISTRY[s.rules.rulesetVersion]?.includes('FIRST_ENCOUNTER_BREAK')) {
      s.progression.firstBreakSucceeded = true;
    }
    ctrl.metrics.interrupts++;
    const wr = wedgeRedesignForVersion(s.rules.rulesetVersion);
    let skipRestoredFrom: number | undefined;
    let skipRestoredTo: number | undefined;
    if (wr?.restoreSkipResolveAtOnBreak && intent.initialResolveAt !== undefined) {
      const restored = Math.max(s.combat!.count, Math.min(enemy.nextAt, intent.initialResolveAt));
      if (restored < enemy.nextAt) {
        skipRestoredFrom = enemy.nextAt;
        skipRestoredTo = restored;
        enemy.nextAt = restored;
        intent.resolveAt = restored;
      }
    }
    if (intent.omenId) {
      ctrl.effects = ctrl.effects.filter(e => e.boundOmenId !== intent.omenId);
    }
    const weakPointCfg = breakWeakPointConfig(s, s.combat!);
    const weakPointOpened = Boolean(weakPointCfg && weakPointCfg.damageBonusBps > 0);
    if (weakPointOpened) {
      ctrl.breakWeakPoint = {
        targetId: enemy.id,
        damageBonusBps: weakPointCfg!.damageBonusBps,
        sourceActorId: actor.id,
        sourceCommandId: c.commandId,
      };
    }
    emit(s, c, 'BOSS_INTENT_BROKEN', {
      actorId: enemy.id,
      sourceActorId: actor.id,
      abilityId,
      intentKind: intent.kind,
      breakGauge: next,
      breakThreshold: threshold,
      ...(weakPointOpened ? { weakPointDamageBonusBps: weakPointCfg!.damageBonusBps } : {}),
      ...(skipRestoredFrom !== undefined ? { skipRestoredFrom, skipRestoredTo } : {}),
    });
  }
}
function alive(s: NecromanceSave, id: string) { return (s.inventory.resourcesByOwner[id]?.hp ?? 0) > 0; }

export function evaluateNecromanceCombatDisruption(
  s: NecromanceSave,
  actorId: string,
  abilityId: string,
  targetId: string,
) {
  const wr = wedgeRedesignForVersion(s.rules.rulesetVersion);
  const b = s.combat, ctrl = b?.control;
  if (!wr || !b || !ctrl) return null;
  const actor = b.participants.find(p => p.id === actorId);
  const target = b.participants.find(p => p.id === targetId);
  if (!actor || !target || target.role !== 'ENEMY') return null;
  const ability = resolveNecromanceAbility(abilityId, s.rules.rulesetVersion);
  if (ability.effect !== 'BIND' && ability.effect !== 'INTERRUPT') return null;
  const jobSkillSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, abilityId);
  const isEclipseWedge = abilityId === 'NRA_DEMON_JOB_ECLIPSE_WEDGE';
  const jobBindOverride = !isEclipseWedge && jobSkillSpec?.effect === 'BIND' && jobSkillSpec.delayCounts !== undefined
    ? {
        maxDelayWindupRatioBps: jobSkillSpec.delayWindupRatioBps ?? wr.eclipseWedge.maxDelayWindupRatioBps,
        maxDelayCounts: jobSkillSpec.delayCounts,
        gaugeRatioBps: jobSkillSpec.breakBonusBps ?? 0,
      }
    : undefined;
  const breakCfg = bossBreakConfig(s, b);
  if (!breakCfg && !isEclipseWedge && !jobBindOverride) return null;
  const equipActive = hasEquipmentStats(s) && Boolean(actor.stats18);
  const interruptDex = equipActive ? actor.stats18!.dex : abilityId === 'NRA_COUNTER_ORDER' ? actor.stats.dex : 0;
  const actorDex = equipActive ? actor.stats18!.dex : actor.stats.dex;
  const u = s.actors.undeadById[actor.id];
  const oneUseSupport = ctrl.effects.find(e => e.kind === 'SUPPORT' && e.consumable && e.targetId === actor.id);
  const speciesAction = Boolean(u && abilityId === F.species(u.origin.speciesId).abilityId);
  const supportBonus = speciesAction ? (oneUseSupport?.power ?? 0) : 0;
  const intent = ctrl.enemyIntent;
  const omenId = intent ? (intent.omenId ?? stableId('omen_fallback', b.encounterId, intent.resolveAt)) : null;
  const usedOmenDisruptions = omenId && ctrl.form?.omenDelayCounts ? (ctrl.form.omenDelayCounts[omenId] ?? 0) : 0;
  return evaluateNecromanceOmenDisruption({
    abilityId,
    effect: ability.effect,
    potencyBps: ability.potencyBps,
    delayPowerBps: ability.delayPowerBps,
    gaugePowerBps: ability.gaugePowerBps,
    isEclipseWedge,
    ...(jobBindOverride ? { jobBindOverride } : {}),
    ...(jobSkillSpec?.nonOmenDamage ? { nonOmenDamage: true } : {}),
    count: b.count,
    interruptImmuneUntil: ctrl.interruptImmuneUntil,
    targetNextAt: target.nextAt,
    interruptDex,
    actorDex,
    targetPoise: target.stats18?.poise ?? 20,
    supportBonus,
    hasBossBreak: Boolean(breakCfg),
    bindDelayBaseCounts: breakCfg?.bindDelayBaseCounts,
    bindGaugeRatioBps: breakCfg?.bindGaugeRatioBps,
    bindGaugeDexScaleBps: breakCfg?.bindGaugeDexScaleBps,
    firstEncounterSpecial: breakCfg?.firstEncounterSpecial,
    frenzyStage: activeBossFrenzyStage(s, b),
    intent,
    usedOmenDisruptions,
    wedgeRedesign: wr,
  });
}

export function abilityUnavailable(s: NecromanceSave, actorId: string, abilityId: string, targetId: string, checkCost = true, formOverride = false, candidate = openingBalanceCandidateFor(s), checkDisruption = checkCost): string | null {
  const b = s.combat!, p = b.participants.find(p => p.id === actorId), target = b.participants.find(p => p.id === targetId);
  if (!p || !alive(s, actorId) || p.role === 'RESCUE' || p.role === 'ENEMY') return 'INELIGIBLE_USER';
  if (hasBattleRedesignStage1(s) && abilityId === 'NRA_HERO_DEFEND') return 'NOT_LEARNED';
  R.assertAbilityForVersion(s.rules.rulesetVersion, abilityId);
  const resolvedAbility = resolveNecromanceAbility(abilityId, s.rules.rulesetVersion);
  const a = { ...resolvedAbility, ...openingBalanceBreakOverride(abilityId, candidate) };
  const jobSkillSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, abilityId);
  if (p.role === 'PROTAGONIST') {
    if (a.user !== 'PROTAGONIST') return 'INELIGIBLE_USER';
    if (jobSkillSpec) {
      if (!hasFormInterruptRuntime(s)) return 'CAPABILITY_UNAVAILABLE';
      if (s.progression.formLearning === null) return 'NOT_LEARNED';
      if (!s.progression.jobs || s.progression.jobs.current !== jobSkillSpec.jobId) return 'WRONG_JOB';
      if (!formOverride && !formAllowsDemon(s, 'NONE')) return 'FORM_REQUIRED';
    } else {
      const tr = s.progression.training!;
      const stage2 = hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion);
      const demon = a.source === 'DEMON_FORM' && hasFormRuntime(s) && s.progression.formLearning !== null;
      if (!demon && !learnedHeroAbilities(s).includes(abilityId)) return 'NOT_LEARNED';
      const basics = stage2 ? necromanceSkillRefreshRules.alwaysAvailable : ['NRA_HERO_ATTACK', ...(hasBattleRedesignStage1(s) ? [] : ['NRA_HERO_DEFEND'])];
      if (!demon && !basics.includes(abilityId) && !equippedHeroAbilities(tr.loadout).includes(abilityId)) return 'NOT_EQUIPPED';
      if (!stage2 && a.requiredCore && a.requiredCore !== s.progression.core) return 'WRONG_CORE';
      if (a.requiredForm === 'ACTIVE' && !formOverride && !formAllowsDemon(s, 'NONE')) return 'FORM_REQUIRED';
    }
  } else {
    const u = s.actors.undeadById[actorId]; if (!u || !['NRA_UNDEAD_ATTACK', 'NRA_UNDEAD_GUARD', F.species(u.origin.speciesId).abilityId].includes(abilityId)) return 'SPECIES_ABILITY_REQUIRED';
  }
  if (checkCost && s.inventory.resourcesByOwner[actorId].sp < a.spCost) return 'INSUFFICIENT_OWN_SP';
  if (!target || !alive(s, targetId)) return 'TARGET_UNAVAILABLE';
  const effectiveTarget = necromanceEffectiveAbilityTarget(a, s.rules.rulesetVersion);
  if (effectiveTarget === 'SELF' && targetId !== actorId || effectiveTarget === 'ENEMY' && target.role !== 'ENEMY' || effectiveTarget === 'ALLY' && target.role === 'ENEMY' || effectiveTarget === 'DEPLOYED_UNDEAD' && target.role !== 'UNDEAD') return 'INVALID_TARGET';
  if (checkDisruption && hasWedgeRedesign(s) && target.role === 'ENEMY' && (a.effect === 'BIND' || a.effect === 'INTERRUPT')) {
    const disruption = evaluateNecromanceCombatDisruption(s, actorId, abilityId, targetId);
    if (disruption && !disruption.allowed) return disruption.blockedReason ?? 'DISRUPTION_NO_EFFECT';
  }
  if (jobSkillSpec?.effect === 'GUARD' && (jobSkillSpec.omenWardReductionBps ?? 0) > 0) {
    const intent = b.control?.enemyIntent;
    if (intent && !intent.broken) {
      const omenId = intent.omenId ?? stableId('omen_fallback', b.encounterId, intent.resolveAt);
      const castKey = jobSkillSpec.partyWideWard ? 'PARTY' : targetId;
      if (b.control?.form?.aegisOmenCasts?.[omenId]?.includes(castKey)) {
        return 'OMEN_AEGIS_ALREADY_CAST';
      }
    }
  }
  return null;
}

export function isNecromanceOathLinkActive(s: NecromanceSave): boolean {
  const b = s.combat, ctrl = b?.control;
  if (!b || !ctrl) return false;
  const hasAliveUndead = b.participants.some(p => p.role === 'UNDEAD' && alive(s, p.id));
  if (!hasAliveUndead) return false;
  return ctrl.metrics.undeadOpportunities > 0 || Boolean(ctrl.enemyIntent && !ctrl.enemyIntent.broken);
}

const MAGIC_NON_JOB_ABILITIES = new Set([
  'NRA_RESONANCE', 'NRA_BIND', 'NRA_DOMINION', 'NRA_BINDING', 'NRA_WARD',
  'NRA_DISRUPT', 'NRA_DEMON_SUPPORT', 'NRA_COUNTER_ORDER', 'NRA_TRIUMPH_ORDER',
]);

export function isNecromanceAbilityMagic(abilityId: string, rulesetVersion?: string): boolean {
  const jobSkillSpec = rulesetVersion ? necromanceDemonFormJobSkillSpec(rulesetVersion, abilityId) : undefined;
  return jobSkillSpec ? jobSkillSpec.damageKind === 'MAGIC' : MAGIC_NON_JOB_ABILITIES.has(abilityId);
}

export function estimateNecromanceHeroNextNextTurnAt(s: NecromanceSave, castAbilityId: string): number {
  const b = s.combat!, ctrl = b.control!;
  const hero = b.participants.find(p => p.id === s.identity.protagonistId)!;
  const castWait = R.wait(resolveNecromanceAbility(castAbilityId, s.rules.rulesetVersion).nextWait, hero.stats.agi);
  const pendingInterrupt = ctrl.form?.pendingInterrupt;
  const baseCount = pendingInterrupt ? Math.max(b.count, pendingInterrupt.originalHeroNextAt) : b.count;
  const heroNext1 = baseCount + castWait;
  return heroNext1 + R.wait(F.ability('NRA_HERO_ATTACK').nextWait, hero.stats.agi);
}

export function estimateNecromanceAbilityExpectedDamage(
  s: NecromanceSave,
  actorId: string,
  abilityId: string,
  targetId: string,
  extraAttackBonusBps = 0,
): number {
  const b = s.combat, ctrl = b?.control;
  if (!b || !ctrl) return 0;
  const actor = b.participants.find(p => p.id === actorId);
  const target = b.participants.find(p => p.id === targetId);
  if (!actor || !target || !alive(s, actorId) || !alive(s, targetId)) return 0;
  const u = s.actors.undeadById[actor.id];
  const jobSkillSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, abilityId);
  const rules = openingBalanceAbilityRules(abilityId, openingBalanceCandidateFor(s));
  const a = jobSkillSpec
    ? calculateNecromanceAbilityForVersion(abilityId, s.progression, s.inventory.weapon.depth, s.rules.rulesetVersion)
    : rules.calculateAbility(abilityId, s.progression, s.inventory.weapon.depth,
        u ? { speciesId: u.origin.speciesId, level: u.growth.level } : undefined);
  const nonOmenDamageCast = a.effect === 'BIND' && Boolean(jobSkillSpec?.nonOmenDamage) &&
    !(ctrl.enemyIntent && !ctrl.enemyIntent.broken);
  if (a.effect !== 'DAMAGE' && !nonOmenDamageCast) return 0;
  const isMagic = isNecromanceAbilityMagic(abilityId, s.rules.rulesetVersion);
  const equipActive = hasEquipmentStats(s) && Boolean(actor.stats18);
  const oneUseSupport = ctrl.effects.find(e => e.kind === 'SUPPORT' && e.consumable && e.targetId === actor.id);
  const speciesAction = Boolean(u && abilityId === F.species(u.origin.speciesId).abilityId);
  const supportBonus = speciesAction ? (oneUseSupport?.power ?? 0) : 0;
  const support = ctrl.effects
    .filter(e => e.kind === 'SUPPORT' && !e.consumable && !e.consumeOnAttack && e.targetId === actor.id)
    .reduce((best, e) => Math.max(best, e.power), 0);
  const decreeEffect = u
    ? ctrl.effects.find(e => e.kind === 'SUPPORT' && e.consumeOnAttack && e.attackBonusBps && e.targetId === actor.id)
    : undefined;
  const followUpEffect = (actor.role === 'PROTAGONIST' || actor.role === 'UNDEAD') && ctrl.demonJobFollowUp && ctrl.demonJobFollowUp.targetId === targetId
    ? ctrl.demonJobFollowUp : null;
  const basePower = equipActive
    ? Math.floor((isMagic ? actor.stats18!.matk : actor.stats18!.patk) * a.potencyBps / 10000)
    : a.rawPower;
  let attackPower = basePower + support + supportBonus;
  const totalDecreeBps = (decreeEffect?.attackBonusBps ?? 0) + extraAttackBonusBps;
  if (totalDecreeBps > 0) {
    attackPower = Math.floor(attackPower * (10000 + totalDecreeBps) / 10000);
  }
  if (followUpEffect) {
    attackPower = Math.floor(attackPower * (10000 + followUpEffect.bonusBps) / 10000);
  }
  if (
    jobSkillSpec?.brokenTargetBonusBps &&
    target.role === 'ENEMY' &&
    (ctrl.enemyIntent?.broken || ctrl.breakWeakPoint?.targetId === targetId)
  ) {
    attackPower = Math.floor(attackPower * (10000 + jobSkillSpec.brokenTargetBonusBps) / 10000);
  }
  if (jobSkillSpec?.oathLinkBonusBps && isNecromanceOathLinkActive(s)) {
    attackPower = Math.floor(attackPower * (10000 + jobSkillSpec.oathLinkBonusBps) / 10000);
  }
  const def = equipActive && target.stats18
    ? (isMagic ? target.stats18.mdef : target.stats18.pdef)
    : target.stats.def;
  const midRoll = Math.floor((T.damageMinBps + T.damageMaxBps) / 2);
  let rawExpected: number;
  if (equipActive && actor.stats18 && actor.role !== 'ENEMY' && actor.stats18.critRateBps > 0) {
    const totalRolls = T.damageMaxBps - T.damageMinBps + 1;
    const critRolls = Math.max(0, Math.min(totalRolls, Math.ceil(actor.stats18.critRateBps / 10)));
    const nonCritDmg = R.damage(attackPower, def, midRoll);
    const critPower = Math.floor(attackPower * actor.stats18.critMultBps / 10000);
    const critDef = Math.floor(def * 0.75);
    const critDmg = R.damage(critPower, critDef, midRoll);
    rawExpected = (nonCritDmg * (totalRolls - critRolls) + critDmg * critRolls) / totalRolls;
  } else {
    rawExpected = R.damage(attackPower, def, midRoll);
  }
  const shell = target.role === 'ENEMY' ? necromanceOpeningShellState(s) : undefined;
  let expected = shell && !shell.open
    ? Math.max(1, Math.floor(rawExpected * (10000 - shell.closedReductionBps) / 10000))
    : rawExpected;
  const actionAt = actor.id === s.identity.protagonistId ? b.count : actor.nextAt;
  if (target.role === 'ENEMY' && ctrl.enemyGuard?.active && ctrl.enemyGuard.active.expiresAtCount > actionAt) {
    expected = Math.max(1, Math.floor(expected * (10000 - ctrl.enemyGuard.active.reductionBps) / 10000));
  }
  return expected;
}
export function predictNecromanceAutonomy(s: NecromanceSave, actorId: string) {
  const b = s.combat; if (!b?.control) fail('TACTICAL_COMBAT_REQUIRED');
  const u = s.actors.undeadById[actorId]; if (!u || !s.ownership.deployedIds.includes(actorId) || !alive(s, actorId)) fail('INELIGIBLE_USER');
  const ability = F.ability(F.species(u.origin.speciesId).abilityId), enemyId = b.participants.find(p => p.role === 'ENEMY')!.id;
  const actor = b.participants.find(p => p.id === actorId)!;
  if (hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) {
    const openingPreparation = hasNecromanceOpeningPreparation(s.rules.rulesetVersion);
    const preset = openingPreparation ? u.openingTacticPreset : undefined;
    const usesPreset = preset === 'AGGRESSIVE' || preset === 'SAVE_SP';
    const rows = (usesPreset ? undefined : u.tactics) ?? necromanceTacticPreset(ability.id);
    const sp = s.inventory.resourcesByOwner[actorId].sp;
    let skippedForSp = false;
    let savingSp = false;
    const bias = b.control.tacticBias ?? 'LIST';
    const preferred = (abilityId: string) => necromanceTacticOption(abilityId)?.group === bias;
    const ordered = bias === 'LIST' ? rows : [
      ...rows.filter(row => preferred(row.abilityId)), ...rows.filter(row => !preferred(row.abilityId)),
    ];
    const allies = b.participants.filter(p => (p.role === 'PROTAGONIST' || p.role === 'UNDEAD') && alive(s, p.id));
    const hp = (p: Participant) => s.inventory.resourcesByOwner[p.id].hp;
    const half = (p: Participant) => hp(p) * 2 <= p.stats.maxHp;
    const weakest = allies.filter(half).sort((a, b) =>
      hp(a) * b.stats.maxHp - hp(b) * a.stats.maxHp || a.tieKey - b.tieKey)[0];
    const intent = b.control.enemyIntent;
    const bossBreak = hasBossBreak(s);
    const activeIntent = bossBreak ? (intent && !intent.broken ? intent : null) : intent;
    for (const row of ordered) {
      const rowAbility = F.ability(row.abilityId);
      const effectiveTarget = necromanceEffectiveAbilityTarget(rowAbility, s.rules.rulesetVersion);
      const target = effectiveTarget === 'ENEMY' ? enemyId
        : row.abilityId === 'NRA_UNDEAD_GUARD' ? actorId
        : ability.target === 'ALLY' ? s.identity.protagonistId : enemyId;
      const targetedAlly = activeIntent ? allies.find(p => p.id === activeIntent.targetId) : undefined;
      const targets = {
        ALWAYS: target,
        INTENT: activeIntent ? enemyId : null,
        ALLY_TARGETED: targetedAlly ? (effectiveTarget === 'ENEMY' ? enemyId : targetedAlly.id) : null,
        ALLY_HALF_HP: weakest ? (effectiveTarget === 'ENEMY' ? enemyId : weakest.id) : null,
        SELF_HALF_HP: half(actor) ? (effectiveTarget === 'ENEMY' ? enemyId : actorId) : null,
      };
      const targetId = targets[row.condition];
      if (!targetId || abilityUnavailable(s, actorId, row.abilityId, targetId, false, false, undefined, true)) continue;
      if (sp < rowAbility.spCost) {
        skippedForSp = true;
        continue;
      }
      if (preset === 'SAVE_SP' && sp - rowAbility.spCost < rowAbility.spCost * necromanceOpeningPreparationRules.reservedUses) {
        savingSp = true;
        continue;
      }
      const reason = preset === 'AGGRESSIVE' ? 'TACTIC_AGGRESSIVE' : preset === 'SAVE_SP' ? 'TACTIC_SP_AVAILABLE' : 'TACTIC_LIST';
      return { abilityId: row.abilityId, targetId, reason, fallbackReason: null };
    }
    const reason = savingSp ? 'TACTIC_SAVE_SP' : openingPreparation && skippedForSp ? 'TACTIC_INSUFFICIENT_SP' : 'LEGAL_BASIC_ATTACK';
    return { abilityId: 'NRA_UNDEAD_ATTACK', targetId: enemyId, reason, fallbackReason: null };
  }
  const guardWindow = !hasEquipmentStats(s) || (b.control.enemyIntent !== null && b.count + R.wait(F.ability('NRA_UNDEAD_ATTACK').nextWait, actor.stats.agi) >= b.control.enemyIntent.resolveAt);
  const intentTargetId = guardWindow ? (b.control.enemyIntent?.targetId ?? null) : null;
  return chooseNecromanceAutonomy({ actorId, speciesAbility: ability.id, policy: b.control.policies[actorId], sp: s.inventory.resourcesByOwner[actorId].sp,
    abilityCost: ability.spCost, enemyId, intentTargetId,
    interruptible: b.control.enemyIntent !== null && b.count >= b.control.interruptImmuneUntil,
    targetAlreadyGuarded: b.control.effects.some(e => e.kind === 'GUARD' && e.targetId === b.control!.enemyIntent?.targetId) });
}
export function predictNecromanceUndeadAction(s: NecromanceSave, actorId: string) {
  const reserved = s.combat!.control!.pendingDirective;
  if (reserved?.actorId === actorId) {
    const reason = abilityUnavailable(s, actorId, reserved.abilityId, reserved.targetId);
    if (!reason) return { abilityId: reserved.abilityId, targetId: reserved.targetId, reason: 'RESERVATION', fallbackReason: null };
    return { ...predictNecromanceAutonomy(s, actorId), fallbackReason: reason };
  }
  return predictNecromanceAutonomy(s, actorId);
}
export function canReleaseNecromanceBinding(s: NecromanceSave, abilityId: string, targetId: string) {
  const b = s.combat, binding = b?.control?.binding;
  return Boolean(abilityId === 'NRA_DEMON_STRIKE' && b && binding && binding.targetId === targetId &&
    binding.ownerId === s.identity.protagonistId && binding.expiresAtCount > b.count);
}
export function resolveTacticalInput(s: NecromanceSave, c: Command, abilityId: string, targetId: string, directive: Directive | 'CANCEL' | null, policyChanges: Record<string, string>, formMode = 'NONE', strikeBinding = 'KEEP') {
  const b = s.combat!, ctrl = b.control!, hero = s.identity.protagonistId;
  if (b.phase !== 'WAITING_INPUT' || b.activeId !== hero || ctrl.skipActorId === hero) fail('NOT_HERO_TURN');
  member(strikeBinding, ['KEEP', 'RELEASE']);
  if (strikeBinding === 'RELEASE' && !canReleaseNecromanceBinding(s, abilityId, targetId)) fail('BINDING_REQUIRED');
  const reason = abilityUnavailable(s, hero, abilityId, targetId, true, formAllowsDemon(s, formMode)); if (reason) fail(reason);
  exactPolicyMap(s, policyChanges, true);
  if (directive !== null && directive !== 'CANCEL') {
    exact(directive, ['actorId', 'abilityId', 'targetId']); for (const id of Object.values(directive)) identifier(id);
    if (!s.ownership.deployedIds.includes(directive.actorId) && !(hasBattleRedesignStage1(s) && directive.actorId === hero)) fail('DIRECTIVE_NOT_DEPLOYED');
    const reason = abilityUnavailable(s, directive.actorId, directive.abilityId, directive.targetId, false); if (reason) fail(reason);
  }
  applyFormModifier(s, c, formMode, abilityId);
  if (!hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)) {
    for (const [id, value] of Object.entries(policyChanges)) ctrl.policies[id] = value as 'ASSAULT' | 'GUARD' | 'DISRUPT';
  }
  if (directive === 'CANCEL') expireDirective(s, c, 'CANCELLED');
  else if (directive) {
    if (ctrl.pendingDirective) expireDirective(s, c, 'REPLACED');
    ctrl.pendingDirective = { ...directive, sourceCommandId: c.commandId };
  }
  executeFriendly(s, c, b.participants.find(p => p.id === hero)!, abilityId, targetId, 'PLAYER', null, strikeBinding);
}
export function resolveFormActivate(s: NecromanceSave, c: Command, windowId: string) {
  applyFormActivate(s, c, windowId);
}
export function resolveFormPass(s: NecromanceSave, c: Command, windowId: string) {
  applyFormPass(s, c, windowId);
  selectTacticalNext(s, c);
}
export function advanceTactical(s: NecromanceSave, c: Command) {
  const b = s.combat!, ctrl = b.control!;
  if (b.phase === 'FORM_WINDOW') fail('FORM_WINDOW_PENDING');
  if (b.phase !== 'AUTO_PENDING' || !b.activeId) fail('NOT_AUTOMATIC_TURN');
  const actor = b.participants.find(p => p.id === b.activeId)!;
  if (ctrl.skipActorId === actor.id) {
    ctrl.skipActorId = null;
    if (ctrl.pendingDirective?.actorId === actor.id) expireDirective(s, c, 'OPPORTUNITY_SKIPPED');
    emit(s, c, 'ACTION_RESOLVED', { actorId: actor.id, abilityId: 'SKIP', opportunitySeq: actor.opportunitySeq, effective: false });
    ctrl.effects = ctrl.effects.filter(e => !(e.consumable && e.targetId === actor.id));
    endOpportunity(s, c, actor, T.enemyWait, true); return;
  }
  if (actor.role === 'ENEMY') {
    const heroId = s.identity.protagonistId;
    if (hasBattleRedesignStage1(s) && ctrl.pendingDirective?.actorId === heroId) {
      const reserved = ctrl.pendingDirective;
      ctrl.pendingDirective = null;
      const hero = b.participants.find(p => p.id === heroId);
      const reason = hero ? abilityUnavailable(s, heroId, reserved.abilityId, reserved.targetId, true, false) : 'INELIGIBLE_USER';
      if (reason || !hero) {
        emit(s, c, 'DIRECTIVE_EXPIRED', { ...reserved, reason: reason ?? 'INELIGIBLE_USER' });
        ctrl.metrics.expiredDirectives++;
      } else {
        executeFriendly(s, c, hero, reserved.abilityId, reserved.targetId, 'INTERRUPT_RESERVATION', null, 'KEEP', false);
        if (b.outcome !== null || checkEnd(s, c)) return;
        if (actor.nextAt > b.count) { selectTacticalNext(s, c); return; }
      }
    }
    executeEnemy(s, c, actor); return;
  }
  const decision = predictNecromanceUndeadAction(s, actor.id);
  if (ctrl.pendingDirective?.actorId === actor.id) {
    ctrl.pendingDirective = null;
    if (decision.fallbackReason) ctrl.metrics.expiredDirectives++;
  }
  executeFriendly(s, c, actor, decision.abilityId, decision.targetId, decision.reason, decision.fallbackReason);
}
function expireDirective(s: NecromanceSave, c: Command, reason: string) {
  const ctrl = s.combat!.control!;
  if (ctrl.pendingDirective) { emit(s, c, 'DIRECTIVE_EXPIRED', { ...ctrl.pendingDirective, reason }); ctrl.metrics.expiredDirectives++; ctrl.pendingDirective = null; }
}
function applyJobUndeadAttackBoost(
  s: NecromanceSave,
  c: Command,
  actor: Participant,
  abilityId: string,
  jobSkillSpec: DemonFormJobSkillEntry,
  primaryTargetId: string | null,
  bonusBps: number,
  maxTargets: number,
  alwaysRecordTargets = false,
): { effective: boolean; targetIds: string[] } {
  const b = s.combat!, ctrl = b.control!;
  const noRefresh = jobSkillSpec.noRefreshOnRecast === true;
  const recipients: string[] = primaryTargetId ? [primaryTargetId] : [];
  const remainingSlots = Math.max(0, maxTargets - recipients.length);
  if (remainingSlots > 0) {
    const heroNextNextAt = estimateNecromanceHeroNextNextTurnAt(s, abilityId);
    const enemy = b.participants.find(p => p.role === 'ENEMY' && alive(s, p.id));
    const extras = b.participants
      .filter(p =>
        p.role === 'UNDEAD' &&
        !recipients.includes(p.id) &&
        alive(s, p.id) &&
        !ctrl.effects.some(e => e.kind === 'SUPPORT' && e.consumeOnAttack && e.targetId === p.id),
      )
      .map(p => {
        const stunned = ctrl.skipActorId === p.id || ctrl.statuses.some(st => st.kind === 'STUN' && st.targetId === p.id && st.remainingOpportunities > 0);
        const pred = stunned ? null : predictNecromanceUndeadAction(s, p.id);
        const predAbility = pred ? F.ability(pred.abilityId) : null;
        const isEffectiveAttack = Boolean(pred && predAbility?.effect === 'DAMAGE' && enemy);
        const beforeHeroNextNext = isEffectiveAttack && p.nextAt < heroNextNextAt;
        const deltaDmg = isEffectiveAttack && enemy
          ? Math.max(0,
            estimateNecromanceAbilityExpectedDamage(s, p.id, pred!.abilityId, enemy.id, bonusBps) -
            estimateNecromanceAbilityExpectedDamage(s, p.id, pred!.abilityId, enemy.id, 0))
          : 0;
        return { p, beforeHeroNextNext, isEffectiveAttack, deltaDmg };
      })
      .sort((a, z) =>
        Number(z.beforeHeroNextNext) - Number(a.beforeHeroNextNext) ||
        Number(z.isEffectiveAttack) - Number(a.isEffectiveAttack) ||
        z.deltaDmg - a.deltaDmg ||
        a.p.nextAt - z.p.nextAt ||
        a.p.tieKey - z.p.tieKey,
      );
    for (const extra of extras.slice(0, remainingSlots)) {
      recipients.push(extra.p.id);
    }
  }
  let effective = false;
  const targetIds: string[] = [];
  for (const recipient of recipients) {
    const existing = ctrl.effects.find(e => e.kind === 'SUPPORT' && e.consumeOnAttack && e.targetId === recipient);
    if (existing && noRefresh) {
      // Re-applying on an already-boosted undead neither stacks nor extends its expiration deadline.
      continue;
    }
    if (existing) {
      ctrl.effects = ctrl.effects.filter(e => e.id !== existing.id);
    }
    ctrl.effects.push({
      id: stableId('effect', c.commandId, actor.id, recipient),
      kind: 'SUPPORT',
      targetId: recipient,
      ownerId: actor.id,
      sourceActionId: c.commandId,
      sourceAbilityId: abilityId,
      power: 0,
      attackBonusBps: bonusBps,
      consumeOnAttack: true,
      expiresAtOpportunity: actor.opportunitySeq + Math.max(1, jobSkillSpec.durationOpportunities),
      scope: 'SKILL_DEADLINE',
    });
    if (alwaysRecordTargets || noRefresh || maxTargets > 1) targetIds.push(recipient);
    effective = true;
  }
  return { effective, targetIds };
}

function executeFriendly(s: NecromanceSave, c: Command, actor: Participant, abilityId: string, targetId: string, reason: string, fallbackReason: string | null, strikeBinding = 'KEEP', advanceTurn = true) {
  const b = s.combat!, ctrl = b.control!, target = b.participants.find(p => p.id === targetId)!;
  const u = s.actors.undeadById[actor.id];
  const jobSkillSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, abilityId);
  const rules = openingBalanceAbilityRules(abilityId, openingBalanceCandidateFor(s));
  const a = jobSkillSpec
    ? calculateNecromanceAbilityForVersion(abilityId, s.progression, s.inventory.weapon.depth, s.rules.rulesetVersion)
    : rules.calculateAbility(abilityId, s.progression, s.inventory.weapon.depth,
        u ? { speciesId: u.origin.speciesId, level: u.growth.level } : undefined);
  registerFormSource(s, c, actor, abilityId);
  const oneUseSupport = ctrl.effects.find(e => e.kind === 'SUPPORT' && e.consumable && e.targetId === actor.id);
  const speciesAction = u && abilityId === F.species(u.origin.speciesId).abilityId;
  const supportBonus = speciesAction ? oneUseSupport?.power ?? 0 : 0;
  const resource = s.inventory.resourcesByOwner[actor.id]; resource.sp -= a.spCost; ctrl.metrics.spSpent += a.spCost;
  const isMagic = isNecromanceAbilityMagic(abilityId, s.rules.rulesetVersion);
  const equipActive = hasEquipmentStats(s) && Boolean(actor.stats18);
  // A break weak-point window lasts for strictly the next ally action (consumed whether the ally attacks or guards/supports).
  const pendingWeakPoint = ctrl.breakWeakPoint ?? null;
  if (pendingWeakPoint) ctrl.breakWeakPoint = null;
  let effective = false, damage = 0, weakPointTriggeredBps = 0, brokenBonusTriggeredBps = 0, oathLinkTriggered = false, healed = 0, overhealed = 0, aegisOmenBound = false, aegisOmenReductionBps = 0, delayApplied = 0, gaugeApplied = 0, nonOmenDelayApplied = 0, delayCapped = false, disruptionConsumed = false, frenzyDelayBlocked = false, riftFollowUpGranted = false, followUpTriggeredBps = 0, decreeTriggeredBps = 0, decreeTargetIds: string[] = [];
  if (a.effect === 'DAMAGE') {
    const support = ctrl.effects.filter(e => e.kind === 'SUPPORT' && !e.consumable && !e.consumeOnAttack && e.targetId === actor.id).reduce((best, e) => Math.max(best, e.power), 0);
    const decreeEffect = u ? ctrl.effects.find(e => e.kind === 'SUPPORT' && e.consumeOnAttack && e.attackBonusBps && e.targetId === actor.id) : undefined;
    const followUpEffect = (actor.role === 'PROTAGONIST' || actor.role === 'UNDEAD') && ctrl.demonJobFollowUp && ctrl.demonJobFollowUp.targetId === targetId
      ? ctrl.demonJobFollowUp : null;
    const released = strikeBinding === 'RELEASE';
    if (released) ctrl.binding = null;
    const basePower = equipActive
      ? Math.floor((isMagic ? actor.stats18!.matk : actor.stats18!.patk) * a.potencyBps / 10000)
      : a.rawPower;
    let attackPower = Math.floor((basePower + support + supportBonus) * (released ? FT.releasedStrikePowerBps : 10000) / 10000);
    if (decreeEffect?.attackBonusBps) {
      attackPower = Math.floor(attackPower * (10000 + decreeEffect.attackBonusBps) / 10000);
    }
    if (followUpEffect) {
      attackPower = Math.floor(attackPower * (10000 + followUpEffect.bonusBps) / 10000);
    }
    if (
      jobSkillSpec?.brokenTargetBonusBps &&
      target.role === 'ENEMY' &&
      (ctrl.enemyIntent?.broken || pendingWeakPoint?.targetId === targetId)
    ) {
      attackPower = Math.floor(attackPower * (10000 + jobSkillSpec.brokenTargetBonusBps) / 10000);
      brokenBonusTriggeredBps = jobSkillSpec.brokenTargetBonusBps;
    }
    if (jobSkillSpec?.oathLinkBonusBps && isNecromanceOathLinkActive(s)) {
      attackPower = Math.floor(attackPower * (10000 + jobSkillSpec.oathLinkBonusBps) / 10000);
      oathLinkTriggered = true;
    }
    const damageKind: 'PHYSICAL' | 'MAGIC' = isMagic ? 'MAGIC' : 'PHYSICAL';
    const weakPointBonusBps = pendingWeakPoint && pendingWeakPoint.targetId === targetId ? pendingWeakPoint.damageBonusBps : 0;
    const wasEnemyIntentBroken = Boolean(target.role === 'ENEMY' && ctrl.enemyIntent?.broken);
    const preHitOmenId = target.role === 'ENEMY' && ctrl.enemyIntent
      ? (ctrl.enemyIntent.omenId ?? stableId('omen_fallback', b.encounterId, ctrl.enemyIntent.resolveAt))
      : null;
    damage = hit(s, c, actor, target, attackPower, released, damageKind, abilityId, weakPointBonusBps);
    if (weakPointBonusBps > 0 && damage > 0) weakPointTriggeredBps = weakPointBonusBps;
    if (damage > 0) {
      if (decreeEffect?.attackBonusBps) {
        decreeTriggeredBps = decreeEffect.attackBonusBps;
        ctrl.effects = ctrl.effects.filter(e => e.id !== decreeEffect.id);
      }
      if (followUpEffect) {
        followUpTriggeredBps = followUpEffect.bonusBps;
        ctrl.demonJobFollowUp = null;
      }
    }
    if (
      jobSkillSpec?.allUndeadAttackBonusBps &&
      jobSkillSpec.allUndeadAttackBonusBps > 0 &&
      (!jobSkillSpec.oathLinkBonusBps || oathLinkTriggered)
    ) {
      const boost = applyJobUndeadAttackBoost(
        s,
        c,
        actor,
        abilityId,
        jobSkillSpec,
        null,
        jobSkillSpec.allUndeadAttackBonusBps,
        jobSkillSpec.maxTargets ?? 3,
        true,
      );
      if (boost.targetIds.length > 0) decreeTargetIds = boost.targetIds;
    }
    if (
      jobSkillSpec?.abilityId === 'NRA_DEMON_JOB_RIFT_GREATSWORD' &&
      jobSkillSpec.followUpBonusBps &&
      actor.role === 'PROTAGONIST' &&
      target.role === 'ENEMY' &&
      !wasEnemyIntentBroken &&
      ctrl.enemyIntent?.broken &&
      preHitOmenId
    ) {
      const consumedFollowUps = (ctrl.form!.consumedFollowUpOmenIds ??= []);
      if (!consumedFollowUps.includes(preHitOmenId)) {
        consumedFollowUps.push(preHitOmenId);
        ctrl.demonJobFollowUp = {
          id: stableId('demon_followup', c.commandId),
          targetId: target.id,
          ownerId: actor.id,
          omenId: preHitOmenId,
          bonusBps: jobSkillSpec.followUpBonusBps,
          expiresAtOpportunity: actor.opportunitySeq + Math.max(1, jobSkillSpec.durationOpportunities),
          sourceActionId: c.commandId,
          sourceAbilityId: abilityId,
        };
        riftFollowUpGranted = true;
      }
    }
    effective = damage > 0;
  } else if (jobSkillSpec?.effect === 'SUPPORT' && (jobSkillSpec.attackBonusBps ?? 0) > 0) {
    // Non-stacking next-attack enhancement for deployed undead; never grants an immediate extra turn.
    const boost = applyJobUndeadAttackBoost(
      s,
      c,
      actor,
      abilityId,
      jobSkillSpec,
      targetId,
      jobSkillSpec.attackBonusBps ?? 4000,
      jobSkillSpec.maxTargets ?? 1,
    );
    decreeTargetIds = boost.targetIds;
    effective = boost.effective;
  } else if (jobSkillSpec?.effect === 'GUARD') {
    const breakCfg = hasBossBreak(s) ? bossBreakConfig(s, b) : undefined;
    const guardScale = hasBossBreak(s)
      ? (breakCfg?.guardPowerScale ?? necromanceBossBreakRules.guardPowerScale)
      : (hasAuditedCombat(s) ? AC.guardPowerScale : C.guardPowerScale);
    const guardBasisStat = jobSkillSpec.damageKind === 'MAGIC' ? actor.stats18?.mdef : actor.stats18?.pdef;
    const power = equipActive && guardBasisStat !== undefined
      ? Math.floor(Math.floor(guardBasisStat * a.potencyBps / 10000) * guardScale * actor.stats18!.guardBps / 10000)
      : a.rawPower * guardScale;
    const recipients = jobSkillSpec.partyWideWard
      ? b.participants.filter(p => (p.role === 'PROTAGONIST' || p.role === 'UNDEAD') && alive(s, p.id))
      : [target];
    const omenWardBps = jobSkillSpec.omenWardReductionBps ?? 0;
    const intent = ctrl.enemyIntent;
    const activeUnbrokenOmen = Boolean(intent && !intent.broken);
    const omenId = activeUnbrokenOmen ? (intent!.omenId ?? stableId('omen_fallback', b.encounterId, intent!.resolveAt)) : null;
    if (omenWardBps > 0 && omenId && ctrl.form) {
      const casts = ((ctrl.form.aegisOmenCasts ??= {})[omenId] ??= []);
      const castKey = jobSkillSpec.partyWideWard ? 'PARTY' : targetId;
      if (!casts.includes(castKey)) casts.push(castKey);
    }
    for (const recipient of recipients) {
      const targetRes = s.inventory.resourcesByOwner[recipient.id];
      const healAmount = jobSkillSpec.healBps
        ? Math.max(1, Math.floor(recipient.stats.maxHp * jobSkillSpec.healBps / 10000))
        : 0;
      const recipientHealed = Math.min(recipient.stats.maxHp - targetRes.hp, healAmount);
      if (recipientHealed > 0) targetRes.hp += recipientHealed;
      healed += recipientHealed;
      if (omenWardBps > 0 && healAmount > 0) {
        overhealed += Math.max(0, healAmount - recipientHealed);
      }
      if (omenWardBps > 0 && omenId && recipient.id === intent!.targetId) {
        // Omen-bound ward: mitigates this omen's resolution once by omenWardBps (non-stacking with generic guard).
        ctrl.effects = ctrl.effects.filter(e => !(e.sourceAbilityId === abilityId && e.targetId === recipient.id && e.boundOmenId === omenId));
        ctrl.effects.push({
          id: stableId('effect', c.commandId, actor.id, recipient.id),
          kind: 'GUARD',
          targetId: recipient.id,
          ownerId: actor.id,
          sourceActionId: c.commandId,
          sourceAbilityId: abilityId,
          power: 0,
          expiresAtOpportunity: actor.opportunitySeq + Math.max(1, jobSkillSpec.durationOpportunities),
          scope: 'SKILL_DEADLINE',
          oneHit: true,
          boundOmenId: omenId,
          omenReductionBps: omenWardBps,
        });
        aegisOmenBound = true;
        aegisOmenReductionBps = omenWardBps;
        effective = true;
      } else {
        // Non-omen or non-omen-target: heal (if any) + generic one-hit ward with finite deadline.
        ctrl.effects = ctrl.effects.filter(e => !(e.sourceAbilityId === abilityId && e.targetId === recipient.id && !e.boundOmenId));
        const existingGuard = ctrl.effects.find(e => e.kind === 'GUARD' && e.targetId === recipient.id && !e.boundOmenId);
        let wardApplied = false;
        if (!existingGuard || existingGuard.power <= power) {
          if (existingGuard) ctrl.effects = ctrl.effects.filter(e => e.id !== existingGuard.id);
          ctrl.effects.push({
            id: stableId('effect', c.commandId, actor.id, recipient.id),
            kind: 'GUARD',
            targetId: recipient.id,
            ownerId: actor.id,
            sourceActionId: c.commandId,
            sourceAbilityId: abilityId,
            power,
            expiresAtOpportunity: actor.opportunitySeq + Math.max(1, jobSkillSpec.durationOpportunities),
            scope: 'SKILL_DEADLINE',
            remainingPool: power,
            oneHit: jobSkillSpec.oneHitWard === true,
          });
          wardApplied = true;
        }
        if (recipientHealed > 0 || wardApplied) effective = true;
      }
    }
  } else if (hasWedgeRedesign(s) && target.role === 'ENEMY' && (a.effect === 'BIND' || a.effect === 'INTERRUPT') && (jobSkillSpec?.effect === 'BIND' || Boolean(bossBreakConfig(s, b)))) {
    const disruption = evaluateNecromanceCombatDisruption(s, actor.id, abilityId, targetId);
    if (disruption) {
      frenzyDelayBlocked = disruption.frenzyDelayBlocked;
      if (disruption.allowed && disruption.nonOmenDamage) {
        // Outside an active omen this job BIND is a plain magic attack:
        // no enemy delay and no break-gauge shave.
        const support = ctrl.effects.filter(e => e.kind === 'SUPPORT' && !e.consumable && !e.consumeOnAttack && e.targetId === actor.id).reduce((best, e) => Math.max(best, e.power), 0);
        const basePower = equipActive
          ? Math.floor((isMagic ? actor.stats18!.matk : actor.stats18!.patk) * a.potencyBps / 10000)
          : a.rawPower;
        const weakPointBonusBps = pendingWeakPoint && pendingWeakPoint.targetId === targetId ? pendingWeakPoint.damageBonusBps : 0;
        damage = hit(s, c, actor, target, basePower + support + supportBonus, false, isMagic ? 'MAGIC' : 'PHYSICAL', abilityId, weakPointBonusBps);
        if (weakPointBonusBps > 0 && damage > 0) weakPointTriggeredBps = weakPointBonusBps;
        effective = damage > 0;
      } else if (disruption.allowed) {
        const intent = ctrl.enemyIntent;
        if (intent && disruption.consumesOmenDisruption) {
          if (disruption.delayApplied > 0) {
            target.nextAt += disruption.delayApplied;
            intent.resolveAt = target.nextAt;
            delayApplied = disruption.delayApplied;
          }
          if (disruption.gaugeApplied > 0) {
            advanceBossBreakGauge(s, c, actor, target, abilityId, disruption.gaugeApplied);
            gaugeApplied = disruption.gaugeApplied;
          }
          intent.disruptionUsed = true;
          const omenId = intent.omenId ?? stableId('omen_fallback', b.encounterId, intent.resolveAt);
          if (ctrl.form) {
            const delayMap = (ctrl.form.omenDelayCounts ??= {});
            delayMap[omenId] = (delayMap[omenId] ?? 0) + 1;
          }
          ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
          if (hasFormRuntime(s) && a.effect === 'BIND' && !jobSkillSpec) {
            ctrl.binding = { effectId: stableId('binding', c.commandId), targetId, ownerId: actor.id, expiresAtCount: b.count + FT.bindingCounts };
          }
          disruptionConsumed = true;
          effective = true;
        } else if (!intent && disruption.isNonOmenDelay && disruption.delayApplied > 0) {
          target.nextAt += disruption.delayApplied;
          ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
          if (hasFormRuntime(s) && a.effect === 'BIND' && !jobSkillSpec) {
            ctrl.binding = { effectId: stableId('binding', c.commandId), targetId, ownerId: actor.id, expiresAtCount: b.count + FT.bindingCounts };
          }
          delayApplied = disruption.delayApplied;
          nonOmenDelayApplied = disruption.delayApplied;
          effective = true;
        }
      } else if (disruption.blockedReason === 'OMEN_DISRUPTION_USED') {
        delayCapped = true;
      }
    }
  } else if (jobSkillSpec?.abilityId === 'NRA_DEMON_JOB_ECLIPSE_WEDGE') {
    const catalog = necromanceDemonFormJobSkillsForVersion(s.rules.rulesetVersion);
    const sharedCap = Math.min(jobSkillSpec.maxDelaysPerOmen ?? catalog.sharedOmenDelayCap, catalog.sharedOmenDelayCap);
    const intent = ctrl.enemyIntent;
    if (target.role === 'ENEMY' && intent && !intent.broken) {
      const omenId = intent.omenId ?? stableId('omen_fallback', b.encounterId, intent.resolveAt);
      const delayMap = (ctrl.form!.omenDelayCounts ??= {});
      const usedDelays = delayMap[omenId] ?? 0;
      if (usedDelays < sharedCap && b.count >= ctrl.interruptImmuneUntil) {
        const baseDelay = jobSkillSpec.delayCounts ?? 0;
        const delay = necromanceBossFrenzyBindDelay(baseDelay, activeBossFrenzyStage(s, b));
        if (delay > 0) {
          target.nextAt += delay;
          intent.resolveAt = target.nextAt;
          delayMap[omenId] = usedDelays + 1;
          ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
          delayApplied = delay;
          effective = true;
        }
      } else if (usedDelays >= sharedCap) {
        delayCapped = true;
      }
      if (intent.breakThreshold !== undefined && (jobSkillSpec.breakBonusBps ?? 0) > 0) {
        const gaugeAdvance = Math.max(1, Math.floor(intent.breakThreshold * jobSkillSpec.breakBonusBps! / 10000));
        advanceBossBreakGauge(s, c, actor, target, abilityId, gaugeAdvance);
        effective = true;
      }
    }
  } else if (a.effect === 'GUARD' || a.effect === 'SUPPORT') {
    const kind = a.effect;
    const breakCfg = hasBossBreak(s) ? bossBreakConfig(s, b) : undefined;
    const guardScale = hasBossBreak(s)
      ? (breakCfg?.guardPowerScale ?? necromanceBossBreakRules.guardPowerScale)
      : (hasAuditedCombat(s) ? AC.guardPowerScale : C.guardPowerScale);
    let power: number;
    if (equipActive && kind === 'GUARD') {
      const guardStat = abilityId === 'NRA_WARD'
        ? actor.stats18!.mdef
        : hasNecromanceBattleRedesignStage2(s.rules.rulesetVersion)
          ? actor.stats18!.pdef
          : Math.max(actor.stats18!.pdef, Math.floor(actor.stats18!.patk * 0.6));
      const rawGuard = Math.floor(guardStat * a.potencyBps / 10000);
      power = Math.floor(rawGuard * guardScale * actor.stats18!.guardBps / 10000) + supportBonus;
    } else {
      power = a.rawPower * (kind === 'GUARD' ? guardScale : C.supportPowerScale) + supportBonus;
    }
    if (abilityId === 'NRA_DEMON_SUPPORT') ctrl.effects = ctrl.effects.filter(e => e.sourceAbilityId !== abilityId);
    const rally = ['NRA_HAUL_ORDER', 'NRA_NAME_ORDER', 'NRA_ALL_NAMES_ORDER', 'NRA_PILGRIM_ORDER', 'NRA_HAMLET_ORDER', 'NRA_FERRY_ORDER', 'NRA_GRAVEKEEPER_ORDER', 'NRA_CITY_ORDER', 'NRA_FOREST_ORDER', 'NRA_RIDGE_ORDER', 'NRA_BASIN_ORDER', 'NRA_GATE_ORDER', 'NRA_CORRIDOR_ORDER', 'NRA_STOREHOUSE_ORDER', 'NRA_GRAVEYARD_ORDER', 'NRA_SEEDBED_ORDER', 'NRA_PACK_ORDER', 'NRA_SWAMP_ORDER', 'NRA_NEST_ORDER', 'NRA_LEVY_ORDER', 'NRA_GEAR_ORDER', 'NRA_MINE_CART_ORDER', 'NRA_VALLEY_ORDER', 'NRA_RETREAT_ROAD_ORDER', 'NRA_PLAZA_ORDER', 'NRA_PAGE_ORDER', 'NRA_MOURNING_ORDER', 'NRA_OUTPOST_ORDER', 'NRA_SUPPLY_ORDER', 'NRA_VAULT_ORDER', 'NRA_BLOCKADE_ORDER'].includes(abilityId);
    const partyOrder = rally || abilityId === 'NRA_FUNERAL_ORDER';
    const targets = partyOrder
      ? b.participants.filter(p => p.role === 'UNDEAD' && alive(s, p.id)).map(p => p.id)
      : [targetId];
    for (const recipient of targets) {
      if (rally) {
        const ally = b.participants.find(p => p.id === recipient)!;
        const resources = s.inventory.resourcesByOwner[recipient];
        const advance = Math.floor(a.potencyBps / 1000) - 14;
        ally.nextAt = Math.max(b.count, ally.nextAt - advance);
        resources.sp = Math.min(ally.stats.maxSp, resources.sp + advance);
        effective = true;
      }
      const existing = ctrl.effects.find(e => e.kind === kind && e.targetId === recipient && !e.consumeOnAttack && !e.boundOmenId);
      if (!existing || existing.power < power) {
        if (existing) ctrl.effects = ctrl.effects.filter(e => e.id !== existing.id);
        const duration = a.duration.unit === 'ACTOR_OPPORTUNITY' ? a.duration.opportunities : 1;
        ctrl.effects.push({ id: partyOrder ? stableId('effect', c.commandId, actor.id, recipient) : stableId('effect', c.commandId, actor.id), kind, targetId: recipient, ownerId: actor.id, sourceActionId: c.commandId, sourceAbilityId: abilityId,
          power, expiresAtOpportunity: actor.opportunitySeq + duration, scope: 'SKILL_DEADLINE', ...(abilityId === 'NRA_DEMON_SUPPORT' ? { consumable: true } : {}), ...(abilityId === 'NRA_DEMON_GUARD' ? { remainingPool: power } : {}) }); effective = true;
      }
    }
  } else if ((a.effect === 'INTERRUPT' || a.effect === 'BIND') && b.count >= ctrl.interruptImmuneUntil && (a.effect === 'BIND' || ctrl.enemyIntent)) {
    const interruptDex = equipActive ? actor.stats18!.dex : abilityId === 'NRA_COUNTER_ORDER' ? actor.stats.dex : 0;
    const actorDex = equipActive ? actor.stats18!.dex : actor.stats.dex;
    const dexBonus = Math.min(12, Math.floor(interruptDex / Math.max(10, target.stats18?.poise ?? 20) * 4));
    const breakCfg = target.role === 'ENEMY' ? bossBreakConfig(s, b) : undefined;
    const bossOrElite = hasBattleRedesignStage1(s) && isBossOrElite(b);
    const baseCounts = bossOrElite ? BR1.intentBindDelayCounts : C.bindDelay;
    const baseDelay = breakCfg
      ? necromanceBossBreakBindDelay(a.potencyBps, interruptDex, target.stats18?.poise ?? 20, supportBonus, breakCfg.bindDelayBaseCounts)
      : (a.effect === 'INTERRUPT' ? necromanceInterruptDelay(baseCounts, a.potencyBps) : baseCounts) + dexBonus + supportBonus;
    const delay = target.role === 'ENEMY'
      ? necromanceBossFrenzyBindDelay(baseDelay, activeBossFrenzyStage(s, b))
      : baseDelay;
    if (breakCfg) {
      if (ctrl.enemyIntent !== null) {
        const sharedCap = hasFormInterruptRuntime(s) ? necromanceDemonFormJobSkillsForVersion(s.rules.rulesetVersion).sharedOmenDelayCap : 0;
        const omenId = hasFormInterruptRuntime(s) && ctrl.form && !ctrl.enemyIntent.broken
          ? (ctrl.enemyIntent.omenId ?? stableId('omen_fallback', b.encounterId, ctrl.enemyIntent.resolveAt))
          : null;
        const delayMap = omenId && ctrl.form ? (ctrl.form.omenDelayCounts ??= {}) : null;
        const usedDelays = omenId && delayMap ? (delayMap[omenId] ?? 0) : 0;
        const allowDelay = !omenId || sharedCap <= 0 || usedDelays < sharedCap;
        if (allowDelay) {
          const nextAt = target.nextAt + delay;
          target.nextAt = nextAt;
          ctrl.enemyIntent.resolveAt = nextAt;
          if (omenId && delayMap) delayMap[omenId] = usedDelays + 1;
          ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
          delayApplied = delay;
        } else {
          delayCapped = true;
        }
        if (hasFormRuntime(s) && a.effect === 'BIND') ctrl.binding = { effectId: stableId('binding', c.commandId), targetId, ownerId: actor.id, expiresAtCount: b.count + FT.bindingCounts };
        if (!ctrl.enemyIntent.broken && ctrl.enemyIntent.breakThreshold !== undefined) {
          const gaugeAdvance = necromanceBindBreakGaugeAdvance(
            ctrl.enemyIntent.breakThreshold,
            a.potencyBps,
            breakCfg.bindGaugeRatioBps,
            actorDex,
            breakCfg.bindGaugeDexScaleBps,
          );
          if (gaugeAdvance > 0) advanceBossBreakGauge(s, c, actor, target, abilityId, gaugeAdvance);
        }
        effective = true;
      } else {
        const nextAt = Math.max(target.nextAt, b.count + delay);
        if (!hasAuditedCombat(s) || nextAt > target.nextAt) {
          target.nextAt = nextAt;
          ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
          if (hasFormRuntime(s) && a.effect === 'BIND') ctrl.binding = { effectId: stableId('binding', c.commandId), targetId, ownerId: actor.id, expiresAtCount: b.count + FT.bindingCounts };
          effective = true;
        }
      }
    } else if (bossOrElite) {
      if (ctrl.enemyIntent !== null && (ctrl.intentCrushes ?? 0) >= BR1.intentCrushCap) {
        const nextAt = target.nextAt + delay;
        target.nextAt = nextAt;
        ctrl.enemyIntent.resolveAt = nextAt;
        ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
        if (hasFormRuntime(s) && a.effect === 'BIND') ctrl.binding = { effectId: stableId('binding', c.commandId), targetId, ownerId: actor.id, expiresAtCount: b.count + FT.bindingCounts };
        effective = true;
      } else {
        const nextAt = Math.max(target.nextAt, b.count + delay);
        const hadIntent = ctrl.enemyIntent !== null;
        const changesResult = hadIntent || nextAt > target.nextAt;
        if (!hasAuditedCombat(s) || changesResult) {
          target.nextAt = nextAt;
          if (hadIntent) {
            ctrl.enemyIntent = null;
            ctrl.intentCrushes = (ctrl.intentCrushes ?? 0) + 1;
          }
          ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
          if (hasFormRuntime(s) && a.effect === 'BIND') ctrl.binding = { effectId: stableId('binding', c.commandId), targetId, ownerId: actor.id, expiresAtCount: b.count + FT.bindingCounts };
          ctrl.metrics.interrupts++;
          effective = true;
        }
      }
    } else {
      const nextAt = Math.max(target.nextAt, b.count + delay);
      const changesResult = ctrl.enemyIntent !== null || nextAt > target.nextAt;
      if (!hasAuditedCombat(s) || changesResult) {
        target.nextAt = nextAt; ctrl.enemyIntent = null; ctrl.interruptImmuneUntil = b.count + C.interruptImmunityCounts;
        if (hasFormRuntime(s) && a.effect === 'BIND') ctrl.binding = { effectId: stableId('binding', c.commandId), targetId, ownerId: actor.id, expiresAtCount: b.count + FT.bindingCounts };
        ctrl.metrics.interrupts++; effective = true;
      }
    }
  }
  undeadAction(s,c,actor,abilityId,effective);
  if (effective && ['DAMAGE', 'BIND', 'INTERRUPT'].includes(a.effect)) acceptFormContribution(s, c, c.commandId);
  if (supportBonus > 0 && effective && oneUseSupport) acceptFormContribution(s, c, oneUseSupport.sourceActionId);
  if (u) ctrl.effects = ctrl.effects.filter(e => !(e.consumable && e.targetId === actor.id));
  if (a.spCost === 0) {
    const spRecovery = equipActive ? actor.stats18!.spRegen : T.basicSpRecovery;
    resource.sp = Math.min(actor.stats.maxSp, resource.sp + spRecovery);
  }
  emit(s, c, 'ACTION_RESOLVED', { actorId: actor.id, targetId, abilityId, opportunitySeq: actor.opportunitySeq, reason, fallbackReason, spCost: a.spCost, damage, effective, ...(weakPointTriggeredBps > 0 ? { weakPointTriggered: true, weakPointBonusBps: weakPointTriggeredBps } : {}), ...(brokenBonusTriggeredBps > 0 ? { brokenBonusTriggeredBps } : {}), ...(oathLinkTriggered ? { oathLinkTriggered: true } : {}), ...(healed > 0 ? { healed } : {}), ...(overhealed > 0 ? { overhealed } : {}), ...(aegisOmenBound ? { aegisOmenBound: true, omenReductionBps: aegisOmenReductionBps } : {}), ...(delayApplied > 0 ? { delayApplied } : {}), ...(gaugeApplied > 0 ? { gaugeApplied } : {}), ...(nonOmenDelayApplied > 0 ? { nonOmenDelayApplied } : {}), ...(disruptionConsumed ? { disruptionConsumed: true } : {}), ...(frenzyDelayBlocked ? { frenzyDelayBlocked: true } : {}), ...(delayCapped ? { delayCapped: true } : {}), ...(riftFollowUpGranted ? { riftFollowUpGranted: true, followUpBonusBps: jobSkillSpec!.followUpBonusBps } : {}), ...(followUpTriggeredBps > 0 ? { followUpTriggeredBps } : {}), ...(decreeTriggeredBps > 0 ? { decreeTriggeredBps } : {}), ...(decreeTargetIds.length > 0 ? { decreeTargetIds } : {}) });
  endOpportunity(s, c, actor, a.nextWait, false, advanceTurn);
}
/** Resolve a physical or magical hit after ability and resistance modifiers. */
export function resolveNecromanceHitDamage(power: number, defense: number, roll: number, critical?: { critRateBps: number; critMultBps: number }) {
  if (critical && (roll - T.damageMinBps) * 10 < critical.critRateBps) {
    power = Math.floor(power * critical.critMultBps / 10000);
    defense = Math.floor(defense * 0.75);
  }
  return R.damage(power, defense, roll);
}

function hit(s: NecromanceSave, c: Command, actor: Participant, target: Participant, power: number, ignoreDefense = false, damageKind: 'PHYSICAL' | 'MAGIC' | 'HEAVY' | 'HEX' = 'PHYSICAL', abilityId?: string, weakPointBonusBps = 0, resolvingOmenId?: string, hitMeta?: { aegisOmenMitigated?: number }) {
  const b = s.combat!, ctrl = b.control!, rng = new SeededPRNG(s.identity.prngStates.combat);
  const roll = rng.nextInt(T.damageMinBps, T.damageMaxBps); s.identity.prngStates.combat = rng.getState();
  let raw: number;
  if (hasEquipmentStats(s) && actor.stats18 && target.stats18) {
    const def = ignoreDefense ? 0 : (damageKind === 'MAGIC' || damageKind === 'HEX' ? target.stats18.mdef : target.stats18.pdef);
    if (damageKind === 'HEAVY') {
      power = Math.floor(power * (10000 - target.stats18.heavyResBps) / 10000);
    } else if (damageKind === 'HEX') {
      power = Math.floor(power * (10000 - Math.floor(target.stats18.ailmentResBps / 2)) / 10000);
    }
    raw = resolveNecromanceHitDamage(power, def, roll, actor.role === 'ENEMY' ? undefined : actor.stats18);
  } else {
    raw = R.damage(power, ignoreDefense ? 0 : target.stats.def, roll);
  }
  const shell = target.role === 'ENEMY' ? necromanceOpeningShellState(s) : undefined;
  let afterEnemyGuard = shell && !shell.open
    ? Math.max(1, Math.floor(raw * (10000 - shell.closedReductionBps) / 10000))
    : raw;
  ctrl.metrics.prevented += raw - afterEnemyGuard;
  if (target.role === 'ENEMY' && ctrl.enemyGuard?.active && ctrl.enemyGuard.active.expiresAtCount > b.count) {
    const guarded = Math.max(1, Math.floor(afterEnemyGuard * (10000 - ctrl.enemyGuard.active.reductionBps) / 10000));
    const enemyGuardPrevented = afterEnemyGuard - guarded;
    afterEnemyGuard = guarded;
    ctrl.metrics.prevented += enemyGuardPrevented;
    ctrl.metrics.enemyGuardPrevented = (ctrl.metrics.enemyGuardPrevented ?? 0) + enemyGuardPrevented;
  }
  let afterWeakPoint = afterEnemyGuard;
  if (weakPointBonusBps > 0 && target.role === 'ENEMY') {
    afterWeakPoint = necromanceApplyBreakWeakPointDamage(afterEnemyGuard, weakPointBonusBps);
    ctrl.metrics.weakPointTriggers = (ctrl.metrics.weakPointTriggers ?? 0) + 1;
    ctrl.metrics.weakPointBonusDamage = (ctrl.metrics.weakPointBonusDamage ?? 0) + (afterWeakPoint - afterEnemyGuard);
  }
  const guard = ctrl.effects.filter(e => e.kind === 'GUARD' && e.targetId === target.id && !e.boundOmenId).sort((a, z) => (z.remainingPool ?? z.power) - (a.remainingPool ?? a.power) || a.id.localeCompare(z.id))[0];
  const omenWard = resolvingOmenId
    ? ctrl.effects.find(e => e.kind === 'GUARD' && e.targetId === target.id && e.boundOmenId === resolvingOmenId && (e.omenReductionBps ?? 0) > 0)
    : undefined;
  const guardPool = guard?.remainingPool ?? guard?.power ?? 0;
  const breakCfgForCap = hasBossBreak(s) ? bossBreakConfig(s, b) : undefined;
  const capBps = hasBossBreak(s)
    ? (damageKind === 'HEAVY'
      ? (breakCfgForCap?.guardAbsorbCapHeavyBps ?? necromanceBossBreakRules.guardAbsorbCapHeavyBps)
      : (breakCfgForCap?.guardAbsorbCapBps ?? necromanceBossBreakRules.guardAbsorbCapBps))
    : (damageKind === 'HEAVY' ? BR1.guardAbsorbCapHeavyBps : BR1.guardAbsorbCapBps);
  const enhanced = enhancedGuard(s,guard,target,actor.role === 'ENEMY' && abilityId === 'ENEMY_DIRECT',guardPool);
  const baseAbsorb = hasBattleRedesignStage1(s)
    ? Math.min(guardPool, Math.floor(afterWeakPoint * capBps / 10000))
    : guardPool;
  const genericMaxAbsorb = enhanced ? Math.min(enhanced.pool, Math.floor(afterWeakPoint * capBps / 10000)) : baseAbsorb;
  const omenAbsorb = omenWard ? Math.floor(afterWeakPoint * omenWard.omenReductionBps! / 10000) : 0;
  const useOmenWard = Boolean(omenWard && omenAbsorb >= genericMaxAbsorb && omenAbsorb > 0);
  const maxAbsorb = useOmenWard ? omenAbsorb : genericMaxAbsorb;
  const damage = Math.max(1, afterWeakPoint - maxAbsorb), resource = s.inventory.resourcesByOwner[target.id];
  const baseDamage = Math.min(resource.hp,damage);
  const actual = Math.min(resource.hp,undeadDamage(s,c,actor,abilityId,baseDamage,weakPointBonusBps > 0,resource.hp));
  if (useOmenWard && omenWard) {
    const prevented = afterWeakPoint - damage;
    ctrl.metrics.prevented += prevented;
    if (prevented > 0) acceptFormContribution(s, c, omenWard.sourceActionId);
    if (hitMeta) hitMeta.aegisOmenMitigated = prevented;
    ctrl.effects = ctrl.effects.filter(e => e.id !== omenWard.id);
  } else if (guard) {
    const prevented = afterWeakPoint - damage; ctrl.metrics.prevented += prevented;
    if (prevented > 0) acceptFormContribution(s, c, guard.sourceActionId);
    absorbed(s,c,guard,prevented,baseAbsorb,enhanced);
    if (guard.oneHit) {
      ctrl.effects = ctrl.effects.filter(e => e.id !== guard.id);
    } else if (guard.remainingPool !== undefined) {
      guard.remainingPool -= prevented;
      if (guard.remainingPool <= 0) ctrl.effects = ctrl.effects.filter(e => e.id !== guard.id);
    }
  }
  if (omenWard && !useOmenWard) {
    ctrl.effects = ctrl.effects.filter(e => e.id !== omenWard.id);
  }
  const support = ctrl.effects.find(e => e.kind === 'SUPPORT' && !e.consumable && !e.consumeOnAttack && e.targetId === actor.id);
  if (support) acceptFormContribution(s, c, support.sourceActionId);
  resource.hp -= actual;
  if (hasBattleRedesignStage1(s) && target.role === 'ENEMY' && ctrl.enemyIntent && actual > 0) {
    if (bossBreakConfig(s, b) && ctrl.enemyIntent.breakThreshold !== undefined) {
      if (resource.hp > 0 && !ctrl.enemyIntent.broken) {
        const jobSkillSpec = actor.role === 'PROTAGONIST' && abilityId
          ? necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, abilityId) : undefined;
        const strikeBonusBps = actor.role === 'PROTAGONIST' && abilityId === 'NRA_DEMON_STRIKE'
          ? necromanceFormTuningForVersion(s.rules.rulesetVersion).strikeBreakBonusBps
          : (jobSkillSpec?.breakBonusBps ?? 0);
        const strikeBonus = strikeBonusBps > 0
          ? Math.floor(ctrl.enemyIntent.breakThreshold * strikeBonusBps / 10000) : 0;
        const resonance = s.progression.jobPilot?.current === 'BREAKER_KNIGHT'
          && actor.role === 'PROTAGONIST' && abilityId === 'NRA_DEMON_STRIKE'
          && c.operation.kind === 'ACT_FORM' && c.operation.mode === 'ACTIVATE'
          ? Math.floor(ctrl.enemyIntent.breakThreshold * JOB_PILOT_RESONANCE_BPS / 10000) : 0;
        const before = ctrl.enemyIntent.breakGauge ?? 0;
        const threshold = ctrl.enemyIntent.breakThreshold;
        const bonus = Math.min(resonance, Math.max(0, threshold - before - actual - strikeBonus));
        if (bonus > 0) emit(s, c, 'JOB_PILOT_RESONANCE', {
          bonus, decisive: before + actual + strikeBonus + bonus === threshold,
        });
        advanceBossBreakGauge(s, c, actor, target, abilityId ?? 'ATTACK', baseDamage + strikeBonus + bonus);
      }
    } else if (isBossOrElite(b)) {
      ctrl.enemyIntent.hitCount = (ctrl.enemyIntent.hitCount ?? 0) + 1;
      if (!ctrl.enemyIntent.weakened && ctrl.enemyIntent.hitCount >= BR1.intentWeakenHitThreshold) {
        ctrl.enemyIntent.weakened = true;
      }
    }
  }
  if (actor.role === 'PROTAGONIST') ctrl.metrics.heroDamage += actual; else if (actor.role === 'UNDEAD') ctrl.metrics.undeadDamage += actual; else ctrl.metrics.enemyDamage += actual;
  if (resource.hp === 0 && target.role === 'UNDEAD') { s.actors.undeadById[target.id].dispersedExpeditionId = s.expedition.id; ctrl.metrics.dispersed++; if (hasFormRuntime(s)) ctrl.effects = ctrl.effects.filter(e => e.targetId !== target.id && e.ownerId !== target.id); if (ctrl.pendingDirective?.actorId === target.id) expireDirective(s, c, 'DISPERSED'); }
  else if (resource.hp === 0) { ctrl.effects = ctrl.effects.filter(e => !(e.boundOmenId && e.targetId === target.id)); }
  return actual;
}
function executeEnemy(s: NecromanceSave, c: Command, actor: Participant) {
  const b = s.combat!, ctrl = b.control!;
  const enemyAtk = actor.stats.atk;
  if (!ctrl.enemyIntent) {
    const tuning = openingEncounterCombatRules(s, s.story?.encounters[b.encounterId]?.definitionId);
    const guardCfg = tuning?.enemyGuard;
    let guardCycleHeavy: boolean | undefined;
    if (guardCfg && ctrl.enemyGuard) {
      const step = ctrl.enemyGuard.nextActionStep++;
      const slot = step % guardCfg.intervalActions;
      if (slot === 0) {
        const startedAtCount = b.count;
        const expiresAtCount = b.count + guardCfg.durationCounts;
        const effectId = stableId('enemy_guard', c.commandId, actor.id);
        ctrl.enemyGuard.active = {
          effectId,
          reductionBps: guardCfg.reductionBps,
          startedAtCount,
          expiresAtCount,
          sourceActionId: c.commandId,
        };
        emit(s, c, 'ACTION_RESOLVED', {
          actorId: actor.id,
          targetId: actor.id,
          abilityId: 'ENEMY_GUARD',
          opportunitySeq: actor.opportunitySeq,
          effective: true,
          reductionBps: guardCfg.reductionBps,
          durationCounts: guardCfg.durationCounts,
          expiresAtCount,
        });
        endOpportunity(s, c, actor, guardCfg.guardWait);
        return;
      }
      guardCycleHeavy = slot === guardCfg.intervalActions - 1;
    }
    const rng = new SeededPRNG(s.identity.prngStates.combat), rescue = b.participants.find(p => p.role === 'RESCUE');
    const targets = b.participants.filter(p => p.role !== 'ENEMY' && alive(s, p.id)).sort((a, z) => a.tieKey - z.tieKey);
    const firstHero = actor.opportunitySeq === 1 && tuning?.firstIntentTarget === 'PROTAGONIST'
      ? targets.find(p => p.role === 'PROTAGONIST') : undefined;
    const target = rescue ?? firstHero ?? targets[rng.nextInt(0, targets.length - 1)];
    const defId = s.story?.encounters[b.encounterId]?.definitionId;
    const breakFCfg = bossBreakFConfig(s, b);
    const frenzyCfg = bossFrenzyConfig(s, b, breakFCfg);
    const frenzyStageDef = frenzyCfg && ctrl.bossFrenzy && ctrl.bossFrenzy.stage > 0
      ? frenzyCfg.stages[ctrl.bossFrenzy.stage - 1]
      : undefined;
    const decisionIndex = breakFCfg?.decisionIndexedPattern ? (ctrl.enemyDecisionSeq ?? 0) : actor.opportunitySeq - 1;
    if (breakFCfg?.decisionIndexedPattern) {
      ctrl.enemyDecisionSeq = decisionIndex + 1;
    }
    const effectivePattern =
      (frenzyStageDef?.actionPattern.length ? frenzyStageDef.actionPattern : undefined)
      ?? (defId ? breakFCfg?.bossActionPattern?.[defId] : undefined)
      ?? tuning?.actionPattern
      ?? breakFCfg?.defaultActionPattern;
    const openingWindup = actor.opportunitySeq === 1 && (breakFCfg ? tuning?.firstAttackWindup !== false : Boolean(tuning?.firstAttackWindup));
    const patternAction = effectivePattern?.length
      ? effectivePattern[decisionIndex % effectivePattern.length]
      : undefined;
    const heavy = guardCycleHeavy !== undefined
      ? guardCycleHeavy
      : breakFCfg
        ? (openingWindup ? true : patternAction ? patternAction === 'HEAVY' : (b.definition.rank === 'ELITE' || actor.opportunitySeq % 2 === 0))
        : (patternAction ? patternAction === 'HEAVY' : (openingWindup || b.definition.rank === 'ELITE' || actor.opportunitySeq % 2 === 0));
    const kind = ctrl.hazard !== 'NONE' && actor.opportunitySeq % 2 === 1 ? 'HEX' : 'HEAVY';
    s.identity.prngStates.combat = rng.getState();
    if (heavy || kind === 'HEX') {
      const commanderIntervenes = b.storyActor?.commanderIntervened === false;
      const baseWindup = tuning?.windupCounts ?? C.windupCounts;
      const windup = frenzyStageDef && frenzyCfg
        ? necromanceBossFrenzyWindupCounts(baseWindup, frenzyStageDef, frenzyCfg.minWindupCounts)
        : baseWindup;
      const resolveAt = b.count + windup + (commanderIntervenes ? C.bindDelay : 0);
      const breakCfg = bossBreakConfig(s, b);
      const baseBreakThreshold = breakCfg ? necromanceBossBreakThreshold(actor.stats.maxHp, breakCfg.thresholdMaxHpBps) : undefined;
      const breakThreshold = baseBreakThreshold !== undefined
        ? necromanceBossFrenzyBreakThreshold(baseBreakThreshold, frenzyStageDef)
        : undefined;
      ctrl.enemyIntent = {
        kind,
        targetId: target.id,
        resolveAt,
        ...(hasFormInterruptRuntime(s) ? { omenId: stableId('omen', b.encounterId, c.commandId) } : {}),
        ...(hasWedgeRedesign(s) ? {
          initialWindup: resolveAt - b.count,
          ...(wedgeRedesignForVersion(s.rules.rulesetVersion)?.restoreSkipResolveAtOnBreak ? { initialResolveAt: resolveAt } : {}),
          ...(breakThreshold !== undefined ? { initialBreakThreshold: breakThreshold } : {}),
          disruptionUsed: false,
        } : {}),
        ...(breakThreshold !== undefined ? { breakGauge: 0, breakThreshold, broken: false } : {}),
      };
      actor.nextAt = resolveAt;
      emit(s, c, 'ENEMY_PREPARED', { actorId: actor.id, ...ctrl.enemyIntent });
      if (commanderIntervenes) {
        b.storyActor!.commanderIntervened = true;
        emit(s, c, 'CAMPAIGN_COMMANDER_INTERVENED', { encounterId: b.encounterId, targetId: actor.id, resolveAt,
          ...(s.campaign?.commanderDuelResultId ? { commanderId: campaignCommanderRules.encounter.origin.sourceId,
            causalDuelResultId: s.campaign.commanderDuelResultId } : {}) });
      }
      b.actionCount++; selectTacticalNext(s, c); return;
    }
    const baseDirectPowerBps = breakFCfg
      ? ((defId ? breakFCfg.bossDirectAttackPowerBps?.[defId] : undefined) ?? tuning?.directAttackPowerBps ?? breakFCfg.defaultDirectAttackPowerBps)
      : 10000;
    const directPowerBps = frenzyStageDef
      ? necromanceBossFrenzyDirectPowerBps(baseDirectPowerBps, frenzyStageDef)
      : baseDirectPowerBps;
    const directPower = breakFCfg ? necromanceApplyDirectAttackPower(enemyAtk, directPowerBps) : enemyAtk;
    const damage = hit(s, c, actor, target, directPower, false, 'PHYSICAL', 'ENEMY_DIRECT');
    if (breakFCfg) {
      ctrl.metrics.directAttacks = (ctrl.metrics.directAttacks ?? 0) + 1;
    }
    emit(s, c, 'ACTION_RESOLVED', {
      actorId: actor.id,
      targetId: target.id,
      abilityId: 'ENEMY_ATTACK',
      damage,
      effective: damage > 0,
      ...(breakFCfg ? { directAttack: true, directAttackPowerBps: directPowerBps } : {}),
    });
  } else {
    const intent = ctrl.enemyIntent; ctrl.enemyIntent = null;
    const resolvingOmenId = intent.omenId ?? stableId('omen_fallback', b.encounterId, intent.resolveAt);
    if (intent.broken) {
      ctrl.effects = ctrl.effects.filter(e => e.boundOmenId !== resolvingOmenId);
      emit(s, c, 'ACTION_RESOLVED', {
        actorId: actor.id,
        abilityId: 'SKIP',
        opportunitySeq: actor.opportunitySeq,
        effective: false,
        brokenFrom: intent.kind,
      });
      endOpportunity(s, c, actor, T.enemyWait);
      return;
    }
    const target = b.participants.find(p => p.id === intent.targetId);
    if (target && alive(s, target.id)) {
      if (intent.weakened) {
        const damage = hit(s, c, actor, target, enemyAtk, false, 'PHYSICAL');
        ctrl.effects = ctrl.effects.filter(e => e.boundOmenId !== resolvingOmenId);
        emit(s, c, 'ACTION_RESOLVED', { actorId: actor.id, targetId: target.id, abilityId: 'ENEMY_ATTACK', damage, effective: damage > 0, weakenedFrom: intent.kind });
      } else {
        const pressure = funeralPressureBps(s.rules.rulesetVersion, s.story?.encounters[b.encounterId]?.definitionId, actor.opportunitySeq) ?? 0;
        const power = Math.floor(enemyAtk * (intent.kind === 'HEAVY' ? C.heavyPowerBps : 10000) / 10000);
        const hitMeta: { aegisOmenMitigated?: number } = {};
        const damage = hit(s, c, actor, target, Math.floor(power * (10000 + pressure) / 10000), false, intent.kind, undefined, 0, resolvingOmenId, hitMeta);
        ctrl.effects = ctrl.effects.filter(e => e.boundOmenId !== resolvingOmenId);
        if (intent.kind === 'HEX') {
          const kind = ctrl.hazard === 'STUN' ? 'STUN' : 'POISON';
          const resistedStun = hasEquipmentStats(s) && target.stats18 && kind === 'STUN' &&
            (target.stats18.ailmentResBps >= 5000 || target.stats18.poise >= (actor.stats18?.poise ?? 20) * 2);
          if (!resistedStun) {
            ctrl.statuses = ctrl.statuses.filter(e => !(e.targetId === target.id && e.kind === kind));
            const poisonPower = hasEquipmentStats(s) && target.stats18
              ? Math.max(1, Math.floor(target.stats.maxHp * C.poisonPowerBps / 10000 * (10000 - target.stats18.ailmentResBps) / 10000))
              : Math.max(1, Math.floor(target.stats.maxHp * C.poisonPowerBps / 10000));
            ctrl.statuses.push({ id: stableId('status', c.commandId, target.id), targetId: target.id, ownerId: target.role === 'RESCUE' ? actor.id : target.id, kind, remainingOpportunities: kind === 'STUN' ? 1 : C.poisonOpportunities,
              power: poisonPower });
          }
        }
        emit(s, c, 'ACTION_RESOLVED', { actorId: actor.id, targetId: target.id, abilityId: intent.kind, damage, effective: damage > 0, ...(hitMeta.aegisOmenMitigated ? { aegisOmenMitigated: hitMeta.aegisOmenMitigated } : {}) });
      }
    } else {
      ctrl.effects = ctrl.effects.filter(e => e.boundOmenId !== resolvingOmenId);
    }
  }
  endOpportunity(s, c, actor, T.enemyWait);
}
function endOpportunity(s: NecromanceSave, c: Command, actor: Participant, wait: number, skipped = false, advanceTurn = true) {
  const baseWait = R.wait(wait, actor.stats.agi);
  const effectiveWait = actor.role === 'ENEMY'
    ? necromanceBossFrenzyEnemyWait(baseWait, activeBossFrenzyStage(s, s.combat!), T.minimumWait)
    : baseWait;
  const pendingInterrupt = actor.role === 'PROTAGONIST' ? s.combat!.control!.form?.pendingInterrupt : null;
  if (pendingInterrupt) {
    // Provisional P0 borrowed-turn formula: recompute nextAt from max(count, originalHeroNextAt) + wait.
    const baseCount = Math.max(s.combat!.count, pendingInterrupt.originalHeroNextAt);
    actor.nextAt = baseCount + effectiveWait;
    s.combat!.control!.form!.pendingInterrupt = null;
  } else {
    actor.nextAt = s.combat!.count + effectiveWait;
  }
  s.combat!.actionCount++;
  if (s.combat!.control!.form && checkEnd(s, c)) return;
  finishFormOpportunity(s, c, actor, skipped); if (advanceTurn) selectTacticalNext(s, c);
}
function checkEnd(s: NecromanceSave, c: Command) {
  const b = s.combat!, ctrl = b.control!;
  const lost = !alive(s, s.identity.protagonistId) || b.participants.some(p => p.role === 'RESCUE' && !alive(s, p.id));
  const commanderConcedes = b.storyActor?.origin.sourceId === campaignCommanderRules.encounter.origin.sourceId &&
    ctrl.metrics.interrupts >= campaignCommanderRules.resolution.interrupts && ctrl.metrics.heroDamage >= campaignCommanderRules.resolution.heroDamage;
  const won = commanderConcedes || !b.participants.some(p => p.role === 'ENEMY' && alive(s, p.id));
  if (!lost && !won) return false;
  b.outcome = lost ? 'DEFEAT' : 'VICTORY'; b.phase = 'SETTLED'; b.activeId = null; expireDirective(s, c, 'COMBAT_ENDED');
  if (b.outcome === 'VICTORY') settleNecromanceVictory(s, c); else { s.expedition.location = 'SAFE'; s.expedition.id = null; }
  if (ctrl.form) { resetFormBattle(s); ctrl.effects = []; ctrl.statuses = []; }
  else { ctrl.effects = ctrl.effects.filter(e => !e.boundOmenId); }
  if (ctrl.enemyGuard) ctrl.enemyGuard.active = null;
  emit(s, c, 'COMBAT_SETTLED', { encounterId: b.encounterId, outcome: b.outcome, objective: ctrl.objective }); return true;
}
export function selectTacticalNext(s: NecromanceSave, c: Command) {
  const b = s.combat!, ctrl = b.control!; if (checkEnd(s, c)) return;
  const next = b.participants.filter(p => p.role !== 'RESCUE' && alive(s, p.id)).sort((a, z) => a.nextAt - z.nextAt || a.tieKey - z.tieKey)[0];
  if (maybeOpenFormInterruptWindow(s, c, next)) return;
  b.count = next.nextAt; if (ctrl.binding && ctrl.binding.expiresAtCount <= b.count) ctrl.binding = null;
  if (ctrl.enemyGuard?.active && ctrl.enemyGuard.active.expiresAtCount <= b.count) {
    const expired = ctrl.enemyGuard.active;
    const enemyActor = b.participants.find(p => p.role === 'ENEMY');
    ctrl.enemyGuard.active = null;
    emit(s, c, 'ENEMY_GUARD_EXPIRED', {
      actorId: enemyActor?.id ?? null,
      effectId: expired.effectId,
      startedAtCount: expired.startedAtCount,
      expiredAtCount: expired.expiresAtCount,
      count: b.count,
    });
  }
  next.opportunitySeq++; ctrl.skipActorId = null;
  ctrl.effects = ctrl.effects.filter(e => e.boundOmenId ? true : (e.ownerId !== next.id || e.expiresAtOpportunity > next.opportunitySeq));
  if (ctrl.demonJobFollowUp && ctrl.demonJobFollowUp.ownerId === next.id && ctrl.demonJobFollowUp.expiresAtOpportunity <= next.opportunitySeq) {
    ctrl.demonJobFollowUp = null;
  }
  for (const e of ctrl.statuses.filter(e => e.ownerId === next.id).sort((a, z) => a.id.localeCompare(z.id))) {
    if (e.kind === 'STUN' && (e.targetId === next.id || hasAuditedCombat(s))) { if (e.targetId === next.id) ctrl.skipActorId = next.id; }
    else { const target = b.participants.find(p => p.id === e.targetId)!; const r = s.inventory.resourcesByOwner[target.id]; r.hp = Math.max(0, r.hp - e.power); if (r.hp === 0 && target.role === 'UNDEAD') { s.actors.undeadById[target.id].dispersedExpeditionId = s.expedition.id; ctrl.metrics.dispersed++; if (hasFormRuntime(s)) ctrl.effects = ctrl.effects.filter(e => e.targetId !== target.id && e.ownerId !== target.id); if (ctrl.pendingDirective?.actorId === target.id) expireDirective(s, c, 'DISPERSED'); } }
    e.remainingOpportunities--; emit(s, c, 'STATUS_RESOLVED', { actorId: next.id, statusId: e.id, kind: e.kind });
    if (checkEnd(s, c)) return;
  }
  ctrl.statuses = ctrl.statuses.filter(e => e.remainingOpportunities > 0);
  if (!alive(s, next.id)) { selectTacticalNext(s, c); return; }
  if (next.role === 'PROTAGONIST') { ctrl.metrics.heroOpportunities++; if (updateBossFrenzyOnHeroTurn(s, c)) return; } else if (next.role === 'UNDEAD') ctrl.metrics.undeadOpportunities++; else ctrl.metrics.enemyOpportunities++;
  b.activeId = next.id; b.phase = next.role === 'PROTAGONIST' && ctrl.skipActorId !== next.id ? 'WAITING_INPUT' : 'AUTO_PENDING';
}
export type NecromanceTacticalAction = Extract<Operation, { kind: 'ACT_TACTICAL' | 'ACT_FORM' }>;

export function necromanceIntentBreakRemaining(intent: CombatControl['enemyIntent']): number | undefined {
  if (intent?.breakThreshold === undefined) return undefined;
  return intent.broken ? 0 : Math.max(0, intent.breakThreshold - (intent.breakGauge ?? 0));
}

/** Forecast the selected input on an isolated state, including its actual combat RNG and form. */
export function previewNecromanceTacticalAction(save: NecromanceSave, action: NecromanceTacticalAction) {
  const battle = save.combat;
  if (!battle?.control || battle.phase !== 'WAITING_INPUT' || save.world?.manualPause) return undefined;
  const originalIntent = battle.control.enemyIntent;
  const heroId = save.identity.protagonistId;
  const copy = structuredClone(save);
  const command: Command = {
    producerId: 'combat_preview', actionSeq: 1, commandId: `combat_preview_${save.revision}`,
    expectedRevision: save.revision, operation: action,
  };
  const form = action.kind === 'ACT_FORM' ? action : undefined;
  try {
    resolveTacticalInput(copy, command, action.abilityId, action.targetId, action.directive, action.policyChanges,
      form?.mode, form?.strikeBinding);
  } catch (error) {
    if (error instanceof NecromanceContractError) return undefined;
    throw error;
  }

  const nextBattle = copy.combat!;
  const nextIntent = nextBattle.control!.enemyIntent;
  const order = previewNecromanceCombatOrder(copy).map(entry => ({
    ...entry, active: false, previewed: entry.id === heroId,
  }));
  const before = necromanceIntentBreakRemaining(originalIntent);
  const after = necromanceIntentBreakRemaining(nextIntent);
  const interrupted = Boolean(originalIntent && !originalIntent.broken && (nextIntent?.broken || !nextIntent));
  const resolvedActionEvent = copy.events.outbox.slice(save.events.outbox.length).find(e => e.kind === 'ACTION_RESOLVED' && e.payload.actorId === heroId);
  const effect = resolveNecromanceAbility(action.abilityId, save.rules.rulesetVersion).effect;
  const immune = Boolean(originalIntent && !originalIntent.broken && (effect === 'BIND' || effect === 'INTERRUPT') &&
    battle.count < battle.control.interruptImmuneUntil);
  const delayedCounts = typeof resolvedActionEvent?.payload.delayApplied === 'number' ? resolvedActionEvent.payload.delayApplied : 0;
  const gaugeApplied = typeof resolvedActionEvent?.payload.gaugeApplied === 'number' ? resolvedActionEvent.payload.gaugeApplied : 0;
  const delayCapped = resolvedActionEvent?.payload.delayCapped === true;
  const frenzyDelayBlocked = resolvedActionEvent?.payload.frenzyDelayBlocked === true;
  const disruptionConsumed = resolvedActionEvent?.payload.disruptionConsumed === true;
  const healed = typeof resolvedActionEvent?.payload.healed === 'number' ? resolvedActionEvent.payload.healed : 0;
  const aegisOmenBound = resolvedActionEvent?.payload.aegisOmenBound === true;
  const omenReductionBps = typeof resolvedActionEvent?.payload.omenReductionBps === 'number' ? resolvedActionEvent.payload.omenReductionBps : 0;
  const riftFollowUpGranted = resolvedActionEvent?.payload.riftFollowUpGranted === true;
  const brokenBonusTriggeredBps = typeof resolvedActionEvent?.payload.brokenBonusTriggeredBps === 'number' ? resolvedActionEvent.payload.brokenBonusTriggeredBps : 0;
  const oathLinkTriggered = resolvedActionEvent?.payload.oathLinkTriggered === true;
  const outcome = nextBattle.outcome;
  let omenGuard: 'COVERS' | 'EXPIRES' | 'OTHER_TARGET' | 'NO_EFFECT' | undefined;
  if (effect === 'GUARD' && nextIntent && !nextIntent.broken && !outcome) {
    const jobSpec = necromanceDemonFormJobSkillSpec(save.rules.rulesetVersion, action.abilityId);
    const guardTargetId = jobSpec?.partyWideWard ? nextIntent.targetId : action.targetId;
    const guard = nextBattle.control!.effects.find(entry => entry.kind === 'GUARD' && entry.sourceActionId === command.commandId && entry.targetId === guardTargetId);
    const enemyPosition = order.findIndex(entry => entry.role === 'ENEMY');
    const heroPosition = order.findIndex(entry => entry.id === heroId);
    const owner = nextBattle.participants.find(entry => entry.id === heroId)!;
    const previousGuard = battle.control.effects.some(entry => entry.kind === 'GUARD' && entry.targetId === guardTargetId && !entry.boundOmenId);
    omenGuard = guardTargetId !== nextIntent.targetId ? 'OTHER_TARGET'
      : guard && (guard.omenReductionBps ? true : guard.power > 0)
        ? (!guard.boundOmenId && heroPosition < enemyPosition && guard.expiresAtOpportunity <= owner.opportunitySeq + 1) ? 'EXPIRES' : 'COVERS'
        : !previousGuard && heroPosition < enemyPosition ? 'EXPIRES' : 'NO_EFFECT';
  }
  return {
    order, outcome, interrupted, immune, omenGuard,
    effectTooLate: immune && battle.control.interruptImmuneUntil > originalIntent!.resolveAt,
    intent: nextIntent,
    breakRemaining: after,
    breakRemoved: before !== undefined && after !== undefined ? before - after : undefined,
    weakPointOpen: Boolean(nextBattle.control!.breakWeakPoint),
    spAfter: copy.inventory.resourcesByOwner[heroId].sp,
    ...(delayedCounts > 0 ? { delayedCounts } : {}),
    ...(gaugeApplied > 0 ? { gaugeApplied } : {}),
    ...(delayCapped ? { delayCapped: true } : {}),
    ...(frenzyDelayBlocked ? { frenzyDelayBlocked: true } : {}),
    ...(disruptionConsumed ? { disruptionConsumed: true } : {}),
    ...(healed > 0 ? { healed } : {}),
    ...(aegisOmenBound ? { aegisOmenBound: true, omenReductionBps } : {}),
    ...(riftFollowUpGranted ? { riftFollowUpGranted: true } : {}),
    ...(brokenBonusTriggeredBps > 0 ? { brokenBonusTriggeredBps } : {}),
    ...(oathLinkTriggered ? { oathLinkTriggered: true } : {}),
  };
}

export interface CombatTimelineEntry {
  readonly id: string;
  readonly role: Participant['role'];
  readonly nextAt: number;
  readonly active: boolean;
  readonly previewed: boolean;
  readonly interrupted?: boolean;
}
/** Forecast FORM_ACTIVATE on an isolated state without mutating live combat or RNG. */
export function previewNecromanceFormActivation(save: NecromanceSave, windowId?: string) {
  const win = activeFormActivationWindow(save);
  const effectiveWindowId = windowId ?? win?.windowId;
  if (!win || !effectiveWindowId || formActivateUnavailable(save, effectiveWindowId) !== null) return undefined;
  const copy = structuredClone(save);
  const heroId = copy.identity.protagonistId;
  const originalHeroNextAt = copy.combat!.participants.find(p => p.id === heroId)!.nextAt;
  const tuning = necromanceFormTuningForVersion(copy.rules.rulesetVersion);
  const command: Command = {
    producerId: 'form_preview',
    actionSeq: 1,
    commandId: `form_preview_${save.revision}`,
    expectedRevision: save.revision,
    operation: { kind: 'FORM_ACTIVATE', windowId: effectiveWindowId },
  };
  try {
    applyFormActivate(copy, command, effectiveWindowId);
  } catch (error) {
    if (error instanceof NecromanceContractError) return undefined;
    throw error;
  }
  const activeState = copy.combat!.control!.form!.state;
  return {
    windowId: effectiveWindowId,
    trigger: win.trigger,
    interrupted: win.isInterrupt,
    activationSp: tuning.activationSp,
    spAfter: copy.inventory.resourcesByOwner[heroId].sp,
    remainingOpportunities: activeState.kind === 'ACTIVE' ? activeState.remainingOpportunities : 0,
    originalHeroNextAt,
    order: previewNecromanceCombatOrder(copy),
  };
}
/** Compute display-only turn order without mutating combat state; optionally previews protagonist's nextAt for abilityId. */
export function previewNecromanceCombatOrder(save: NecromanceSave, abilityId?: string): CombatTimelineEntry[] {
  const battle = save.combat;
  if (!battle || battle.phase === 'SETTLED') return [];
  const alive = battle.participants.filter(actor => actor.role !== 'RESCUE' && (save.inventory.resourcesByOwner[actor.id]?.hp ?? 0) > 0);
  const pendingInterrupt = battle.control?.form?.pendingInterrupt ?? null;
  const canPreview = Boolean(abilityId) && battle.phase === 'WAITING_INPUT' && !save.world?.manualPause;
  let previewNextAt: number | null = null;
  if (canPreview && abilityId) {
    const protagonist = alive.find(actor => actor.role === 'PROTAGONIST');
    if (protagonist) {
      try {
        // The preview has no chosen target or form operation yet.
        const available = !hasBattleRedesignStage1(save) || alive.some(target =>
          abilityUnavailable(save, protagonist.id, abilityId, target.id, false, !hasFormInterruptRuntime(save)) === null);
        if (available) {
          const wait = R.wait(resolveNecromanceAbility(abilityId, save.rules.rulesetVersion).nextWait, protagonist.stats.agi);
          const baseCount = pendingInterrupt
            ? Math.max(battle.count, pendingInterrupt.originalHeroNextAt)
            : battle.count;
          previewNextAt = baseCount + wait;
        }
      } catch {
        previewNextAt = null;
      }
    }
  }
  const isPreview = previewNextAt !== null;
  if (pendingInterrupt && !isPreview && battle.phase === 'WAITING_INPUT') {
    const protagonist = alive.find(actor => actor.role === 'PROTAGONIST');
    const others = alive
      .filter(actor => actor.role !== 'PROTAGONIST')
      .map(actor => ({
        id: actor.id,
        role: actor.role,
        tieKey: actor.tieKey,
        nextAt: actor.nextAt,
        active: false,
        previewed: false,
      }))
      .sort((a, b) => a.nextAt - b.nextAt || a.tieKey - b.tieKey)
      .map(({ id, role, nextAt, active, previewed }) => ({ id, role, nextAt, active, previewed }));
    return protagonist
      ? [{ id: protagonist.id, role: protagonist.role, nextAt: battle.count, active: true, previewed: false, interrupted: true }, ...others]
      : others;
  }
  return alive
    .map(actor => ({
      id: actor.id,
      role: actor.role,
      tieKey: actor.tieKey,
      nextAt: isPreview && actor.role === 'PROTAGONIST' ? previewNextAt! : actor.nextAt,
      active: !isPreview && battle.phase !== 'FORM_WINDOW' && actor.id === battle.activeId,
      previewed: isPreview && actor.role === 'PROTAGONIST',
    }))
    .sort((a, b) => a.nextAt - b.nextAt || a.tieKey - b.tieKey)
    .map(({ id, role, nextAt, active, previewed }) => ({ id, role, nextAt, active, previewed }));
}
