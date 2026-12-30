import { NecromanceRules, undeadAwakeningRules, hasUndeadAwakening } from '@necromance/cardinal-engine';
import type { NecromanceSave as Save, Command, Participant, CombatEffect } from './NecromanceState.js';
import { necromanceJobEdition } from './NecromanceJobProgression.js';
import { clearedUndeadGate, emitNecromanceEvent as emit } from './NecromanceRuntime.js';
import { hasReturnedAfterClearingDefinitionArea } from '../narrative/NecromanceOpeningRuntime.js';
import { fail } from './NecromanceValidation.js';

type Grant = { rewardId: string; id: string; points: number };
export type AwakeningState = {
  free: boolean;
  units: Record<string, { points: number; awakened: boolean }>;
  bosses: string[];
  ledger: string[];
  pending: Grant[];
};
export type BattleAwakening = { actions: string[]; uses: Record<string, number> };
const { speciesProfiles, bossProfiles, awakeningRule: rules } = undeadAwakeningRules;
export const awakeningCost = rules.points;
type Profile = typeof speciesProfiles[number];

export function undeadProfile(s: Save, id: string) {
  const u = s.actors.undeadById[id];
  if (!u || !s.ownership.ownedIds.includes(id) || u.origin.kind !== 'ECOLOGICAL_MONSTER' ||
      !hasUndeadAwakening(s.rules.rulesetVersion) || s.receipts.initial.purpose) return;
  const skill = NecromanceRules.species(u.origin.speciesId).abilityId;
  return bossProfiles.find(p => p.speciesId === u.origin.speciesId && p.abilityId === skill)
    ?? speciesProfiles.find(p => p.abilityId === skill);
}

export function awakeningOffer(s: Save, id: string) {
  const a = s.progression.awakening;
  if (!a || !undeadProfile(s, id) || a.units[id]?.awakened || s.actors.undeadById[id].dispersedExpeditionId !== null ||
      s.expedition.location !== 'SAFE' || s.expedition.siteId !== 'B0' || s.campaign?.active ||
      (s.combat && s.combat.phase !== 'SETTLED') || s.ownership.opportunities.some(o => o.choice === null)) return;
  if (a.units[id]?.points >= rules.points) return 'POINTS' as const;
  if (a.free) return 'FREE' as const;
}

export function awaken(s: Save, c: Command, id: string, payment: 'FREE' | 'POINTS') {
  const a = s.progression.awakening, offer = awakeningOffer(s,id);
  if (!a || !offer || offer !== payment) fail('AWAKEN_UNAVAILABLE');
  if (payment === 'FREE') a.free = false;
  a.units[id] = { points: 0, awakened: true };
  emit(s,c,'UNDEAD_AWAKENED',{ individualId:id, payment, name:undeadProfile(s,id)!.name });
}

function contribute(s: Save, id: string) {
  if (!s.progression.awakening || !undeadProfile(s,id)) return;
  const b = s.combat!;
  b.awakening ??= {actions:[], uses:{}};
  if (!b.awakening.actions.includes(id)) b.awakening.actions.push(id);
}

function active(s: Save, id: string, abilityId: string) {
  if (!s.progression.awakening?.units[id]?.awakened) return;
  const p = undeadProfile(s,id);
  if (!p || p.abilityId !== abilityId || (p.limit && (s.combat?.awakening?.uses[id] ?? 0) >= p.limit)) return;
  return p;
}
function low(s: Save, target: Participant) {
  return s.inventory.resourcesByOwner[target.id].hp * 10000 <= target.stats.maxHp * rules.lowHpBps;
}
function fire(s: Save, c: Command, id: string, profile: Profile, amount: number) {
  const b = s.combat!;
  b.awakening ??= {actions:[], uses:{}};
  b.awakening.uses[id] = (b.awakening.uses[id] ?? 0) + 1;
  emit(s,c,'UNDEAD_EFFECT',{individualId:id,name:profile.name,effect:profile.effect,amount,encounterId:b.encounterId});
}

export function undeadAction(s: Save, c: Command, actor: Participant, skill: string, effective: boolean) {
  if (!effective || actor.role !== 'UNDEAD' || !s.progression.awakening) return;
  if (NecromanceRules.ability(skill).effect === 'GUARD') return; // Credit actual absorption.
  contribute(s,actor.id);
  const p = active(s,actor.id,skill);
  if (!p) return;
  const r = s.inventory.resourcesByOwner[actor.id];
  if (p.effect === 'selfSpGain') {
    const amount = Math.min(p.value,actor.stats.maxSp-r.sp);
    if (amount > 0) { r.sp += amount; fire(s,c,actor.id,p,amount); }
  } else if (p.effect === 'selfHealMaxHpBps' && low(s,actor)) {
    const amount = Math.min(actor.stats.maxHp-r.hp, Math.floor(actor.stats.maxHp*p.value/10000));
    if (amount > 0) { r.hp += amount; fire(s,c,actor.id,p,amount); }
  }
}

export function undeadDamage(s: Save, c: Command, actor: Participant, skill: string | undefined, damage: number, weak: boolean, remainingHp: number) {
  if (!skill || weak || actor.role !== 'UNDEAD') return damage;
  const p = active(s,actor.id,skill);
  const b = s.combat!, ctrl = b.control!;
  if (!p || p.effect !== 'fixedDamageBps' || ctrl.enemyIntent?.broken) return damage;
  if (p.condition === 'NO_OMEN' && ctrl.enemyIntent) return damage;
  if (p.condition === 'GUARDED' && (!ctrl.enemyGuard?.active || ctrl.enemyGuard.active.expiresAtCount <= b.count)) return damage;
  const extra = Math.min(remainingHp - damage, Math.floor(damage*p.value/10000));
  if (extra) fire(s,c,actor.id,p,extra);
  return damage+extra;
}

// Only the guard already selected by combat may receive the bonus.
export function enhancedGuard(s: Save, guard: CombatEffect | undefined, target: Participant, direct: boolean, pool: number) {
  if (!guard) return;
  const p = active(s,guard.ownerId,guard.sourceAbilityId);
  if (!p || p.effect !== 'guardAmountBps') return;
  if (p.condition === 'DIRECT' ? !direct : !low(s,target) || (p.condition === 'HERO_LOW' && target.role !== 'PROTAGONIST')) return;
  return {profile:p,pool:Math.floor(pool*(10000+p.value)/10000)};
}
export function absorbed(s: Save, c: Command, guard: CombatEffect, amount: number, base: number, enhancement?: ReturnType<typeof enhancedGuard>) {
  if (amount <= 0) return;
  contribute(s,guard.ownerId);
  if (enhancement && amount > base) fire(s,c,guard.ownerId,enhancement.profile,amount-base);
}

// Victories stage points. The return transaction owns the durable credit.
export function stageAwakening(s: Save, rewardId: string) {
  const a = s.progression.awakening, b = s.combat;
  if (!a || !b || b.outcome !== 'VICTORY' || s.receipts.initial.purpose || !s.progression.rewards[rewardId]) return;
  const def = s.story?.encounters[b.encounterId]?.definitionId;
  const edition = necromanceJobEdition(s.rules.rulesetVersion);
  const fight = def && edition?.encounters[def];
  if (!fight || !edition) return;
  let frontier = 1;
  for (const door of edition.doors) {
    if (door.depth >= frontier && hasReturnedAfterClearingDefinitionArea(s,door.areaId) &&
        Object.values(s.story?.encounters ?? {}).some(e => e.definitionId === door.encounterId && e.outcome === 'VICTORY')) frontier = door.depth+1;
  }
  if (fight.band < frontier-rules.previousBands || fight.band > frontier) return;
  const first = fight.kind === 'BOSS' && !a.bosses.includes(fight.group);
  if (first) a.bosses.push(fight.group);
  for (const id of b.awakening?.actions ?? []) {
    const key = rewardId + '/' + id;
    if (!s.ownership.deployedIds.includes(id) || a.units[id]?.awakened || !undeadProfile(s,id) ||
        a.ledger.includes(key) || a.pending.some(g=>g.id===id && g.rewardId===rewardId)) continue;
    const remaining = rules.points - (a.units[id]?.points ?? 0) - a.pending.filter(g=>g.id===id).reduce((n,g)=>n+g.points,0);
    if (remaining>0) a.pending.push({rewardId,id,points:Math.min(remaining,first ? rules.firstBoss : rules.normal)});
  }
}

export function settleAwakening(s: Save, c: Command, returned: boolean) {
  if (!hasUndeadAwakening(s.rules.rulesetVersion) || s.receipts.initial.purpose) return;
  let a = s.progression.awakening;
  const failed = s.combat?.outcome === 'DEFEAT' || s.combat?.outcome === 'RETREAT';
  if (a && failed) a.pending = [];
  if (s.expedition.siteId !== 'B0' || s.expedition.location !== 'SAFE' || s.campaign?.active) return;
  if (!a && !failed && clearedUndeadGate(s)) {
    const edition = necromanceJobEdition(s.rules.rulesetVersion)!;
    const bosses = new Set<string>();
    for (const e of Object.values(s.story?.encounters ?? {})) {
      const f = edition.encounters[e.definitionId];
      if (e.outcome === 'VICTORY' && f?.kind === 'BOSS') bosses.add(f.group);
    }
    a = s.progression.awakening = {free:true,units:{},pending:[],bosses:[...bosses].sort(),ledger:[]};
    emit(s,c,'UNDEAD_UNLOCKED',{free:1});
  }
  if (!a || !returned || !a.pending.length) return;
  const changes = new Map<string,number>();
  for (const {rewardId,id,points} of a.pending) {
    const key = rewardId + '/' + id;
    if (!s.ownership.ownedIds.includes(id) || a.ledger.includes(key)) continue;
    const unit = a.units[id] ??= {points:0,awakened:false};
    if (unit.awakened) continue;
    unit.points += points;
    a.ledger.push(key);
    changes.set(id,(changes.get(id) ?? 0)+points);
  }
  a.pending = [];
  if (changes.size) emit(s,c,'UNDEAD_POINTS',{gains:[...changes].map(([id,points])=>({
    id,name:s.actors.undeadById[id].name,points,ready:a!.units[id].points===rules.points,
  }))});
}
