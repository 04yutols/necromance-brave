import {
  executionTuning,
  hasNecromanceBattleRedesignStage1,
  hasNecromanceBossBreak,
  hasNecromanceWedgeRedesign,
  necromanceDemonFormJobSkillSpec,
  necromanceDemonFormJobSkillsForVersion,
  necromanceFormTuningForVersion,
  NecromanceExecutionRules as R,
  NecromanceRules as F,
} from '@necromance/cardinal-engine';
import {
  activeFormActivationWindow,
  canActivateForm,
  estimateNecromanceAbilityExpectedDamage,
  estimateNecromanceHeroNextNextTurnAt,
  formActionUnavailable,
  hasFormInterruptRuntime,
  abilityUnavailable,
  actorStats18,
  hasEquipmentStats,
  predictNecromanceUndeadAction,
  resolveNecromanceHitDamage,
} from '@necromance/core-runtime';
import type { NecromanceSave, Operation, OpeningBalanceCandidate } from '@necromance/core-runtime';

export const openingBalancePolicies = ['spam', 'skill', 'reactive'] as const;
// 'order' is a measurement-only policy added 2027-01-02 to isolate why
// orderUses was 0 in every measured battle: no existing policy ever selects
// a *_ORDER support skill, so the zero was a policy artifact, not a counting
// or legality failure. It behaves exactly like 'skill' except that it casts
// the equipped order skill on a fixed cadence (see below). Existing policies
// are unchanged so past measurements stay comparable.
export const extendedCombatPolicies = [...openingBalancePolicies, 'mixed', 'guard', 'order'] as const;
export type OpeningBalancePolicy = typeof openingBalancePolicies[number];
export type CombatPolicy = typeof extendedCombatPolicies[number];
export type DemonFormPolicyMode = 'auto' | 'pass' | 'common-only' | 'wedge-spam';
export interface OpeningBalancePolicyOptions {
  readonly demonFormMode?: DemonFormPolicyMode;
}

// DisplayBattle shows the enemy's HP, species name and location/depth. The
// species ID backs that name. Published encounter rules give the same defense
// for NORMAL and ELITE at this depth, independent of encounter HP/ATK tuning.
// Using the larger value also remains conservative if rank defense diverges.
function basicAttackEstimate(s: NecromanceSave, evaluateCritical: boolean, candidate?: OpeningBalanceCandidate) {
  const battle = s.combat!;
  const { rulesetVersion } = s.rules;
  const enemyTarget = battle.definition.enemyTarget ?? battle.definition.speciesId;
  const defense = Math.max(...(['NORMAL', 'ELITE'] as const)
    .map(rank => R.encounter(battle.depth, enemyTarget, rank, undefined, rulesetVersion).def));

  // Reconstruct the hero's offense and critical stats from their own equipment,
  // growth and link allocation (preparation UI), plus the basic ability rules.
  // Ignore any hidden positive support. Friendly guard skills cannot target
  // enemies (NecromanceCombat); enemy self-guard applies reductionBps if active.
  // The basic action uses KEEP, so binding release does not modify its power.
  const basic = F.calculateAbility('NRA_HERO_ATTACK', s.progression, s.inventory.weapon.depth);
  const stats = (hasEquipmentStats(s, candidate))
    ? actorStats18(s, s.identity.protagonistId, candidate) : undefined;
  const power = stats ? Math.floor(stats.patk * basic.potencyBps / 10000) : basic.rawPower;
  const { damageMinBps, damageMaxBps } = executionTuning;
  const critical = evaluateCritical ? stats : undefined;
  const applyEnemyGuard = (raw: number) => {
    const active = battle.control?.enemyGuard?.active;
    if (!active || active.expiresAtCount <= battle.count) return raw;
    return Math.max(1, Math.floor(raw * (10000 - active.reductionBps) / 10000));
  };
  const minimum = applyEnemyGuard(resolveNecromanceHitDamage(power, defense, damageMinBps, critical));
  if (!critical || critical.critRateBps <= 0) return minimum;
  // Damage is monotone within each branch. Also test the first noncritical roll.
  const firstNoncritical = damageMinBps + Math.ceil(critical.critRateBps / 10);
  return firstNoncritical > damageMaxBps ? minimum
    : Math.min(minimum, applyEnemyGuard(resolveNecromanceHitDamage(power, defense, firstNoncritical, critical)));
}

export function openingBalancePolicy(
  policy: CombatPolicy,
  candidate?: OpeningBalanceCandidate,
  options?: OpeningBalancePolicyOptions,
) {
  let respondedTo: string | undefined;
  const demonFormMode: DemonFormPolicyMode = options?.demonFormMode ?? 'auto';
  return (s: NecromanceSave): Operation => {
    const battle = s.combat!;
    const control = battle.control!;
    const hero = battle.participants.find(p => p.id === s.identity.protagonistId)!;
    const enemy = battle.participants.find(p => p.role === 'ENEMY' && s.inventory.resourcesByOwner[p.id].hp > 0)!;
    const attack = 'NRA_HERO_ATTACK';
    const act = (abilityId: string, targetId = enemy.id): Operation => ({ kind: 'ACT', abilityId, targetId });
    const actForm = (abilityId: string, targetId = enemy.id, mode: 'NONE' | 'ACTIVATE' | 'DISMISS' = 'NONE'): Operation =>
      ({ kind: 'ACT_FORM', mode, abilityId, targetId, directive: null, policyChanges: {}, strikeBinding: 'KEEP' });
    const legal = (abilityId: string, targetId = enemy.id) => !abilityUnavailable(s, hero.id, abilityId, targetId, true, false, candidate);
    const isJobFormEnabled = Boolean(s.progression.jobs && s.progression.formLearning?.sourceResultId === 'STANDARD_JOB_FORM');
    const interruptRuntime = hasFormInterruptRuntime(s);
    const intent = control.enemyIntent;
    const unbrokenIntent = Boolean(intent && !intent.broken && intent.resolveAt >= battle.count);
    const aliveAllies = battle.participants.filter(
      p => (p.role === 'PROTAGONIST' || p.role === 'UNDEAD') && (s.inventory.resourcesByOwner[p.id]?.hp ?? 0) > 0,
    );
    const aliveUndead = aliveAllies.filter(p => p.role === 'UNDEAD');
    const heroRes = s.inventory.resourcesByOwner[hero.id];
    const shouldActivateInterruptForm = (trigger: 'READY_BEFORE_AUTO' | 'OMEN_BEFORE_RESOLVE' | 'HERO_TURN') => {
      if (!isJobFormEnabled || policy === 'spam' || demonFormMode === 'pass') return false;
      const jobId = s.progression.jobs!.current;
      const tuning = necromanceFormTuningForVersion(s.rules.rulesetVersion);
      const useCommonOnly = demonFormMode === 'common-only';
      const minSkillSp = useCommonOnly
        ? F.ability('NRA_DEMON_STRIKE').spCost
        : (
          necromanceDemonFormJobSkillsForVersion(s.rules.rulesetVersion).byJobId[jobId]
            ?.reduce((min, sk) => Math.min(min, sk.spCost), 24)
            ?? (jobId === 'SOUL_MARSHAL' && aliveUndead.length > 0 ? 18 : 20)
        );
      if (heroRes.sp < tuning.activationSp + minSkillSp) return false;
      if (
        useCommonOnly ||
        jobId === 'BREAKER_KNIGHT' ||
        jobId === 'SOUL_MARSHAL' ||
        jobId === 'WARRIOR' ||
        jobId === 'MAGE' ||
        jobId === 'GHOST_GENERAL' ||
        jobId === 'SOUL_MASTER' ||
        jobId === 'OATH_HERO' ||
        jobId === 'NETHER_GRAND_GENERAL' ||
        jobId === 'SOUL_ARMY_COMMANDER' ||
        jobId === 'OATH_CHAMPION'
      ) return true;
      if (jobId === 'RIFT_KNIGHT' || jobId === 'RIFT_SAINT') {
        const cleaveAbilityId = jobId === 'RIFT_SAINT' ? 'NRA_DEMON_JOB_RIFT_SAINT_CLEAVE' : 'NRA_DEMON_JOB_RIFT_CLEAVE';
        const brokenOrWeak = Boolean(intent?.broken || control.breakWeakPoint?.targetId === enemy.id);
        if (brokenOrWeak || !unbrokenIntent) return true;
        // During an unbroken omen, save activation for the post-break weak-point punish unless this hit breaks now.
        if (trigger === 'OMEN_BEFORE_RESOLVE' && intent?.breakThreshold !== undefined) {
          const remaining = Math.max(0, intent.breakThreshold - (intent.breakGauge ?? 0));
          const est = estimateNecromanceAbilityExpectedDamage(s, hero.id, cleaveAbilityId, enemy.id, 0);
          return remaining > 0 && est >= remaining;
        }
        return false;
      }
      if (jobId === 'WEDGE' || jobId === 'TIME_WARDEN' || jobId === 'CHRONO_SEVERER') {
        const bindAbilityId = jobId === 'CHRONO_SEVERER'
          ? 'NRA_DEMON_JOB_CHRONO_SEVER'
          : jobId === 'TIME_WARDEN'
            ? 'NRA_DEMON_JOB_CHRONO_CHAINS'
            : 'NRA_DEMON_JOB_ECLIPSE_WEDGE';
        const wedgeRedesign = hasNecromanceWedgeRedesign(s.rules.rulesetVersion);
        if (wedgeRedesign) {
          // Chrono Severer may cast outside an omen as a fast magic attack,
          // so activation is not saved only for the disruption window.
          if (jobId === 'CHRONO_SEVERER' && !unbrokenIntent) return true;
          if (!unbrokenIntent || !intent) return false;
          const bindLegal = !abilityUnavailable(s, hero.id, bindAbilityId, enemy.id, false, true, candidate, true);
          return demonFormMode === 'wedge-spam' ? true : bindLegal;
        }
        if (trigger === 'OMEN_BEFORE_RESOLVE') return true;
        if (!unbrokenIntent || !intent) return false;
        const catalog = necromanceDemonFormJobSkillsForVersion(s.rules.rulesetVersion);
        const omenId = intent.omenId ?? '';
        const usedDelays = omenId ? (control.form?.omenDelayCounts?.[omenId] ?? 0) : 0;
        return demonFormMode === 'wedge-spam' || (usedDelays < catalog.sharedOmenDelayCap && battle.count >= control.interruptImmuneUntil);
      }
      if (jobId === 'WARDEN') {
        const shieldSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, 'NRA_DEMON_JOB_DEMON_SHIELD');
        if (!shieldSpec) return true;
        const omenTargetAlive = Boolean(unbrokenIntent && intent && (s.inventory.resourcesByOwner[intent.targetId]?.hp ?? 0) > 0);
        const canOmenShield = omenTargetAlive && intent
          ? !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_DEMON_SHIELD', intent.targetId, false, true, candidate)
          : false;
        if (policy === 'guard') return true;
        if (trigger === 'OMEN_BEFORE_RESOLVE') return canOmenShield;
        if (trigger === 'HERO_TURN' && canOmenShield && intent) {
          const nextHeroAt = battle.count + R.wait(shieldSpec.nextWait, hero.stats.agi);
          return nextHeroAt > intent.resolveAt || (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
        }
        return false;
      }
      if (jobId === 'SANCTUARY' || jobId === 'SANCTUARY_GUARDIAN') {
        const sancAbilityId = jobId === 'SANCTUARY_GUARDIAN' ? 'NRA_DEMON_JOB_NETHER_BASTION' : 'NRA_DEMON_JOB_NETHER_SANCTUARY';
        const sancSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, sancAbilityId);
        if (!sancSpec) return true;
        const canSanc = !abilityUnavailable(s, hero.id, sancAbilityId, hero.id, false, true, candidate);
        if (policy === 'guard') return canSanc;
        if (trigger === 'OMEN_BEFORE_RESOLVE') return Boolean(unbrokenIntent && canSanc);
        if (trigger === 'HERO_TURN') {
          if (unbrokenIntent && intent && canSanc) {
            const nextHeroAt = battle.count + R.wait(sancSpec.nextWait, hero.stats.agi);
            const coversIntent = nextHeroAt > intent.resolveAt || (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
            if (coversIntent) return true;
          }
          if (heroRes.hp * 100 <= hero.stats.maxHp * 75) return canSanc;
          return canSanc && aliveUndead.some(u => (s.inventory.resourcesByOwner[u.id]?.hp ?? 0) * 100 <= u.stats.maxHp * 65);
        }
        if (heroRes.hp * 100 <= hero.stats.maxHp * 72) return canSanc;
        return canSanc && aliveUndead.some(u => (s.inventory.resourcesByOwner[u.id]?.hp ?? 0) * 100 <= u.stats.maxHp * 60);
      }
      if (jobId === 'HEALER') {
        const aegisSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, 'NRA_DEMON_JOB_AEGIS_WARD');
        if (aegisSpec && (aegisSpec.omenWardReductionBps ?? 0) > 0 && policy !== 'guard') {
          const omenTargetAlive = Boolean(unbrokenIntent && intent && (s.inventory.resourcesByOwner[intent.targetId]?.hp ?? 0) > 0);
          const canOmenWard = omenTargetAlive && intent
            ? !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_AEGIS_WARD', intent.targetId, false, true, candidate)
            : false;
          if (trigger === 'OMEN_BEFORE_RESOLVE') return canOmenWard;
          if (trigger === 'HERO_TURN') {
            if (canOmenWard && intent) {
              const nextHeroAt = battle.count + R.wait(aegisSpec.nextWait, hero.stats.agi);
              const coversIntent = nextHeroAt > intent.resolveAt || (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
              if (coversIntent) return true;
            }
            if (heroRes.hp * 100 <= hero.stats.maxHp * 75) return true;
            return aliveUndead.some(u => (s.inventory.resourcesByOwner[u.id]?.hp ?? 0) * 100 <= u.stats.maxHp * 60);
          }
          // READY_BEFORE_AUTO: activate only if hero or undead already needs healing; otherwise save interrupt for OMEN_BEFORE_RESOLVE.
          if (heroRes.hp * 100 <= hero.stats.maxHp * 72) return true;
          return aliveUndead.some(u => (s.inventory.resourcesByOwner[u.id]?.hp ?? 0) * 100 <= u.stats.maxHp * 55);
        }
        if (trigger === 'OMEN_BEFORE_RESOLVE' || unbrokenIntent || policy === 'guard') return true;
        if (heroRes.hp * 100 <= hero.stats.maxHp * 85) return true;
        return aliveUndead.some(u => (s.inventory.resourcesByOwner[u.id]?.hp ?? 0) * 100 <= u.stats.maxHp * 75);
      }
      return true;
    };

    if (battle.phase === 'FORM_WINDOW') {
      const win = activeFormActivationWindow(s)!;
      if (canActivateForm(s, win.windowId) && shouldActivateInterruptForm(win.trigger)) {
        return { kind: 'FORM_ACTIVATE', windowId: win.windowId };
      }
      return { kind: 'FORM_PASS', windowId: win.windowId };
    }

    if (policy === 'spam') return act(attack);

    if (interruptRuntime && isJobFormEnabled) {
      const form = control.form?.state;
      if (form?.kind === 'READY') {
        const ownWin = activeFormActivationWindow(s);
        if (ownWin && canActivateForm(s, ownWin.windowId) && shouldActivateInterruptForm(ownWin.trigger)) {
          return { kind: 'FORM_ACTIVATE', windowId: ownWin.windowId };
        }
      }
      if (form?.kind === 'ACTIVE') {
        const jobId = s.progression.jobs!.current;
        if (demonFormMode === 'common-only') {
          if (policy === 'guard') {
            const targetId = unbrokenIntent && intent && (s.inventory.resourcesByOwner[intent.targetId]?.hp ?? 0) > 0
              ? intent.targetId
              : hero.id;
            if (!abilityUnavailable(s, hero.id, 'NRA_DEMON_GUARD', targetId, true, true, candidate)) {
              return actForm('NRA_DEMON_GUARD', targetId, 'NONE');
            }
          } else if (!abilityUnavailable(s, hero.id, 'NRA_DEMON_STRIKE', enemy.id, true, true, candidate)) {
            return actForm('NRA_DEMON_STRIKE', enemy.id, 'NONE');
          }
        } else if (jobId === 'WARRIOR') {
          if (!abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_DEMON_BLADE', enemy.id, true, true, candidate)) {
            return actForm('NRA_DEMON_JOB_DEMON_BLADE', enemy.id, 'NONE');
          }
        } else if (jobId === 'MAGE') {
          if (!abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_NETHER_FLAME', enemy.id, true, true, candidate)) {
            return actForm('NRA_DEMON_JOB_NETHER_FLAME', enemy.id, 'NONE');
          }
        } else if (jobId === 'WARDEN') {
          const shieldSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, 'NRA_DEMON_JOB_DEMON_SHIELD');
          if (shieldSpec) {
            const omenTargetAlive = Boolean(unbrokenIntent && intent && (s.inventory.resourcesByOwner[intent.targetId]?.hp ?? 0) > 0);
            if (omenTargetAlive && intent) {
              const nextHeroAt = battle.count + R.wait(shieldSpec.nextWait, hero.stats.agi);
              const coversIntent = Boolean(control.form?.pendingInterrupt) ||
                nextHeroAt > intent.resolveAt ||
                (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
              const hasOmenWard = control.effects.some(e => e.boundOmenId && e.boundOmenId === intent.omenId && e.targetId === intent.targetId);
              if (coversIntent && !hasOmenWard && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_DEMON_SHIELD', intent.targetId, true, true, candidate)) {
                return actForm('NRA_DEMON_JOB_DEMON_SHIELD', intent.targetId, 'NONE');
              }
            }
            if (policy === 'guard' && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_DEMON_SHIELD', hero.id, true, true, candidate)) {
              const alreadyGuarded = control.effects.some(e => e.sourceAbilityId === 'NRA_DEMON_JOB_DEMON_SHIELD' && e.targetId === hero.id);
              if (!alreadyGuarded) return actForm('NRA_DEMON_JOB_DEMON_SHIELD', hero.id, 'NONE');
            }
          }
        } else if (jobId === 'RIFT_KNIGHT' || jobId === 'RIFT_SAINT') {
          const cleaveAbilityId = jobId === 'RIFT_SAINT' ? 'NRA_DEMON_JOB_RIFT_SAINT_CLEAVE' : 'NRA_DEMON_JOB_RIFT_CLEAVE';
          if (!abilityUnavailable(s, hero.id, cleaveAbilityId, enemy.id, true, true, candidate)) {
            const brokenOrWeak = Boolean(intent?.broken || control.breakWeakPoint?.targetId === enemy.id);
            if (brokenOrWeak || !unbrokenIntent || form.remainingOpportunities <= 1) {
              return actForm(cleaveAbilityId, enemy.id, 'NONE');
            }
          }
        } else if (jobId === 'GHOST_GENERAL' || jobId === 'NETHER_GRAND_GENERAL') {
          const formAbilityId = jobId === 'NETHER_GRAND_GENERAL' ? 'NRA_DEMON_JOB_NETHER_GRAND_FORMATION' : 'NRA_DEMON_JOB_PHANTOM_FORMATION';
          if (!abilityUnavailable(s, hero.id, formAbilityId, enemy.id, true, true, candidate)) {
            return actForm(formAbilityId, enemy.id, 'NONE');
          }
        } else if (jobId === 'OATH_HERO' || jobId === 'OATH_CHAMPION') {
          const oathAbilityId = jobId === 'OATH_CHAMPION' ? 'NRA_DEMON_JOB_OATH_CHAIN_STRIKE' : 'NRA_DEMON_JOB_OATH_TWIN_STRIKE';
          if (!abilityUnavailable(s, hero.id, oathAbilityId, enemy.id, true, true, candidate)) {
            return actForm(oathAbilityId, enemy.id, 'NONE');
          }
        } else if (jobId === 'TIME_WARDEN' || jobId === 'CHRONO_SEVERER') {
          const bindAbilityId = jobId === 'CHRONO_SEVERER' ? 'NRA_DEMON_JOB_CHRONO_SEVER' : 'NRA_DEMON_JOB_CHRONO_CHAINS';
          // Chrono Severer also casts outside an omen (magic attack, no delay/gauge);
          // Time Warden keeps the omen-only disruption timing.
          const castable = jobId === 'CHRONO_SEVERER' ? true : Boolean(unbrokenIntent && intent);
          if (castable && !abilityUnavailable(s, hero.id, bindAbilityId, enemy.id, true, true, candidate)) {
            return actForm(bindAbilityId, enemy.id, 'NONE');
          }
        } else if (jobId === 'SANCTUARY' || jobId === 'SANCTUARY_GUARDIAN') {
          const sancAbilityId = jobId === 'SANCTUARY_GUARDIAN' ? 'NRA_DEMON_JOB_NETHER_BASTION' : 'NRA_DEMON_JOB_NETHER_SANCTUARY';
          const sancSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, sancAbilityId);
          if (sancSpec && !abilityUnavailable(s, hero.id, sancAbilityId, hero.id, true, true, candidate)) {
            let shouldCast = policy === 'guard';
            if (!shouldCast && unbrokenIntent && intent) {
              const nextHeroAt = battle.count + R.wait(sancSpec.nextWait, hero.stats.agi);
              const coversIntent = Boolean(control.form?.pendingInterrupt) ||
                nextHeroAt > intent.resolveAt ||
                (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
              const hasOmenWard = control.effects.some(e => e.boundOmenId && e.boundOmenId === intent.omenId);
              if (coversIntent && !hasOmenWard) shouldCast = true;
            }
            if (!shouldCast && (heroRes.hp * 100 <= hero.stats.maxHp * 78 || aliveUndead.some(u => (s.inventory.resourcesByOwner[u.id]?.hp ?? 0) * 100 <= u.stats.maxHp * 65))) {
              shouldCast = true;
            }
            if (shouldCast) {
              return actForm(sancAbilityId, hero.id, 'NONE');
            }
          }
        } else if (jobId === 'SOUL_MASTER' || jobId === 'SOUL_ARMY_COMMANDER') {
          const cmdAbilityId = jobId === 'SOUL_ARMY_COMMANDER' ? 'NRA_DEMON_JOB_SOUL_ARMY_DECREE' : 'NRA_DEMON_JOB_UNDEAD_COMMAND';
          const lanceAbilityId = jobId === 'SOUL_ARMY_COMMANDER' ? 'NRA_DEMON_JOB_SOUL_ARMY_LANCE' : 'NRA_DEMON_JOB_COMMAND_LANCE';
          const cmdSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, cmdAbilityId);
          const lanceSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, lanceAbilityId);
          const boostedIds = new Set(
            control.effects.filter(e => e.kind === 'SUPPORT' && e.consumeOnAttack).map(e => e.targetId),
          );
          if (cmdSpec) {
            const bonusBps = cmdSpec.attackBonusBps ?? 4500;
            const maxTargets = cmdSpec.maxTargets ?? 3;
            const heroNextNextAt = estimateNecromanceHeroNextNextTurnAt(s, cmdAbilityId);
            const candidates = aliveUndead
              .filter(u => !boostedIds.has(u.id))
              .map(u => {
                const stunned = control.skipActorId === u.id ||
                  control.statuses.some(st => st.kind === 'STUN' && st.targetId === u.id && st.remainingOpportunities > 0);
                const pred = stunned ? null : predictNecromanceUndeadAction(s, u.id);
                const predAbility = pred ? F.ability(pred.abilityId) : null;
                const isDamage = Boolean(pred && predAbility?.effect === 'DAMAGE');
                const beforeHeroNextNext = isDamage && u.nextAt < heroNextNextAt;
                const deltaDmg = beforeHeroNextNext
                  ? Math.max(0,
                    estimateNecromanceAbilityExpectedDamage(s, u.id, pred!.abilityId, enemy.id, bonusBps) -
                    estimateNecromanceAbilityExpectedDamage(s, u.id, pred!.abilityId, enemy.id, 0))
                  : 0;
                return { u, beforeHeroNextNext, deltaDmg };
              })
              .filter(c => c.beforeHeroNextNext && c.deltaDmg > 0)
              .sort((a, z) => z.deltaDmg - a.deltaDmg || a.u.nextAt - z.u.nextAt || a.u.tieKey - z.u.tieKey);

            const totalCmdDelta = candidates.slice(0, maxTargets).reduce((sum, c) => sum + c.deltaDmg, 0);
            const lanceDmg = lanceSpec
              ? estimateNecromanceAbilityExpectedDamage(s, hero.id, lanceAbilityId, enemy.id, 0)
              : 0;
            const lanceCanExecute = !abilityUnavailable(s, hero.id, lanceAbilityId, enemy.id, true, true, candidate);
            const cmdCanExecute = candidates.length > 0 &&
              !abilityUnavailable(s, hero.id, cmdAbilityId, candidates[0].u.id, true, true, candidate);

            const cmdRate = cmdSpec.nextWait > 0 ? totalCmdDelta / cmdSpec.nextWait : totalCmdDelta;
            const lanceRate = lanceSpec && lanceSpec.nextWait > 0 ? lanceDmg / lanceSpec.nextWait : lanceDmg;

            if (cmdCanExecute && (cmdRate >= lanceRate || !lanceCanExecute)) {
              return actForm(cmdAbilityId, candidates[0].u.id, 'NONE');
            }
            if (lanceCanExecute) {
              return actForm(lanceAbilityId, enemy.id, 'NONE');
            }
            if (cmdCanExecute) {
              return actForm(cmdAbilityId, candidates[0].u.id, 'NONE');
            }
          }
        } else if (jobId === 'BREAKER_KNIGHT') {
          if (!abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_RIFT_GREATSWORD', enemy.id, true, true, candidate)) {
            return actForm('NRA_DEMON_JOB_RIFT_GREATSWORD', enemy.id, 'NONE');
          }
        } else if (jobId === 'SOUL_MARSHAL') {
          const decreeSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, 'NRA_DEMON_JOB_NETHER_DECREE');
          const boltSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, 'NRA_DEMON_JOB_SOUL_BOLT');
          const decreedIds = new Set(
            control.effects.filter(e => e.sourceAbilityId === 'NRA_DEMON_JOB_NETHER_DECREE').map(e => e.targetId),
          );
          if (decreeSpec?.noRefreshOnRecast) {
            const bonusBps = decreeSpec.attackBonusBps ?? 7000;
            const maxTargets = decreeSpec.maxTargets ?? 1;
            const heroNextNextAt = estimateNecromanceHeroNextNextTurnAt(s, 'NRA_DEMON_JOB_NETHER_DECREE');
            const candidates = aliveUndead
              .filter(u => !decreedIds.has(u.id))
              .map(u => {
                const stunned = control.skipActorId === u.id ||
                  control.statuses.some(st => st.kind === 'STUN' && st.targetId === u.id && st.remainingOpportunities > 0);
                const pred = stunned ? null : predictNecromanceUndeadAction(s, u.id);
                const predAbility = pred ? F.ability(pred.abilityId) : null;
                const isDamage = Boolean(pred && predAbility?.effect === 'DAMAGE');
                const beforeHeroNextNext = isDamage && u.nextAt < heroNextNextAt;
                const deltaDmg = beforeHeroNextNext
                  ? Math.max(0,
                    estimateNecromanceAbilityExpectedDamage(s, u.id, pred!.abilityId, enemy.id, bonusBps) -
                    estimateNecromanceAbilityExpectedDamage(s, u.id, pred!.abilityId, enemy.id, 0))
                  : 0;
                return { u, beforeHeroNextNext, deltaDmg };
              })
              .filter(c => c.beforeHeroNextNext && c.deltaDmg > 0)
              .sort((a, z) => z.deltaDmg - a.deltaDmg || a.u.nextAt - z.u.nextAt || a.u.tieKey - z.u.tieKey);

            const totalDecreeDelta = candidates.slice(0, maxTargets).reduce((sum, c) => sum + c.deltaDmg, 0);
            const boltDmg = boltSpec
              ? estimateNecromanceAbilityExpectedDamage(s, hero.id, 'NRA_DEMON_JOB_SOUL_BOLT', enemy.id, 0)
              : 0;
            const boltCanExecute = !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_SOUL_BOLT', enemy.id, true, true, candidate);
            const decreeCanExecute = candidates.length > 0 &&
              !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_NETHER_DECREE', candidates[0].u.id, true, true, candidate);

            // If Soul Bolt immediately breaks an active omen, prefer securing the break.
            const breakRemaining = unbrokenIntent && intent?.breakThreshold !== undefined
              ? Math.max(0, intent.breakThreshold - (intent.breakGauge ?? 0))
              : 0;
            const boltBreakTotal = boltSpec && unbrokenIntent && intent?.breakThreshold !== undefined
              ? boltDmg + Math.floor(intent.breakThreshold * (boltSpec.breakBonusBps ?? 0) / 10000)
              : 0;
            const boltBreaksNow = boltCanExecute && breakRemaining > 0 && boltBreakTotal >= breakRemaining;

            const decreeRate = decreeSpec.nextWait > 0 ? totalDecreeDelta / decreeSpec.nextWait : totalDecreeDelta;
            const boltRate = boltSpec && boltSpec.nextWait > 0 ? boltDmg / boltSpec.nextWait : boltDmg;

            if (!boltBreaksNow && decreeCanExecute && (decreeRate >= boltRate || !boltCanExecute)) {
              return actForm('NRA_DEMON_JOB_NETHER_DECREE', candidates[0].u.id, 'NONE');
            }
            if (boltCanExecute) {
              return actForm('NRA_DEMON_JOB_SOUL_BOLT', enemy.id, 'NONE');
            }
            if (decreeCanExecute) {
              return actForm('NRA_DEMON_JOB_NETHER_DECREE', candidates[0].u.id, 'NONE');
            }
          } else {
            const atkOf = (p: typeof aliveUndead[number]) => p.stats18?.patk ?? p.stats.atk;
            const maxUndeadAtk = aliveUndead.reduce((m, u) => Math.max(m, atkOf(u)), 0);
            const unbuffedAttackers = aliveUndead
              .filter(u => !decreedIds.has(u.id) && atkOf(u) * 100 >= maxUndeadAtk * 85)
              .sort((a, z) => atkOf(z) - atkOf(a) || a.nextAt - z.nextAt || a.tieKey - z.tieKey);
            if (unbuffedAttackers.length > 0 && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_NETHER_DECREE', unbuffedAttackers[0].id, true, true, candidate)) {
              return actForm('NRA_DEMON_JOB_NETHER_DECREE', unbuffedAttackers[0].id, 'NONE');
            }
            if (!abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_SOUL_BOLT', enemy.id, true, true, candidate)) {
              return actForm('NRA_DEMON_JOB_SOUL_BOLT', enemy.id, 'NONE');
            }
            const anyUnbuffed = aliveUndead
              .filter(u => !decreedIds.has(u.id))
              .sort((a, z) => atkOf(z) - atkOf(a) || a.nextAt - z.nextAt || a.tieKey - z.tieKey)[0];
            if (anyUnbuffed && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_NETHER_DECREE', anyUnbuffed.id, true, true, candidate)) {
              return actForm('NRA_DEMON_JOB_NETHER_DECREE', anyUnbuffed.id, 'NONE');
            }
          }
        } else if (jobId === 'WEDGE') {
          if (unbrokenIntent && intent && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_ECLIPSE_WEDGE', enemy.id, true, true, candidate)) {
            if (hasNecromanceWedgeRedesign(s.rules.rulesetVersion)) {
              return actForm('NRA_DEMON_JOB_ECLIPSE_WEDGE', enemy.id, 'NONE');
            }
            const catalog = necromanceDemonFormJobSkillsForVersion(s.rules.rulesetVersion);
            const omenId = intent.omenId ?? '';
            const usedDelays = omenId ? (control.form?.omenDelayCounts?.[omenId] ?? 0) : 0;
            const canDelay = usedDelays < catalog.sharedOmenDelayCap && battle.count >= control.interruptImmuneUntil;
            if (demonFormMode === 'wedge-spam' || canDelay) {
              return actForm('NRA_DEMON_JOB_ECLIPSE_WEDGE', enemy.id, 'NONE');
            }
          }
        } else if (jobId === 'HEALER') {
          const aegisSpec = necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, 'NRA_DEMON_JOB_AEGIS_WARD');
          const hasAegisWard = (targetId: string) =>
            control.effects.some(e => e.sourceAbilityId === 'NRA_DEMON_JOB_AEGIS_WARD' && e.targetId === targetId);
          if (aegisSpec && (aegisSpec.omenWardReductionBps ?? 0) > 0 && policy !== 'guard') {
            let wardTarget: string | null = null;
            const omenTargetAlive = Boolean(unbrokenIntent && intent && (s.inventory.resourcesByOwner[intent.targetId]?.hp ?? 0) > 0);
            if (omenTargetAlive && intent) {
              const nextHeroAt = battle.count + R.wait(aegisSpec.nextWait, hero.stats.agi);
              const coversIntent = Boolean(control.form?.pendingInterrupt) ||
                nextHeroAt > intent.resolveAt ||
                (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
              const hasOmenWard = control.effects.some(e => e.boundOmenId && e.boundOmenId === intent.omenId && e.targetId === intent.targetId);
              if (coversIntent && !hasOmenWard && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_AEGIS_WARD', intent.targetId, true, true, candidate)) {
                wardTarget = intent.targetId;
              }
            }
            if (!wardTarget && heroRes.hp * 100 <= hero.stats.maxHp * 78 && !hasAegisWard(hero.id) &&
                !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_AEGIS_WARD', hero.id, true, true, candidate)) {
              wardTarget = hero.id;
            }
            if (!wardTarget) {
              const wounded = aliveAllies
                .filter(p => (s.inventory.resourcesByOwner[p.id]?.hp ?? 0) * 100 <= p.stats.maxHp * 65 && !hasAegisWard(p.id))
                .sort((a, z) => {
                  const ar = (s.inventory.resourcesByOwner[a.id].hp * z.stats.maxHp);
                  const zr = (s.inventory.resourcesByOwner[z.id].hp * a.stats.maxHp);
                  return ar - zr || a.tieKey - z.tieKey;
                })[0];
              if (wounded && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_AEGIS_WARD', wounded.id, true, true, candidate)) {
                wardTarget = wounded.id;
              }
            }
            if (wardTarget) {
              return actForm('NRA_DEMON_JOB_AEGIS_WARD', wardTarget, 'NONE');
            }
            // Otherwise fall through to offensive actions (attacking based on remaining HP / omen timing).
          } else {
            let wardTarget: string | null = null;
            if (unbrokenIntent && intent && (s.inventory.resourcesByOwner[intent.targetId]?.hp ?? 0) > 0 && !hasAegisWard(intent.targetId)) {
              wardTarget = intent.targetId;
            } else if (heroRes.hp * 100 < hero.stats.maxHp * 85 && !hasAegisWard(hero.id)) {
              wardTarget = hero.id;
            } else {
              const wounded = aliveAllies
                .filter(p => (s.inventory.resourcesByOwner[p.id]?.hp ?? 0) * 100 < p.stats.maxHp * 85 && !hasAegisWard(p.id))
                .sort((a, z) => {
                  const ar = (s.inventory.resourcesByOwner[a.id].hp * z.stats.maxHp);
                  const zr = (s.inventory.resourcesByOwner[z.id].hp * a.stats.maxHp);
                  return ar - zr || a.tieKey - z.tieKey;
                })[0];
              if (wounded) wardTarget = wounded.id;
              else if (policy === 'guard' && !hasAegisWard(hero.id)) wardTarget = hero.id;
            }
            if (wardTarget && !abilityUnavailable(s, hero.id, 'NRA_DEMON_JOB_AEGIS_WARD', wardTarget, true, true, candidate)) {
              return actForm('NRA_DEMON_JOB_AEGIS_WARD', wardTarget, 'NONE');
            }
          }
        }
      }
    }

    const stage1 = hasNecromanceBattleRedesignStage1(s.rules.rulesetVersion);
    const bossBreak = hasNecromanceBossBreak(s.rules.rulesetVersion);
    const loadout = s.progression.training?.loadout;
    const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
    const bestGuard = equipped.includes('NRA_BURIAL_GUARD') ? 'NRA_BURIAL_GUARD'
      : equipped.includes('NRA_FOUNDRY_AEGIS') ? 'NRA_FOUNDRY_AEGIS' : 'NRA_HERO_GUARD';
    const hasActiveGuard = (targetId: string) => control.effects.some(e => e.kind === 'GUARD' && e.targetId === targetId);
    const enemyGuarding = Boolean(control.enemyGuard?.active && control.enemyGuard.active.expiresAtCount > battle.count);

    // Guard-centered policy (護り中心型): prioritizes defensive guard on telegraphed targets
    // and keeps guard up on the protagonist even outside telegraphs, spending SP on offense
    // only while guarded with sufficient SP reserved for the next guard.
    if (policy === 'guard') {
      if (!interruptRuntime && isJobFormEnabled && demonFormMode !== 'pass') {
        const form = control.form?.state;
        if (form?.kind === 'READY' || form?.kind === 'ACTIVE') {
          const mode = form.kind === 'READY' ? 'ACTIVATE' : 'NONE';
          const targetId = unbrokenIntent && intent && (s.inventory.resourcesByOwner[intent.targetId]?.hp ?? 0) > 0
            ? intent.targetId
            : hero.id;
          if (!hasActiveGuard(targetId) && !formActionUnavailable(s, mode, 'NRA_DEMON_GUARD') && !abilityUnavailable(s, hero.id, 'NRA_DEMON_GUARD', targetId, true, true, candidate)) {
            return actForm('NRA_DEMON_GUARD', targetId, mode);
          }
        }
      }
      if (intent && !intent.broken && intent.resolveAt >= battle.count) {
        if (!hasActiveGuard(intent.targetId) && legal(bestGuard, intent.targetId)) {
          return act(bestGuard, intent.targetId);
        }
        if (intent.targetId !== hero.id && !hasActiveGuard(hero.id) && legal(bestGuard, hero.id)) {
          return act(bestGuard, hero.id);
        }
        return act(attack);
      }
      if (!hasActiveGuard(hero.id) && legal(bestGuard, hero.id)) {
        return act(bestGuard, hero.id);
      }
      if (enemyGuarding || !legal('NRA_HERO_BREAK')) return act(attack);
      const guardCost = F.ability(bestGuard).spCost;
      const breakCost = F.ability('NRA_HERO_BREAK').spCost;
      const heroSp = s.inventory.resourcesByOwner[hero.id].sp;
      if (heroSp < guardCost + breakCost) return act(attack);
      const minimumHit = basicAttackEstimate(s, false, candidate);
      return act(s.inventory.resourcesByOwner[enemy.id].hp <= minimumHit ? attack : 'NRA_HERO_BREAK');
    }

    // Telegraph-only guard hybrid (予兆時だけ護る混合型): guards right before an unbroken
    // telegraph resolves, otherwise attacks aggressively with skills (no wedge/bind delay).
    if (policy === 'mixed') {
      if (intent && !intent.broken && intent.resolveAt >= battle.count) {
        const nextHeroAt = battle.count + R.wait(F.ability(bestGuard).nextWait, hero.stats.agi);
        const coversIntent = nextHeroAt > intent.resolveAt || (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
        if (((!hasEquipmentStats(s, candidate)) || coversIntent) &&
            !hasActiveGuard(intent.targetId) && legal(bestGuard, intent.targetId)) {
          return act(bestGuard, intent.targetId);
        }
      }
      if (enemyGuarding || !legal('NRA_HERO_BREAK')) return act(attack);
      const minimumHit = basicAttackEstimate(s, true, candidate);
      return act(s.inventory.resourcesByOwner[enemy.id].hp <= minimumHit ? attack : 'NRA_HERO_BREAK');
    }

    if (policy === 'reactive' && intent && !intent.broken && intent.resolveAt >= battle.count) {
      if (bossBreak) {
        const bind = ['NRA_PACK_SCATTER_WEDGE', 'NRA_LEDGER_WEDGE', 'NRA_STATUE_PEDESTAL_WEDGE', 'NRA_PULLEY_WEDGE', 'NRA_HAMMER_BEAT_WEDGE', 'NRA_BLOCKADE_STAKE_WEDGE', 'NRA_SHIFT_END_WEDGE', 'NRA_COCOON_WEDGE', 'NRA_ROSTER_WEDGE', 'NRA_JAW_WEDGE', 'NRA_RATION_WEDGE', 'NRA_WAILING_WEDGE', 'NRA_OBLIVION_WEDGE', 'NRA_COFFIN_SEAL_WEDGE', 'NRA_BINDING_KNOT_WEDGE', 'NRA_PROP_WEDGE', 'NRA_SPROUT_WEDGE', 'NRA_INSPECTION_WEDGE', 'NRA_LEVY_ROPE_WEDGE', 'NRA_ROT_WEDGE', 'NRA_SILENCE_WEDGE', 'NRA_REWRITE_WEDGE', 'NRA_ENGRAVE_WEDGE', 'NRA_CURRENT_CUT_WEDGE', 'NRA_SHARED_FIRE_WEDGE', 'NRA_ASH_CLEAR_WEDGE', 'NRA_DEBT_WEDGE', 'NRA_GRADE_WEDGE', 'NRA_CONTRACT_WEDGE', 'NRA_SHIELD_WALL_WEDGE', 'NRA_SIGNPOST_WEDGE', 'NRA_FINISH_WEDGE', 'NRA_VERDICT_WEDGE', 'NRA_GRAVE_WEDGE', 'NRA_NAME_WEDGE', 'NRA_ECHO_WEDGE', 'NRA_EMBER_WEDGE', 'NRA_FOUNDRY_WEDGE'].find(id => equipped.includes(id)) ?? 'NRA_BIND';
        const guard = bestGuard;
        if (battle.count >= control.interruptImmuneUntil && legal(bind)) {
          return act(bind);
        }
        const nextHeroAt = battle.count + R.wait(F.ability(guard).nextWait, hero.stats.agi);
        const coversIntent = nextHeroAt > intent.resolveAt || (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
        if (((!hasEquipmentStats(s, candidate)) || coversIntent) &&
            !hasActiveGuard(intent.targetId) && legal(guard, intent.targetId)) {
          return act(guard, intent.targetId);
        }
      } else {
        const key = JSON.stringify(intent);
        if (key !== respondedTo) {
          if (battle.count >= control.interruptImmuneUntil && legal('NRA_BIND')) {
            respondedTo = key;
            return act('NRA_BIND');
          }
          const defense = stage1 || intent.targetId !== hero.id ? 'NRA_HERO_GUARD' : 'NRA_HERO_DEFEND';
          const nextHeroAt = battle.count + R.wait(F.ability(defense).nextWait, hero.stats.agi);
          const coversIntent = nextHeroAt > intent.resolveAt || (nextHeroAt === intent.resolveAt && enemy.tieKey < hero.tieKey);
          if (((!hasEquipmentStats(s, candidate)) || coversIntent) &&
              !hasActiveGuard(intent.targetId) && legal(defense, intent.targetId)) {
            respondedTo = key;
            return act(defense, intent.targetId);
          }
        }
      }
    }
    // Only explicit job measurements prepare and use the form. Keep reactive responses first.
    if (isJobFormEnabled && demonFormMode !== 'pass') {
      const form = control.form?.state;
      if (form?.kind === 'PREPARING' && form.heroActionId && !form.necromancyActionId) {
        const bind = equipped.find(id => id && F.ability(id).preparationSource === 'NECROMANCY' && F.ability(id).effect === 'BIND');
        if (bind && legal(bind)) return act(bind);
      }
      if (!interruptRuntime && (form?.kind === 'READY' || form?.kind === 'ACTIVE')) {
        const mode = form.kind === 'READY' ? 'ACTIVATE' : 'NONE';
        const abilityId = 'NRA_DEMON_STRIKE';
        if (!formActionUnavailable(s, mode, abilityId) && !abilityUnavailable(s, hero.id, abilityId, enemy.id, true, true, candidate)) {
          return actForm(abilityId, enemy.id, mode);
        }
      }
    }
    // Order policy (号令型): identical to 'skill' except that on every fourth
    // hero opportunity (1st, 5th, 9th, ...) it casts the equipped *_ORDER
    // support skill instead of attacking, provided an undead is alive, the
    // cast is legal, no support effect from that order is already active,
    // and casting would not consume a pending break weak-point window
    // (which is spent by any ally action, including support). SP for one
    // following break is kept in reserve. The nominal target is the
    // highest-attack living undead; rally orders affect every living undead.
    if (policy === 'order' && hero.opportunitySeq % 4 === 1 && aliveUndead.length > 0 &&
        control.breakWeakPoint?.targetId !== enemy.id) {
      const orderId = equipped.find(id => {
        if (!id || !id.endsWith('_ORDER')) return false;
        const ability = F.ability(id);
        return ability.effect === 'SUPPORT' && ability.target === 'DEPLOYED_UNDEAD';
      });
      if (orderId && !control.effects.some(e => e.kind === 'SUPPORT' && e.sourceAbilityId === orderId)) {
        const target = [...aliveUndead].sort((a, z) =>
          z.stats.atk - a.stats.atk || a.nextAt - z.nextAt || a.tieKey - z.tieKey)[0];
        const orderCost = F.ability(orderId).spCost;
        const breakCost = F.ability('NRA_HERO_BREAK').spCost;
        if (heroRes.sp >= orderCost + breakCost && legal(orderId, target.id)) {
          return act(orderId, target.id);
        }
      }
    }
    if (policy === 'reactive' && enemyGuarding) return act(attack);
    if (!legal('NRA_HERO_BREAK')) return act(attack);

    // Stage 2 / PR C defensive omen-ward SP reserve: keep enough SP for Demon Form activation + ward
    // (or ward when already ACTIVE) instead of burning the last SP on Break.
    if (interruptRuntime && isJobFormEnabled && demonFormMode !== 'pass') {
      const curJob = s.progression.jobs?.current;
      const wardAbilityId = curJob === 'HEALER' ? 'NRA_DEMON_JOB_AEGIS_WARD'
        : curJob === 'WARDEN' ? 'NRA_DEMON_JOB_DEMON_SHIELD'
        : curJob === 'SANCTUARY' ? 'NRA_DEMON_JOB_NETHER_SANCTUARY'
        : curJob === 'SANCTUARY_GUARDIAN' ? 'NRA_DEMON_JOB_NETHER_BASTION'
        : null;
      const wardSpec = wardAbilityId ? necromanceDemonFormJobSkillSpec(s.rules.rulesetVersion, wardAbilityId) : undefined;
      if (wardSpec && (wardSpec.omenWardReductionBps ?? 0) > 0) {
        const formKind = control.form?.state?.kind;
        const tuning = necromanceFormTuningForVersion(s.rules.rulesetVersion);
        const breakCost = F.ability('NRA_HERO_BREAK').spCost;
        const reserveSp = formKind === 'READY'
          ? tuning.activationSp + wardSpec.spCost
          : formKind === 'ACTIVE'
            ? wardSpec.spCost
            : 0;
        if (reserveSp > 0 && heroRes.sp - breakCost < reserveSp) {
          return act(attack);
        }
      }
    }

    // Keep the reactive control (also used on the route) on its original
    // noncritical estimate so that only the skill-policy intervention changes.
    const minimumHit = basicAttackEstimate(s, policy === 'skill' || policy === 'order', candidate);
    return act(s.inventory.resourcesByOwner[enemy.id].hp <= minimumHit ? attack : 'NRA_HERO_BREAK');
  };
}
