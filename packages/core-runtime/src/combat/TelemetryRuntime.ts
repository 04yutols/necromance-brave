import type { CombatSession } from './CombatSession.js';
import { CardinalTelemetrySynthesizer, TelemetryUnique, CardinalTelemetryRules as Rules } from '@necromance/cardinal-engine';
import { GameSave } from '../store/GameSaveStore.js';
import { CombatActor } from './types.js';
import { BuffStackingResolver } from './BuffStackingResolver.js';
import { StatusAilmentManager } from './StatusAilmentManager.js';
export class TelemetryRuntime {
  public static record(save: GameSave, trigger: string, amount = 1): TelemetryUnique[] {
    Rules.assertTrigger(trigger);
    if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger((save.profile.combatTelemetry[trigger] ?? 0) + amount)) throw new RangeError('Invalid telemetry increment');
    const counts = { ...save.profile.combatTelemetry, [trigger]: (save.profile.combatTelemetry[trigger] ?? 0) + amount }, known = save.profile.synthesizedTier1Skills;
    const added = CardinalTelemetrySynthesizer.evaluate(counts, save.inventory.player.baseStats ?? save.inventory.player.stats, known.map(s=>s.skillUid));
    save.profile.combatTelemetry = counts; known.push(...added); save.profile.telemetryRulesetVersion = Rules.version; return added;
  }
  public static validateCursor(save: GameSave) {
    if (save.profile.telemetryRulesetVersion && save.profile.telemetryRulesetVersion !== Rules.version) throw new Error('Unsupported profile telemetry rules');
    if (save.profile.flawlessLateWins !== undefined && (!Number.isSafeInteger(save.profile.flawlessLateWins) || save.profile.flawlessLateWins < 0)) throw new Error('Invalid late victory count');
    const cursor=save.run.telemetryCursor;
    if(cursor && (cursor.rulesetVersion!==Rules.version || !Number.isSafeInteger(cursor.combatSerial) || cursor.combatSerial<1 || cursor.combatSerial>(save.run.combatSerial??0)))throw new Error('Invalid telemetry settlement cursor');
    for(const [key,value] of Object.entries(cursor?.counts??{})){Rules.assertTrigger(key);if(!Number.isSafeInteger(value)||value<0)throw new Error('Invalid telemetry cursor count');}
  }
  public static syncCombat(save: GameSave, combat: CombatSession) {
    this.validateCursor(save); combat.validateTelemetry(); if(combat.telemetryContext.trial)return;
    const serial=save.run.combatSerial;if(!Number.isSafeInteger(serial)||serial!<1)throw new Error('Missing telemetry combat identity');
    if(serial!<=(save.run.lastSettledCombatSerial??0))return;
    const totals=combat.telemetryTotals(),prior=save.run.telemetryCursor?.combatSerial===serial?save.run.telemetryCursor:undefined;
    const draft=structuredClone(save.profile), context={...save,profile:draft};
    for(const key of new Set([...Object.keys(totals),...Object.keys(prior?.counts??{})])) {
      const count=totals[key]??0,previous=prior?.counts[key]??0;
      if(!Number.isSafeInteger(count)||count<previous)throw new Error('Combat telemetry regressed');
      if(count>previous)this.record(context,key,count-previous);
    }
    const completionSettled=prior?.completionSettled||combat.finished;
    if(combat.finished&&!prior?.completionSettled&&combat.won&&combat.enemy.definition.floor>=Rules.rules.lateVictoryFloor&&['ELITE','SUB_BOSS'].includes(combat.enemy.definition.rank)&&!combat.enemy.definition.encounterKind&&save.inventory.player.damageTaken===0&&combat.telemetry.parries>=Rules.rules.lateVictoryParries&&combat.telemetry.tripleChains>=Rules.rules.lateVictoryTripleChains){
      const wins=(draft.flawlessLateWins??0)+1;if(!Number.isSafeInteger(wins))throw new Error('Late victory counter overflow');draft.flawlessLateWins=wins;
    }
    Object.assign(save.profile,draft);save.run.telemetryCursor={rulesetVersion:Rules.version,combatSerial:serial!,counts:{...totals},completionSettled:!!completionSettled};
  }
  public static activeSkills(skills: readonly TelemetryUnique[]) {
    const selected=new Map<string,TelemetryUnique>();
    for(const s of skills){const key=Rules.activeKey(s.skillUid,s.opcodeType),old=selected.get(key);if(!old||s.rank>old.rank||s.rank===old.rank&&s.skillUid<old.skillUid)selected.set(key,s);}return [...selected.values()];
  }

  public static trigger(save: GameSave, hook: string, actor: CombatActor): void {
    for (const skill of this.activeSkills(save.profile.synthesizedTier1Skills).filter(s => s.triggerHook === hook)) {
      if (skill.opcodeType === 'OP_TURN_HEAL' && actor.hp > 0) actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(actor.maxHp * skill.effectValue * StatusAilmentManager.healingMultiplier(actor)));
      else if (skill.opcodeType === 'OP_BUFF_ATK_PCT') {
        const family = Rules.activeKey(skill.skillUid, skill.opcodeType), id = `T1_ACTIVE_${family}`;
        actor.buffs = actor.buffs.filter(b => !(b.bucket === 'C' && (b.skillUid === id || Rules.activeKey(b.skillUid, skill.opcodeType) === family)));
        BuffStackingResolver.apply(actor, { groupId: id, skillUid: id, bucket: 'C', stat: 'ATK', potency: skill.effectValue, remaining: 30, stackable: false });
      }
      else if (skill.opcodeType === 'OP_REDUCE_WAIT') actor.waitCount = Math.max(0, Math.floor(actor.waitCount * (1 - skill.effectValue)));
    }
  }
}
