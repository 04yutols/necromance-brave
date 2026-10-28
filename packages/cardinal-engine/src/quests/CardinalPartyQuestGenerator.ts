import { CardinalFloorQuestGenerator, type FloorQuestDef, type FloorQuestObjective } from './CardinalFloorQuestGenerator.js';
import { CardinalWorldRules as Rules, type WorldMode } from '../world/CardinalWorldRules.js';
import { CardinalMonsterAndSoulGenerator, type FloorEcosystemBundle } from '../ecosystem/CardinalMonsterAndSoulGenerator.js';
import { canonicalJson, sha256 } from '../floors/CanonicalDigest.js';
import { validateNarrative } from '../text/NarrativeGovernance.js';

export type PartyQuestCondition = Exclude<FloorQuestObjective, { kind: 'BOSS' }>;
export interface PartyQuestDefinition {
  id: string; version: string; floor: number; title: string; briefing: string; completion: string;
  prerequisiteId?: string; requiredForDeparture: boolean; offerAfterWorldClear: boolean;
  objectives: { id: string; condition: PartyQuestCondition; targetRole?: string; basis: 'PARTY_FLOOR_TOTAL' | 'SINCE_ACCEPTANCE' | 'CURRENT_STATE' }[];
  reward: FloorQuestDef['reward']; payer: 'LEADER'; beneficiary: 'LEADER';
  mode: WorldMode; sourceEcosystemDigest?: string; definitionDigest: string;
}
export class CardinalPartyQuestGenerator {
  public static readonly version = Rules.rules.partyQuests.version;
  public static generate(floor: number, seed: number, mode: WorldMode = 'STANDARD', ecosystem?: FloorEcosystemBundle): PartyQuestDefinition[] {
    Rules.assertSeed(seed); Rules.assertMode(mode);
    const resolved = ecosystem ?? CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, seed);
    const sourceEcosystemDigest = sha256(canonicalJson(resolved));
    return CardinalFloorQuestGenerator.generate(floor, seed, resolved).map(q => {
      const debrief = q.chain === 'COMPANION' && q.step === 3;
      const objectives: PartyQuestCondition[] = debrief ? [{ kind: 'EXPLORE', spot: 5, required: Rules.rules.partyQuests.debriefExplorePct }, { kind: 'COUNTER', key: 'monoliths', required: Rules.rules.partyQuests.debriefMonoliths }] : q.objectives.map(o => {
        if (o.kind === 'BOSS') throw new Error('Shared unique targets cannot be party quest conditions');
        const condition = structuredClone(o);
        if (condition.kind === 'COUNTER' && (condition.key === 'QUEST_NORMAL_WINS' || condition.key === 'QUEST_TACTICS' || condition.key.startsWith('QUEST_KILL_'))) condition.required = Math.max(1, Math.ceil(condition.required * Rules.rules.presets[mode].questCounterRequirementBps / 10000));
        return condition;
      });
      const definition = {
        id: q.id, version: this.version, floor, mode,
        title: debrief ? `第${floor}層 この層の記録を持ち寄る` : q.title,
        briefing: debrief ? '階層主の決着を受け、私は迷宮の道と碑文を自分の足で確かめる。四人で持ち帰った記録を照合しよう。' : q.briefing,
        completion: debrief ? '私は調査記録を提出した。{ally_dps}、{ally_tank}、{ally_heal}もそれぞれの発見を確かめ、次の支度を始めた。' : q.completion,
        ...(q.prerequisite ? { prerequisiteId: q.prerequisite } : {}), requiredForDeparture: q.requiredForBoss, offerAfterWorldClear: debrief,
        objectives: objectives.map((condition, i) => {
          const slot = condition.kind === 'COUNTER' && condition.key.startsWith('QUEST_KILL_') ? resolved.monsters.findIndex(m => m.id === condition.key.slice('QUEST_KILL_'.length)) : -1;
          const roles = ['FIELD_NORMAL_A', 'FIELD_NORMAL_B', 'SUB_DUNGEON_NORMAL', 'LABYRINTH_NORMAL', 'FIELD_ELITE', 'LABYRINTH_ELITE', 'SUB_BOSS', 'FLOOR_BOSS'];
          return { id: `${q.id}/O${i}`, condition, ...(slot >= 0 ? { targetRole: roles[slot] } : {}), basis: condition.kind === 'COUNTER' ? 'PARTY_FLOOR_TOTAL' as const : 'CURRENT_STATE' as const };
        }),
        reward: structuredClone(q.reward), payer: 'LEADER' as const, beneficiary: 'LEADER' as const,
        sourceEcosystemDigest,
      };
      if (!validateNarrative(floor, [definition.title, definition.briefing, definition.completion].join('\n')).valid) throw new Error('Party quest narrative failed governance');
      return { ...definition, definitionDigest: sha256(canonicalJson(definition)) };
    });
  }
  public static assertDefinition(value: PartyQuestDefinition): void {
    const { definitionDigest, ...body } = value;
    if (definitionDigest !== sha256(canonicalJson(body)) || value.version !== this.version || !value.objectives.length) throw new Error('Invalid party quest definition');
    for (const o of value.objectives) {
      if (!['COUNTER', 'EXPLORE', 'WEAPON', 'DELIVERY'].includes(o.condition.kind) || !['PARTY_FLOOR_TOTAL', 'SINCE_ACCEPTANCE', 'CURRENT_STATE'].includes(o.basis) || o.basis === 'SINCE_ACCEPTANCE' && o.condition.kind !== 'COUNTER') throw new Error('Invalid party quest objective');
    }
  }
}
