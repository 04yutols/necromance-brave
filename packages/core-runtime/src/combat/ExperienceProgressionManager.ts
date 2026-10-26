import { AuthorityEquipmentResolver } from './AuthorityEquipmentResolver.js';
import { CardinalProgressionRules as Rules, MonsterDef, GrowthRole } from '@necromance/cardinal-engine';
import type { GameSave } from '../store/GameSaveStore.js';
import { SoulEquipmentResolver } from './SoulEquipmentResolver.js';

export class ExperienceProgressionManager {
  public static settleVictory(save: GameSave, enemy: MonsterDef): { awarded: boolean; reward: number; levelsGained: number[] } {
    const serial = save.run.combatSerial;
    if (!Number.isSafeInteger(serial) || serial! < 1) throw new Error('Missing combat settlement identity');
    if (serial! <= (save.run.lastSettledCombatSerial ?? 0)) return { awarded: false, reward: 0, levelsGained: [] };
    if (enemy.progressionRulesetVersion && enemy.progressionRulesetVersion !== Rules.version) throw new Error('Unsupported enemy progression rules');
    const reward = enemy.xpReward ?? Rules.enemyXp(enemy.floor, enemy.rank);
    if (reward !== Rules.enemyXp(enemy.floor, enemy.rank)) throw new Error('Enemy XP differs from canonical progression rules');
    const floor = save.profile.currentActiveFloor;
    if (enemy.floor !== floor) throw new Error('XP enemy floor mismatch');
    const cap = Rules.levelCap(floor, !!(save.floors[floor - 1].milestoneFlags & 2));
    const members = [{ actor: save.inventory.player, weapon: save.inventory.playerEquippedWeapon, souls: save.inventory.playerSoulInventory }, ...save.inventory.allies.map(a => ({ actor: a.actor, weapon: a.equippedWeapon, souls: a.souls }))];
    const plans = members.map(member => {
      if (member.actor.progressionRulesetVersion && member.actor.progressionRulesetVersion !== Rules.version) throw new Error('Unsupported actor progression rules');
      const progress = Rules.grantXp(member.actor.level, member.actor.experience ?? 0, reward, cap);
      const gain = Rules.gains(member.actor.role as GrowthRole);
      return { ...member, progress, gain };
    });
    for (const { actor, weapon, souls, progress, gain } of plans) {
      actor.experience = progress.xp; actor.progressionRulesetVersion = Rules.version;
      if (!progress.levelsGained) continue;
      actor.baseStats ??= { ...actor.stats };
      for (const key of ['STR', 'VIT', 'AGI', 'DEX'] as const) actor.baseStats[key] += gain[key] * progress.levelsGained;
      actor.level = progress.level;
      const previousMax = actor.maxHp;
      if(actor.role==='PLAYER')AuthorityEquipmentResolver.apply(actor,weapon,souls,save.inventory.playerOffHand,save.profile.authority,save.profile.combatTelemetry);else SoulEquipmentResolver.apply(actor, weapon, souls);
      if (actor.hp > 0) actor.hp = Math.min(actor.maxHp, actor.hp + Math.max(0, actor.maxHp - previousMax));
      if (actor.role === 'PLAYER') {
        save.profile.playerLevel = actor.level; save.profile.playerBaseStats = { ...actor.baseStats };
        save.profile.unallocatedStatPoints += Rules.rules.playerPointsPerLevel * progress.levelsGained;
      }
    }
    save.run.lastSettledCombatSerial = serial;
    return { awarded: true, reward, levelsGained: plans.map(p => p.progress.levelsGained) };
  }
}
