import { CardinalTextContextBuilder } from './store/CardinalTextContextBuilder.js';
import { CardinalDungeonDAGGenerator, CardinalMonsterAndSoulGenerator, CardinalFloorScaler, CardinalTownEconomyGenerator, DungeonNode, FloorEcosystemBundle, SPOTS, SPOT_DEPTHS, SpotType, SeededPRNG, WeaponItem, WEAPON_ROTATION_TABLE, TextContextVariables, getFloorContext, CardinalUniqueGenerator, MonsterDef, CombatRule, skills } from '@necromance/cardinal-engine';
import { GameSave, GameSaveStore } from './store/GameSaveStore.js';
import { GlobalEventBus } from './events/GlobalEventBus.js';
import { TelemetryRuntime } from './combat/TelemetryRuntime.js';
import { CombatSession } from './combat/CombatSession.js';
import { AllyAction } from './ai/AllyCombatAIEngine.js';
import { AllyTownBatchProcessor } from './town/AllyTownBatchProcessor.js';
import { BlacksmithAndSoulLabEngine as Forge } from './town/BlacksmithAndSoulLabEngine.js';
import { FloorProgressionAndReconManager } from './dungeon/FloorProgressionAndReconManager.js';
import { CardinalLootResolver, CardinalOreDropResolver, DropSource, uniqueWeaponItem } from './loot/CardinalLootResolver.js';
import { CombatActor, deriveStats, TacticsStance } from './combat/types.js';
import { SoulEquipmentResolver } from './combat/SoulEquipmentResolver.js';
export class GameRuntime {
  public readonly events = new GlobalEventBus();
  public readonly progression: FloorProgressionAndReconManager;
  public combat?: CombatSession;
  public ecosystem: FloorEcosystemBundle;
  private rng: SeededPRNG;
  public message = '';
  constructor(public readonly save: GameSave, private readonly store?: GameSaveStore) {
    this.progression = new FloorProgressionAndReconManager(save, this.events);
    this.ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(save.profile.currentActiveFloor, save.profile.masterSeed);
    this.rng = new SeededPRNG(save.run.randomState ?? SeededPRNG.computeDeterministicSeed(save.profile.masterSeed, save.profile.currentActiveFloor, 0));
    for (const [event, trigger] of [['ON_PARRY_SUCCESS', 'PARRY_MASTER'], ['ON_SWITCH_ENTRY', 'SWITCH_CHAIN'], ['ON_SKILL_CAST', 'SKILL_SEEKER']] as const) this.events.on<{ actorId: string }>(event, payload => {
      if (payload.actorId === 'PLAYER') TelemetryRuntime.record(this.save, trigger);
      TelemetryRuntime.trigger(this.save, event, this.save.inventory.player);
    });
    this.events.on<{ actorId: string }>('ON_ACTOR_TURN_START', payload => { if (payload.actorId === 'PLAYER') TelemetryRuntime.trigger(this.save, 'ON_ACTOR_TURN_START', this.save.inventory.player); });

    if (save.run.combatSnapshot) {
      this.combat = CombatSession.restore(save.run.combatSnapshot, this.events);
      this.rng = this.combat.rng;
      save.inventory.player = this.combat.party.find(a => a.role === 'PLAYER')!;
      save.inventory.allies.forEach(a => a.actor = this.combat!.party.find(p => p.role === a.actor.role)!);
    } else if (this.party.some(a => a.soulRulesetVersion) || [save.inventory.playerEquippedWeapon, ...save.inventory.allies.map(a => a.equippedWeapon)].some(w => w.sockets.some(Boolean))) this.refreshEquipment();
  }
  public get random() { return this.rng; }
  public get party() { return [this.save.inventory.player, ...this.save.inventory.allies.map(a => a.actor)]; }
  public get floor() { return this.save.profile.currentActiveFloor; }
  public get state() { return this.progression.state; }
  public get atTown() { return this.save.run.activeSpotId === SPOTS[0]; }
  public refreshEquipment() {
    if (this.combat && !this.combat.finished) throw new Error('Cannot change equipment during combat');
    const inv = this.save.inventory;
    SoulEquipmentResolver.apply(inv.player, inv.playerEquippedWeapon, inv.playerSoulInventory);
    inv.player.proficiency = this.save.profile.proficiencyMap[inv.playerEquippedWeapon.weaponType] ?? 0;
    for (const ally of inv.allies) SoulEquipmentResolver.apply(ally.actor, ally.equippedWeapon, ally.souls);
  }
  public async persist(checkpoint?: 'ON_TOWN_ENTER' | 'ON_FLOOR_BOSS_VICTORY') {
    this.save.run.combatSnapshot = this.combat?.snapshot();
    this.save.run.randomState = this.rng.getState();
    await this.store?.persist(this.save, checkpoint);
  }
  public routeCards() {
    const run = this.save.run;
    const rows = CardinalDungeonDAGGenerator.generate(this.floor, run.activeSpotId, this.save.profile.masterSeed);
    return (rows[run.currentDepth - 1] ?? []).map(node => ({ node, revealed: this.progression.scout(node, new SeededPRNG(SeededPRNG.computeDeterministicSeed(this.save.profile.masterSeed, this.floor, node.depth * 100 + node.lane))) }));
  }
  public startSpot(spot: SpotType, depth = 1) {
    if (this.combat || !this.atTown) throw new Error('Return to town before changing routes');
    this.progression.start(spot, depth); this.save.run.safeLootCount = this.save.run.unappraisedLoot.length;
    this.message = `${this.ecosystem.context.spots[(['town', 'field', 'outpost', 'subDungeon', 'shrine', 'labyrinth'] as const)[SPOTS.indexOf(spot)]]}へ出発`;
  }
  private encounter(definition: MonsterDef, rule?: CombatRule) {
    for (const actor of this.party) { actor.damageTaken = 0; actor.waitCount = 0; actor.activePostDelay = 0; actor.parryRemaining = 0; actor.provokeRemaining = 0; actor.guardRemaining = 0; actor.buffs = []; actor.resistance = {}; }
    this.refreshEquipment();
    this.combat = new CombatSession(this.party, definition, this.state.milestoneFlags, this.rng, this.events, rule);
    this.combat.formation.setStance(this.save.profile.currentTacticsStance);
  }
  public chooseNode(lane: number) {
    if (this.combat) throw new Error('A battle is already active');
    const card = this.routeCards().find(c => c.node.lane === lane);
    if (!card) throw new Error('Route card unavailable');
    const node = card.node, run = this.save.run;
    run.pendingNode = node;
    if (node.terminal && run.activeSpotId === SPOTS[3]) { this.encounter(this.ecosystem.monsters[6], 'RULE_B_PART_BREAK'); return; }
    if (node.terminal && run.activeSpotId === SPOTS[2]) { this.encounter(this.ecosystem.monsters[4]); return; }
    if (node.type === 'NODE_05_SAFE_CAMP') {
      for (const actor of this.party) { actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(actor.maxHp * 0.3)); actor.sp = Math.min(actor.maxSp, actor.sp + 30); }
      run.safeLootCount = run.unappraisedLoot.length; this.materials('SAFE_GATHER'); this.resolvePending(); this.message = '野営で全員のHP/SPが30%回復した'; return;
    }
    if (node.type === 'NODE_08_MONOLITH') { this.resolvePending(); this.message = '古代石碑を解読した。探索の記録に碑文を残す'; return; }
    if (node.type === 'NODE_04_ANTI_CRYSTAL') { run.isAntiCrystalLocked = true; run.antiCrystalWaves = 3; }
    if (node.type === 'NODE_03_TRAP_CHEST') {
      // TrapDC has no defined numeric formula in the supplied specs; chest opening uses the explicit trap branch until a DC is provided.
      if (this.rng.nextFloat() < 0.3) { this.message = '宝箱が魔獣へ変わった'; this.encounter(this.ecosystem.monsters[4]); }
      else { for (const actor of this.party) actor.hp = Math.max(1, actor.hp - Math.floor(actor.maxHp * 0.15)); this.materials('TREASURE'); this.addRandomWeapon(); this.resolvePending(); this.message = '罠が発動した。宝箱の中身を確保'; }
    } else this.encounter(this.ecosystem.monsters[node.type === 'NODE_02_ELITE' || node.type === 'NODE_07_RED_AMBUSH' ? 4 : run.activeSpotId === SPOTS[5] ? 3 : run.activeSpotId === SPOTS[3] ? 2 : 0], node.type === 'NODE_06_VIP_RESCUE' ? 'RULE_C_VIP_RESCUE' : node.type === 'NODE_07_RED_AMBUSH' ? 'RULE_E_MIRROR_DUEL' : undefined);
  }
  private resolvePending() {
    const node = this.save.run.pendingNode;
    if (!node) return;
    this.progression.resolve(node);
    if (node.terminal) {
      if (this.save.run.activeSpotId === SPOTS[2]) this.progression.clearMilestone(0);
      if (this.save.run.activeSpotId === SPOTS[4]) this.progression.clearMilestone(2);
      this.message = '最奥へ到達した。街へ帰還して準備を整えよう';
    }
    delete this.save.run.pendingNode;
  }
  public startBoss() { if (!this.atTown && this.save.run.activeSpotId !== SPOTS[5]) throw new Error('Boss route unavailable'); this.progression.beginBoss(); this.save.run.activeSpotId = SPOTS[5]; this.encounter(this.ecosystem.monsters[7]); }
  public changeStance(stance: TacticsStance) { this.save.profile.currentTacticsStance = stance; this.combat?.formation.setStance(stance); }
  public advance(action?: AllyAction) {
    if (!this.combat) return;
    if (action?.kind === 'PARRY' && this.combat.canPlayerParry) this.combat.execute(this.save.inventory.player, action);
    else if (action && this.combat.nextActor()?.role === 'PLAYER') this.combat.step(action);
    else this.combat.step();
    let guard = 0;
    while (this.combat && !this.combat.finished && this.save.inventory.player.hp > 0 && this.combat.nextActor()?.role !== 'PLAYER') {
      if (++guard > 10000) throw new Error('No player turn reached');
      if (this.combat.pauseAtCounterWindow()) break;
      this.combat.step();
    }
    if (this.combat?.finished || this.save.inventory.player.hp <= 0) this.finishCombat();
  }
  public switch() {
    if (!this.combat) return;
    const outgoing = this.combat.party.find(a => this.combat!.formation.isFront(a) && a.activePostDelay > 0);
    if (outgoing) this.combat.switch(outgoing);
    if (this.combat.finished) this.finishCombat();
  }
  private finishCombat() {
    const combat = this.combat!;
    const player = this.save.inventory.player;
    this.save.profile.proficiencyMap[player.weaponType] = player.proficiency;
    if (combat.won && player.hp > 0) {
      const enemy = combat.enemy.definition;
      this.materials(enemy.rank);
      const unique = CardinalLootResolver.resolveEnemyDrop(this.state, enemy.rank, this.rng);
      unique.forEach((won, i) => { if (!won) return; const w = uniqueWeaponItem(this.floor, `${this.rng.nextInt(0, 0xffffffff)}_${i}`); if (i === 0) this.save.run.unappraisedLoot.push(w); else this.save.inventory.allies[i - 1].pendingLoot.push(w); });
      for (let i = 0; i < 4; i++) if (this.rng.nextFloat() < enemy.soulDropRate) {
        const soul = { ...structuredClone(enemy.soul), id: `${enemy.soul.id}_${this.rng.nextInt(0, 0xffffffff)}_${i}` };
        if (!i) this.save.inventory.playerSoulInventory.push(soul); else this.save.inventory.allies[i - 1].souls.push(soul);
      }
      if (combat.breaks) TelemetryRuntime.record(this.save, 'BREAK_CRUSHER', combat.breaks);
      if (player.damageTaken === 0) TelemetryRuntime.record(this.save, 'FLAWLESS_WIN');
      if (player.hp / player.maxHp <= 0.1) TelemetryRuntime.record(this.save, 'CLUTCH_HP10');
      this.gainLevel();
      if (enemy.rank === 'FLOOR_BOSS') { this.progression.bossVictory(); this.message = '階層主を討伐。次層への門が開いた'; }
      else {
        if (enemy.rank === 'SUB_BOSS') this.progression.clearMilestone(1);
        if (enemy.rank === 'ELITE') { const idx = this.save.run.activeSpotId === SPOTS[5] ? 4 : 3; this.state.counters[`elite${idx}`] = (this.state.counters[`elite${idx}`] ?? 0) + 1; if (this.state.counters[`elite${idx}`] >= 3) this.progression.clearMilestone(idx); }
        for (let i = 0; i < 4; i++) if (this.rng.nextFloat() < 0.2) this.addRandomWeapon(false, i);
        const run = this.save.run;
        if (run.isAntiCrystalLocked && --run.antiCrystalWaves > 0) { this.encounter(this.ecosystem.monsters[run.antiCrystalWaves === 1 ? 4 : 0], run.antiCrystalWaves === 1 ? 'RULE_A_SEAL_CORE' : undefined); return; }
        if (run.isAntiCrystalLocked) { run.isAntiCrystalLocked = false; this.materials('ANTI_CRYSTAL'); for (let i = 0; i < 4; i++) this.addRandomWeapon(true, i); }
        if (run.pendingNode?.type === 'NODE_06_VIP_RESCUE') this.progression.clearMilestone(5);
        this.resolvePending(); this.message = '戦闘に勝利。探索を続けられる';
      }
    } else {
      this.message = '緊急送還。鉱石とColを保持して街へ帰還した';
      this.save.run.unappraisedLoot.splice(this.save.run.safeLootCount); this.save.run.isAntiCrystalLocked = false;
      this.combat = undefined; this.returnToTown(); return;
    }
    this.save.run.formationSlots = [...combat.formation.slots];
    this.combat = undefined; delete this.save.run.combatSnapshot;
  }
  private materials(source: DropSource) {
    for (let i = 0; i < 4; i++) {
      const drop = CardinalOreDropResolver.rollMaterialDrops(this.floor, source, this.rng);
      if (i === 0) { this.save.run.collectedCol += drop.col; for (const k of ['lowOre', 'midOre', 'highOre'] as const) this.save.run.collectedOres[k] += drop[k]; }
      else {
        const ally = this.save.inventory.allies[i - 1];
        for (const k of ['col', 'lowOre', 'midOre', 'highOre'] as const) ally.wallet[k] += drop[k];
        if (ally.equippedWeapon.plusLevel >= 5 && ally.wallet.lowOre >= 15) Forge.refineUpperOre(ally.wallet, 'midOre', 1);
        if (ally.equippedWeapon.plusLevel >= 10 && ally.wallet.midOre >= 15) Forge.refineUpperOre(ally.wallet, 'highOre', 1);
      }
    }
  }
  private addRandomWeapon(rare = false, recipient = 0) {
    const stock = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(this.floor, rare ? 1 : this.state.milestoneFlags, this.rng.getState()).stock;
    const w = structuredClone(rare ? stock[stock.length - 1] : this.rng.pick(stock)); w.id += `_${this.rng.nextInt(0, 0xffffffff)}`;
    if (recipient === 0) this.save.run.unappraisedLoot.push(w);
    else this.save.inventory.allies[recipient - 1].pendingLoot.push(w);
  }
  private gainLevel() {
    const cap = this.state.milestoneFlags & 2 ? CardinalFloorScaler.computeFloorSnapshot(this.floor).levelCapMax : CardinalFloorScaler.computeFloorSnapshot(this.floor).levelCapInitial;
    // One completed combat grants one level until the floor cap; XP curve is unspecified.
    for (const actor of this.party) if (actor.level < cap) {
      const gains = actor.role === 'DPS' ? [3, 1, 2, 1] : actor.role === 'TANK' ? [2, 4, 0, 1] : actor.role === 'HEAL' ? [0, 2, 3, 2] : [1, 1, 1, 1];
      actor.level++;
      const base = actor.baseStats ?? actor.stats;
      (['STR', 'VIT', 'AGI', 'DEX'] as const).forEach((key, i) => base[key] += gains[i]);
      if (actor.role === 'PLAYER') { this.save.profile.playerLevel = actor.level; this.save.profile.playerBaseStats = { ...base }; this.save.profile.unallocatedStatPoints += 3; }
      const previousMax = actor.maxHp;
      const ally = this.save.inventory.allies.find(a => a.actor === actor);
      SoulEquipmentResolver.apply(actor, ally?.equippedWeapon ?? this.save.inventory.playerEquippedWeapon, ally?.souls ?? this.save.inventory.playerSoulInventory);
      if (actor.hp > 0) actor.hp = Math.min(actor.maxHp, actor.hp + Math.max(0, actor.maxHp - previousMax));
    }
  }
  public allocateStat(stat: 'STR' | 'VIT' | 'AGI' | 'DEX') {
    if (this.save.profile.unallocatedStatPoints <= 0 || this.combat) throw new Error('No available stat points');
    const player = this.save.inventory.player;
    (player.baseStats ?? player.stats)[stat]++; this.save.profile.unallocatedStatPoints--;
    this.save.profile.playerBaseStats = { ...(player.baseStats ?? player.stats) };
    this.refreshEquipment();
  }
  public returnToTown() {
    if (this.combat && !this.combat.finished) throw new Error('Cannot return during battle');
    const result = AllyTownBatchProcessor.returnToTown(this.save, this.rng);
    this.combat = undefined; delete this.save.run.combatSnapshot; delete this.save.run.pendingNode;
    this.events.emit('ON_TOWN_ENTER', { floor: this.floor, returnReason: 'RETURN', digest: result.banner });
    return result;
  }
  public moveFloor(floor: number) {
    CardinalFloorScaler.assertFloor(floor);
    if (!this.atTown || this.combat || floor > this.save.profile.highestFloorReached) throw new Error('Floor unavailable');
    const fromTier = this.save.inventory.oreTier, toTier = CardinalFloorScaler.getTier(floor);
    if (toTier > fromTier) for (const wallet of [this.save.inventory.playerWallet, ...this.save.inventory.allies.map(a => a.wallet)]) Forge.convertTier(wallet, fromTier, toTier);
    this.save.inventory.oreTier = Math.max(fromTier, toTier);
    this.save.profile.currentActiveFloor = floor; this.ecosystem = CardinalMonsterAndSoulGenerator.generateFloorEcosystem(floor, this.save.profile.masterSeed);
    this.events.emit('ON_FLOOR_UNLOCKED', { floor });
  }
  public purchase(weapon: WeaponItem) {
    if (!this.atTown || this.save.inventory.playerWallet.col < weapon.price) throw new Error('Insufficient Col');
    this.save.inventory.playerWallet.col -= weapon.price; this.save.inventory.playerWeaponArsenal.push({ ...structuredClone(weapon), id: `${weapon.id}_${this.rng.nextInt(0, 0xffffffff)}` });
  }
  public equip(id: string) {
    if (!this.atTown) throw new Error('Equip weapons in town');
    const index = this.save.inventory.playerWeaponArsenal.findIndex(w => w.id === id); if (index < 0) throw new Error('Weapon unavailable');
    const previous = this.save.inventory.playerEquippedWeapon; this.save.inventory.playerEquippedWeapon = this.save.inventory.playerWeaponArsenal[index]; this.save.inventory.playerWeaponArsenal[index] = previous;
    this.refreshEquipment();
  }
  public textContext(): TextContextVariables { return CardinalTextContextBuilder.buildSnapshot(this.save); }
}
