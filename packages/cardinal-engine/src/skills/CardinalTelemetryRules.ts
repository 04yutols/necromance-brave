import { config } from '../data/masters.js';
export class CardinalTelemetryRules {
 public static readonly rules=config.telemetryRules;
 public static readonly version=this.rules.version;
 public static assertTrigger(trigger:string){if(!this.rules.triggers.some(t=>t.id===trigger))throw new Error('Unknown telemetry trigger');}
 public static threshold(trigger:string,rank:number){this.assertTrigger(trigger);if(!Number.isInteger(rank)||rank<1||rank>3)throw new RangeError('Invalid telemetry rank');return this.rules.triggers.find(t=>t.id===trigger)!.rank1Threshold*this.rules.rankCountMultipliers[rank-1];}
 public static slot(skillUid:string):string|undefined {const m=/^T1_C(0[0-9])_(STR|AGI|DEX|VIT)_R([123])$/.exec(skillUid);return m?`${m[1]}_R${m[3]}`:undefined;}
 public static activeKey(skillUid:string,opcode:string){const m=/^T1_C(0[0-9])_/.exec(skillUid);return m?`${m[1]}_${opcode}`:skillUid;}
 public static validate(){const r=this.rules;if(r.execution.version!=='1.0.0'||r.execution.eventWindowCounts<1||r.execution.clutchAtkHpBps!==5000||r.execution.crisisHpBps!==3000||r.execution.opcodeTypes.length!==9||new Set(r.execution.opcodeTypes).size!==9)throw new Error('Invalid Tier 1 execution rules');if(r.version!=='1.0.0'||r.triggers.length!==10||new Set(r.triggers.map(t=>t.id)).size!==10||r.triggers.some((t,i)=>t.id!==config.authorityRules.passives[i].trigger||!Number.isSafeInteger(t.rank1Threshold)||t.rank1Threshold<1)||r.rankCountMultipliers.join(',')!=='1,3,10'||r.rankEffectMultipliers.join(',')!=='1,1.5,2')throw new Error('Invalid telemetry catalog');for(const value of[r.lateVictoryFloor,r.lateVictoryParries,r.lateVictoryTripleChains,r.lateVictoryRequiredWins,r.trialIntelColMultiplier])if(!Number.isSafeInteger(value)||value<1)throw new Error('Invalid trial boundary');}
}
