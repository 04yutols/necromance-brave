import { config, tier1 } from '../data/masters.js';
import { CardinalFloorScaler } from '../scaling/CardinalFloorScaler.js';
export interface AuraOpcodes { slipPct?: number; accuracyPenalty?: number; pierceAccuracyPenalty?: number; evasionPenalty?: number; postMultiplier?: number; statMultiplier?: number; defenseMultiplier?: number; healingMultiplier?: number; skillRecoilPct?: number; critPenalty?: number; switchFailure?: number; incomingDamageMultiplier?: number; burningRetaliation?: boolean; blizzard?: boolean; thunder?: boolean; provokeMultiplier?: number; reflect?: number; gravity?: boolean; calamity?: boolean; burnSlip?: boolean; bleedChanceBonus?: number }
export interface BossAttackSpec { hitCount: number; targetRule: 'HATE' | 'ALL' | 'FRONT'; ailments: { id: string; stacks: number; chance: number }[]; defIgnoreBps: number; defDownBps: number; defDownCounts: number }
export class CardinalBossRules {
  public static readonly version = '1.0.0';
  public static aura(floor: number): AuraOpcodes {
    CardinalFloorScaler.assertFloor(floor);
    const fixed = tier1.floors.find(f => f.floor === floor); if (fixed) return structuredClone(fixed.floorBoss.gimmick.opcodes);
    const tier = CardinalFloorScaler.getTier(floor);
    return tier === 2 ? { postMultiplier: 1.25 } : tier === 3 ? { switchFailure: .3 } : tier === 4 ? { incomingDamageMultiplier: .6, burningRetaliation: true } : tier === 5 ? { blizzard: true } : tier === 6 ? { thunder: true } : tier === 7 ? { healingMultiplier: .5, provokeMultiplier: .5 } : tier === 8 ? { reflect: .25 } : tier === 9 ? { gravity: true } : { calamity: true };
  }
  public static validate() {
    const allowed = new Set(['slipPct','accuracyPenalty','pierceAccuracyPenalty','evasionPenalty','postMultiplier','statMultiplier','defenseMultiplier','healingMultiplier','skillRecoilPct','critPenalty','switchFailure','incomingDamageMultiplier','burningRetaliation','blizzard','thunder','provokeMultiplier','reflect','gravity','calamity','burnSlip','bleedChanceBonus']);
    for (const row of tier1.floors) {
      for (const [key,value] of Object.entries(row.floorBoss.gimmick.opcodes)) if (!allowed.has(key) || typeof value !== 'boolean' && (!Number.isFinite(value) || Number(value) < 0 || Number(value) > 2)) throw new Error('Invalid boss aura opcode');
      const spec = row.floorBoss.phase2Ultimate.execution;
      if (!Number.isInteger(spec.hitCount) || spec.hitCount < 1 || spec.hitCount > 24 || !['ALL','HATE','FRONT'].includes(spec.targetRule) || !Number.isInteger(spec.defIgnoreBps) || spec.defIgnoreBps < 0 || spec.defIgnoreBps > 10000 || !Number.isInteger(spec.defDownBps) || spec.defDownBps < 0 || spec.defDownBps > 10000 || !Number.isInteger(spec.defDownCounts) || spec.defDownCounts < 0) throw new Error('Invalid boss execution');
      for (const a of spec.ailments) if (!/^AIL_0[1-6]_/.test(a.id) || !Number.isInteger(a.stacks) || a.stacks < 1 || a.stacks > 3 || a.chance < 0 || a.chance > 1 || !Number.isFinite(a.chance)) throw new Error('Invalid boss ailment');
    }
  }
}
