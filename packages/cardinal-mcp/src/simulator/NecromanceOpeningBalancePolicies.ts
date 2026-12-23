import { executionTuning, hasNecromanceBattleRedesignStage1, hasNecromanceBossBreak, NecromanceExecutionRules as R, NecromanceRules as F } from '@necromance/cardinal-engine';
import { formActionUnavailable, abilityUnavailable, actorStats18, hasEquipmentStats, resolveNecromanceHitDamage } from '@necromance/core-runtime';
import type { NecromanceSave, Operation, OpeningBalanceCandidate } from '@necromance/core-runtime';

export const openingBalancePolicies = ['spam', 'skill', 'reactive'] as const;
export const extendedCombatPolicies = [...openingBalancePolicies, 'mixed', 'guard'] as const;
export type OpeningBalancePolicy = typeof openingBalancePolicies[number];
export type CombatPolicy = typeof extendedCombatPolicies[number];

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

export function openingBalancePolicy(policy: CombatPolicy, candidate?: OpeningBalanceCandidate) {
  let respondedTo: string | undefined;
  return (s: NecromanceSave): Operation => {
    const battle = s.combat!;
    const control = battle.control!;
    const hero = battle.participants.find(p => p.id === s.identity.protagonistId)!;
    const enemy = battle.participants.find(p => p.role === 'ENEMY' && s.inventory.resourcesByOwner[p.id].hp > 0)!;
    const attack = 'NRA_HERO_ATTACK';
    const act = (abilityId: string, targetId = enemy.id): Operation => ({ kind: 'ACT', abilityId, targetId });
    const legal = (abilityId: string, targetId = enemy.id) => !abilityUnavailable(s, hero.id, abilityId, targetId, true, false, candidate);
    if (policy === 'spam') return act(attack);

    const intent = control.enemyIntent;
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
        const bind = ['NRA_WAILING_WEDGE', 'NRA_OBLIVION_WEDGE', 'NRA_ROT_WEDGE', 'NRA_SILENCE_WEDGE', 'NRA_ENGRAVE_WEDGE', 'NRA_CURRENT_CUT_WEDGE', 'NRA_SHARED_FIRE_WEDGE', 'NRA_ASH_CLEAR_WEDGE', 'NRA_DEBT_WEDGE', 'NRA_GRADE_WEDGE', 'NRA_CONTRACT_WEDGE', 'NRA_FINISH_WEDGE', 'NRA_VERDICT_WEDGE', 'NRA_GRAVE_WEDGE', 'NRA_NAME_WEDGE', 'NRA_ECHO_WEDGE', 'NRA_EMBER_WEDGE', 'NRA_FOUNDRY_WEDGE'].find(id => equipped.includes(id)) ?? 'NRA_BIND';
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
    if (s.progression.jobs && s.progression.formLearning?.sourceResultId === 'STANDARD_JOB_FORM') {
      const form = control.form?.state;
      if (form?.kind === 'PREPARING' && form.heroActionId && !form.necromancyActionId) {
        const bind = equipped.find(id => id && F.ability(id).preparationSource === 'NECROMANCY' && F.ability(id).effect === 'BIND');
        if (bind && legal(bind)) return act(bind);
      }
      if (form?.kind === 'READY' || form?.kind === 'ACTIVE') {
        const mode = form.kind === 'READY' ? 'ACTIVATE' : 'NONE';
        const abilityId = 'NRA_DEMON_STRIKE';
        if (!formActionUnavailable(s, mode, abilityId) && !abilityUnavailable(s, hero.id, abilityId, enemy.id, true, true, candidate)) {
          return { kind: 'ACT_FORM', mode, abilityId, targetId: enemy.id, directive: null, policyChanges: {}, strikeBinding: 'KEEP' };
        }
      }
    }
    if (policy === 'reactive' && enemyGuarding) return act(attack);
    if (!legal('NRA_HERO_BREAK')) return act(attack);

    // Keep the reactive control (also used on the route) on its original
    // noncritical estimate so that only the skill-policy intervention changes.
    const minimumHit = basicAttackEstimate(s, policy === 'skill', candidate);
    return act(s.inventory.resourcesByOwner[enemy.id].hp <= minimumHit ? attack : 'NRA_HERO_BREAK');
  };
}
