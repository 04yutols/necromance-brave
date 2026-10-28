import { clearDuelState } from '../combat/types.js';
import { AuthorityEquipmentResolver } from '../combat/AuthorityEquipmentResolver.js';
import { CardinalFloorScaler, SeededPRNG, WeaponItem, weaponAttack, WEAPON_ROTATION_TABLE, CardinalEconomyRules as Economy } from '@necromance/cardinal-engine';
import { AllyState, GameSave } from '../store/GameSaveStore.js';
import { BlacksmithAndSoulLabEngine as Forge } from './BlacksmithAndSoulLabEngine.js';
import { AssetTransaction as Assets } from './AssetTransaction.js';
import { TrapConditionManager } from '../combat/TrapConditionManager.js';
import { SoulEquipmentResolver } from '../combat/SoulEquipmentResolver.js';
export class AllyHeuristicEngine {
  public static evaluateItemScore(item: WeaponItem, role: 'DPS' | 'TANK' | 'HEAL'): number {
    const primary = { DPS: ['RAPIER', 'SWORD_1H'], TANK: ['KATANA', 'MACE_2H'], HEAL: ['DAGGER', 'RAPIER'] };
    const secondary = { DPS: ['SCYTHE', 'DAGGER'], TANK: ['AXE_2H', 'SWORD_1H'], HEAL: [] as string[] };
    const pref = primary[role].includes(item.weaponType) ? 1.15 : secondary[role].includes(item.weaponType) ? 1 : 0;
    if (!pref) return -Infinity;
    const potential = weaponAttack({ ...item, plusLevel: Math.max(item.plusLevel, 5) });
    const affixScore = item.affixes.reduce((total, affix) => total + (/DELAY|SPEED/.test(affix) ? { DPS: 45, TANK: 15, HEAL: 40 }[role] : /CRIT/.test(affix) ? { DPS: 40, TANK: 10, HEAL: 15 }[role] : /HP|MITIGATE/.test(affix) ? { DPS: 15, TANK: 50, HEAL: 30 }[role] : /HATE|PARRY/.test(affix) ? { DPS: 10, TANK: 45, HEAL: 0 }[role] : /SP|POTION/.test(affix) ? { DPS: 20, TANK: 20, HEAL: 50 }[role] : 0), 0);
    return potential * { DPS: 1.6, TANK: 0.8, HEAL: 1 }[role] * pref + item.sockets.length * 45 + (item.rarity === 'FLOOR_UNIQUE' ? 250 : 0) + affixScore;
  }
}
export class AllyTownBatchProcessor {
  public static executeOnTownEnter(allies: AllyState[], floor: number, rng: SeededPRNG) {
    const draft = structuredClone(allies), random = new SeededPRNG(rng.getState());
    const result = this.processAllies(draft, floor, random);
    allies.forEach((ally, i) => Object.assign(ally, draft[i])); rng.restoreState(random.getState()); return result;
  }
  private static processAllies(allies: AllyState[], floor: number, rng: SeededPRNG) {
    CardinalFloorScaler.assertFloor(floor); allies.forEach(a => Assets.assertWallet(a.wallet));
    const records: { priority: number; text: string }[] = [];
    const score = (a: AllyState, w: WeaponItem) => AllyHeuristicEngine.evaluateItemScore(w, a.actor.role as 'DPS' | 'TANK' | 'HEAL');
    // Snapshot the loot pool before transfers so no item can be processed twice or lost.
    const pool = allies.flatMap(owner => owner.pendingLoot.splice(0).map(item => ({ owner, item })));
    for (const { owner, item } of pool) {
      const recipient = score(owner, item) > score(owner, owner.equippedWeapon) ? owner : [...allies].filter(a => a !== owner && score(a, item) > score(a, a.equippedWeapon)).sort((a, b) => score(b, item) - score(a, item))[0];
      (recipient ?? owner).pendingLoot.push(item);
      if (recipient && recipient !== owner) records.push({ priority: 1, text: `${owner.actor.name}が${item.name}を${recipient.actor.name}へ譲渡` });
    }
    for (const ally of allies) {
      const before = ally.equippedWeapon;
      const previousPlus = before.plusLevel;
      const candidates = [before, ...ally.pendingLoot];
      const best = candidates.reduce((best, w) => score(ally, w) > score(ally, best) ? w : best, before);
      ally.equippedWeapon = best;
      for (const w of candidates) if (w !== best) ally.wallet.col += Economy.sale(w);
      ally.pendingLoot = [];
      // Phase 3: refill from the ally's own wallet before discretionary upgrades.
      const col = CardinalFloorScaler.getBaseCol(floor);
      for (const [key, max, rate] of [['hp', ally.actor.role === 'DPS' ? 3 : ally.actor.role === 'TANK' ? 4 : 6, Economy.rules.potions.hp], ['cleanse', ally.actor.role === 'HEAL' ? 4 : 2, Economy.rules.potions.cleanse]] as const) {
        const price = Math.max(1, Math.floor(col * rate));
        while (ally.actor.potions[key] < max && ally.wallet.col >= price) { ally.wallet.col -= price; ally.actor.potions[key]++; }
      }
      // Phase 4: bounded by wallet and ores, with a three-attempt ceiling in risky bands.
      let risky = 0;
      while (best.plusLevel < best.maxPlusLevel) {
        const cost = Forge.getUpgradeRequirement(best.floor, best.plusLevel);
        if (ally.wallet.col < cost.col * Economy.rules.allyUpgradeReserves[Math.floor(best.plusLevel / 5)] || ally.wallet[cost.oreType] < cost.oreCount || best.plusLevel >= 5 && risky >= Economy.rules.allyRiskyAttemptCap) break;
        if (best.plusLevel >= 5) risky++;
        Forge.upgrade(best, ally.wallet, rng);
      }
      // Phase 5: preserve boss souls, merge duplicates and fill distinct monster sockets.
      for (const soul of [...ally.souls]) {
        if (!ally.souls.includes(soul)) continue;
        const duplicate = ally.souls.find(s => soul.grade !== 'BOSS_UNIQUE_SOUL' && s !== soul && s.grade === soul.grade && s.monsterId === soul.monsterId && s.rank === soul.rank && s.rank < 5 && !best.sockets.includes(s.id));
        if (duplicate && ally.wallet.col >= (Economy.soulUpgrade(soul).col ?? 0)) Forge.fuse(soul, duplicate, ally.souls, ally.wallet, [best]);
      }
      best.sockets = best.sockets.map(id => ally.souls.some(s => s.id === id) ? id : null);
      for (const soul of [...ally.souls].sort((a, b) => b.rank - a.rank)) {
        const slot = best.sockets.indexOf(null);
        if (slot < 0) break;
        if (!best.sockets.some(id => ally.souls.find(s => s.id === id)?.monsterId === soul.monsterId)) best.sockets[slot] = soul.id;
      }
      for (const soul of [...ally.souls]) if (!best.sockets.includes(soul.id) && soul.grade !== 'BOSS_UNIQUE_SOUL') Forge.salvage(soul, ally.souls, ally.wallet, [best]);
      if (before !== best || best.plusLevel > previousPlus) records.push({ priority: best.rarity === 'FLOOR_UNIQUE' ? 0 : 2, text: `${ally.actor.name}が${best.name} +${best.plusLevel}を装備` });
      clearDuelState(ally.actor);ally.actor.shieldHp=0;ally.actor.shieldRemaining=0;ally.actor.superArmorRemaining=0;delete ally.actor.nextBaseDelayMultiplier;delete ally.actor.nextPostDelayMultiplier;ally.actor.buffs=[];
      delete ally.actor.mealGrade;delete ally.actor.environmentWard;
      SoulEquipmentResolver.apply(ally.actor, best, ally.souls);
      TrapConditionManager.clear(ally.actor);
      ally.actor.hp = ally.actor.maxHp; ally.actor.sp = ally.actor.maxSp; ally.actor.ailments = {}; ally.actor.waitCount = 0; ally.actor.activePostDelay = 0;
    }
    records.sort((a, b) => a.priority - b.priority);
    for (const ally of allies) ally.actionDigestLog.push(...records.map(r => r.text));
    return { banner: records.slice(0, 3).map(r => r.text), journal: records.map(r => r.text) };
  }
  public static returnToTown(save: GameSave, rng: SeededPRNG) {
    const draft = structuredClone(save), random = new SeededPRNG(rng.getState());
    const result = this.processReturn(draft, random);
    Object.assign(save, draft); rng.restoreState(random.getState()); return result;
  }
  private static processReturn(save: GameSave, rng: SeededPRNG) {
    if (save.run.isAntiCrystalLocked) throw new Error('Return crystal is locked');
    const wallet = save.inventory.playerWallet; Assets.assertWallet(wallet);
    wallet.col += save.run.collectedCol;
    for (const k of ['lowOre', 'midOre', 'highOre'] as const) wallet[k] += save.run.collectedOres[k];
    save.inventory.playerWeaponArsenal.push(...save.run.unappraisedLoot.splice(0));
    save.run.collectedCol = 0; save.run.collectedOres = { lowOre: 0, midOre: 0, highOre: 0 };
    save.run.safeLootCount = 0;
    const result = this.executeOnTownEnter(save.inventory.allies, save.profile.currentActiveFloor, rng);
    save.journal.push(...result.journal); save.journal = save.journal.slice(-300);
    const player = save.inventory.player;
    clearDuelState(player);player.authorityParryRemaining=0;player.authorityOpening=true;player.signatureCharge=false;player.tier1Windows={};player.shieldHp=0;player.shieldRemaining=0;player.superArmorRemaining=0;delete player.nextBaseDelayMultiplier;delete player.nextPostDelayMultiplier;player.buffs=[];
    delete player.environmentWard;delete save.run.environmentWard;delete save.run.reconUntilDepth;delete save.run.reconSpotId;delete player.mealGrade; delete save.run.activeCampMealBuff; delete save.run.pendingCamp;
    AuthorityEquipmentResolver.apply(player, save.inventory.playerEquippedWeapon, save.inventory.playerSoulInventory,save.inventory.playerOffHand,save.profile.authority,save.profile.combatTelemetry);
    TrapConditionManager.clear(player);
    delete save.run.pendingTrapEffects; delete save.run.pendingChest; delete save.run.pendingNode;
    player.hp = player.maxHp; player.sp = player.maxSp; player.ailments = {}; player.waitCount = 0; player.activePostDelay = 0;
    save.run.activeSpotId = 'SPOT_01_TOWN'; save.run.currentDepth = 1;
    return result;
  }
}
