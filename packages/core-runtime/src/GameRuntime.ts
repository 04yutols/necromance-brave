import {PartyQuestManager} from './dungeon/PartyQuestManager.js';
import {NarrativeRuntime} from './narrative/NarrativeRuntime.js';
import {AuthoredFloorResolver} from '@necromance/cardinal-engine';
import {savedFloorDefinition,savedFloorEcosystem} from './store/ResolvedFloor.js';
import {CampaignQuestManager} from './dungeon/CampaignQuestManager.js';
import { SkillMasteryManager } from './combat/SkillMasteryManager.js';
import { CardinalEncounterRules as Encounters, SyllableNameGenerator } from '@necromance/cardinal-engine';
import { AuthorityTrialManager as Trial } from './combat/AuthorityTrialManager.js';
import { AuthorityTrialBattle } from './combat/AuthorityTrialBattle.js';
import { AuthorityEquipmentResolver } from './combat/AuthorityEquipmentResolver.js';
import { CardinalShieldGenerator, ShieldItem } from '@necromance/cardinal-engine';
import { TelemetryEffectResolver as T1 } from './combat/TelemetryEffectResolver.js';
import { AssetTransaction as Assets } from './town/AssetTransaction.js';
import { CardinalTextContextBuilder } from './store/CardinalTextContextBuilder.js';
import { CardinalDungeonDAGGenerator, CardinalMonsterAndSoulGenerator, CardinalFloorScaler, CardinalTownEconomyGenerator, DungeonNode, FloorEcosystemBundle, SPOTS, SPOT_DEPTHS, SpotType, SeededPRNG, WeaponItem, WEAPON_ROTATION_TABLE, TextContextVariables, getFloorContext, CardinalUniqueGenerator, MonsterDef, CombatRule, skills, CardinalTrapRules as Traps, ChestChoice, TRAP_EFFECTS, CardinalEconomyRules as Economy, MealGrade, IngredientSource } from '@necromance/cardinal-engine';
import { GameSave, GameSaveStore } from './store/GameSaveStore.js';
import { GlobalEventBus } from './events/GlobalEventBus.js';
import { TelemetryRuntime } from './combat/TelemetryRuntime.js';
import { CombatSession } from './combat/CombatSession.js';
import { AllyAction } from './ai/AllyCombatAIEngine.js';
import { AllyTownBatchProcessor } from './town/AllyTownBatchProcessor.js';
import { BlacksmithAndSoulLabEngine as Forge } from './town/BlacksmithAndSoulLabEngine.js';
import { FloorProgressionAndReconManager } from './dungeon/FloorProgressionAndReconManager.js';
import { CardinalLootResolver, CardinalOreDropResolver, DropSource, uniqueWeaponItem } from './loot/CardinalLootResolver.js';
import { CombatActor, clearDuelState, deriveStats, TacticsStance } from './combat/types.js';
import { ExperienceProgressionManager } from './combat/ExperienceProgressionManager.js';
import { TrapConditionManager } from './combat/TrapConditionManager.js';
import { SoulEquipmentResolver } from './combat/SoulEquipmentResolver.js';
export class GameRuntime {
  public readonly narrative:NarrativeRuntime;
  public readonly events = new GlobalEventBus();
  public readonly progression: FloorProgressionAndReconManager;
  public combat?: CombatSession;
  public ecosystem: FloorEcosystemBundle;
  private rng: SeededPRNG;
  public message = '';
  constructor(public readonly save: GameSave, private readonly store?: GameSaveStore,private readonly worldOptions?:{bossCleared:(floor:number)=>boolean;bossSealed:(floor:number)=>boolean}) {
    if(save.profile.counterSupport!==undefined&&typeof save.profile.counterSupport!=='boolean')throw new Error('Invalid counter support order');
    NarrativeRuntime.validate(save.profile.narrative);this.narrative=new NarrativeRuntime(save);
    this.events.on('ON_MILESTONE_UPDATED',p=>this.narrative.observe(()=>{if(p.milestoneIdx===1)this.narrative.sealed();if(p.milestoneIdx===8)this.narrative.gazette('DOOR');}));
    this.events.on('ON_BOSS_BATTLE_INIT',()=>this.narrative.observe(()=>this.narrative.bossOpening(this.worldOptions?.bossSealed(this.floor))));
    this.events.on('ON_BOSS_PHASE_2',()=>{if(!this.isAuthorityTrial&&this.combat?.enemy.definition.rank==='FLOOR_BOSS')this.narrative.observe(()=>this.narrative.phase2(this.worldOptions?!this.combat?.enemy.definition.environmentalAura:undefined));});
    this.events.on('ON_FLOOR_BOSS_VICTORY',()=>this.narrative.observe(()=>this.narrative.victory()));
    this.events.on('ON_FLOOR_UNLOCKED',()=>this.narrative.observe(()=>this.narrative.arrival()));
    this.events.on('ON_TOWN_ENTER',()=>this.narrative.observe(()=>{for(const role of ['DPS','TANK','HEAL'] as const)this.narrative.dialogue(role);}));
    AuthoredFloorResolver.validate(save.profile.floorDefinitions);
    this.progression = new FloorProgressionAndReconManager(save, this.events,!!worldOptions);
    CampaignQuestManager.validate(save); PartyQuestManager.validate(save);
    this.validateTrapQueue();
    TelemetryRuntime.validateCursor(save);
    if (save.run.pendingCamp) this.validateCamp();
    if (save.run.activeCampMealBuff) Economy.meal(save.run.activeCampMealBuff);
    if (save.run.pendingTrapEffects && save.run.combatSnapshot) throw new Error('Pending traps must be consumed before combat is saved');
    if (save.run.pendingChest) {
      if (save.run.combatSnapshot) throw new Error('A chest choice cannot coexist with combat');
      this.validateChest();
    }
    this.ecosystem = savedFloorEcosystem(save);
    this.rng = new SeededPRNG(save.run.randomState ?? SeededPRNG.computeDeterministicSeed(save.profile.masterSeed, save.profile.currentActiveFloor, 0));
    for (const event of ['ON_PARRY_SUCCESS', 'ON_SWITCH_ENTRY', 'ON_SKILL_CAST'] as const) this.events.on(event, payload => {
      if (!this.isAuthorityTrial && !this.save.inventory.player.tier1Skills && (payload.actorId === this.save.inventory.player.id || event === 'ON_SWITCH_ENTRY' && 'outgoingId' in payload && payload.outgoingId === this.save.inventory.player.id)) TelemetryRuntime.trigger(this.save, event, this.save.inventory.player);
    });
    this.events.on('ON_ACTOR_TURN_START', payload => { if (!this.isAuthorityTrial && !this.save.inventory.player.tier1Skills && payload.actorId === this.save.inventory.player.id) TelemetryRuntime.trigger(this.save, 'ON_ACTOR_TURN_START', this.save.inventory.player); });

    if(save.profile.authorityTrial?.status==='ACTIVE'&&save.profile.authorityTrial.battle){
      if(save.run.combatSnapshot)throw new Error('Trial and exploration combat cannot coexist');
      this.combat=AuthorityTrialBattle.create(save.profile.authorityTrial.battle,this.floor,this.events);
    } else if (save.run.combatSnapshot) {
      this.combat = CombatSession.restore(save.run.combatSnapshot, this.events);
      this.rng = this.combat.rng;
      save.run.combatSerial ??= (save.run.lastSettledCombatSerial ?? 0) + 1;
      save.inventory.player = this.combat.party.find(a => a.role === 'PLAYER')!;
      save.inventory.allies.forEach(a => a.actor = this.combat!.party.find(p => p.role === a.actor.role)!);
    } else if (this.party.some(a => a.soulRulesetVersion) || [save.inventory.playerEquippedWeapon, ...save.inventory.allies.map(a => a.equippedWeapon)].some(w => w.sockets.some(Boolean))) this.refreshEquipment();
  }
  private validateCamp() {
    const c = this.save.run.pendingCamp, node = this.save.run.pendingNode;
    if (!c || c.rulesetVersion !== Economy.version || this.save.run.pendingChest || this.save.run.combatSnapshot || !node || node.type !== 'NODE_05_SAFE_CAMP' || c.floor !== this.floor || c.spotId !== this.save.run.activeSpotId || c.depth !== this.save.run.currentDepth || c.nodeId !== node.id) throw new Error('Invalid camp checkpoint');
    if(!CardinalDungeonDAGGenerator.matches(node,this.floor,c.spotId,this.save.profile.masterSeed,!!this.save.profile.campaignRulesetVersion))throw new Error('Camp does not match the selected route');
  }
  public cook(grade: MealGrade) {
    if (this.combat) throw new Error('Cannot cook during battle');
    const snapshot = structuredClone(this.save), randomState = this.rng.getState();
    try { this.prepareMeal(grade); } catch (error) { Object.assign(this.save, snapshot); this.rng.restoreState(randomState); throw error; }
  }
  private prepareMeal(grade: MealGrade) {
    if (this.combat) throw new Error('Cannot cook during battle');
    this.validateCamp();
    Assets.assertWallet(this.save.inventory.playerWallet); this.save.inventory.allies.forEach(a => Assets.assertWallet(a.wallet));
    const meal = Economy.meal(grade), inv = this.save.inventory, food = inv.playerIngredients ?? Economy.emptyIngredients();
    for (const key of ['meat', 'herb', 'rabbit'] as const) if (!Number.isSafeInteger(food[key]) || food[key] < meal.cost[key]) throw new Error('Insufficient cooking ingredients');
    // Prepare every equipment result before consuming ingredients or changing any actor.
    const actors = this.party.map(a => structuredClone(a));
    actors.forEach((actor, i) => {
      actor.mealGrade = grade;
      if(i)SoulEquipmentResolver.apply(actor,inv.allies[i-1].equippedWeapon,inv.allies[i-1].souls);else AuthorityEquipmentResolver.apply(actor,inv.playerEquippedWeapon,inv.playerSoulInventory,inv.playerOffHand,this.save.profile.authority,this.save.profile.combatTelemetry);
      actor.hp = Math.min(actor.maxHp, actor.hp + Math.floor(actor.maxHp * meal.healPct));
      actor.sp = Math.min(actor.maxSp, actor.sp + Math.floor(actor.maxSp * meal.healPct));
    });
    for (const key of ['meat', 'herb', 'rabbit'] as const) food[key] -= meal.cost[key];
    inv.playerIngredients = food; this.party.forEach((a, i) => Object.assign(a, actors[i]));
    this.save.run.activeCampMealBuff = grade; delete this.save.run.pendingCamp;
    this.save.run.safeLootCount = this.save.run.unappraisedLoot.length;
    const meals=(this.state.counters.QUEST_MEALS??0)+1;if(!Number.isSafeInteger(meals))throw new Error('Quest counter overflow');this.state.counters.QUEST_MEALS=meals;
    this.materials('SAFE_GATHER'); this.awardIngredients('SAFE_GATHER'); this.resolvePending();
    this.message = `${meal.name}で全員のHP/SPが${meal.healPct * 100}%回復した`;
  }
  private awardIngredients(source: IngredientSource) {
    const inv = this.save.inventory;
    for (let i = 0; i < 4; i++) {
      const food = i ? (inv.allies[i - 1].ingredients ??= Economy.emptyIngredients()) : (inv.playerIngredients ??= Economy.emptyIngredients());
      const drop = Economy.rollIngredients(source, this.rng);
      for (const key of ['meat', 'herb', 'rabbit'] as const) food[key] += drop[key];
    }
  }
  public purchaseIntel(id: string) {
    if (!this.atTown || this.combat) throw new Error('Buy intel in town');
    const quote = Economy.intel(this.floor, id);
    if (this.state.purchasedIntelFlags & quote.flag) throw new Error('Intel already purchased on this floor');
    Assets.spend(this.save.inventory.playerWallet, { col: quote.col }); this.state.purchasedIntelFlags |= quote.flag;
  }
  public purchasePotion(kind: 'hp' | 'cleanse') {
    if (!this.atTown || this.combat || !['hp', 'cleanse'].includes(kind)) throw new Error('Potion shop unavailable');
    const actor = this.save.inventory.player;
    if (!Number.isSafeInteger(actor.potions[kind]) || actor.potions[kind] < 0 || actor.potions[kind] >= 99) throw new Error('Potion inventory cap');
    Assets.spend(this.save.inventory.playerWallet, { col: Economy.col(this.floor, Economy.rules.potions[kind]) }); actor.potions[kind]++;
  }
  public recover(id: string) {
    if (!this.atTown || this.combat) throw new Error('Recover equipment in town');
    const inv = this.save.inventory, parcel = inv.recoveryParcels?.find(p => p.id === id);
    if (!parcel) throw new Error('Recovery parcel unavailable');
    const ids = parcel.items.map(w => w.id), owned = [inv.playerEquippedWeapon, ...inv.playerWeaponArsenal,...(inv.playerOffHand?[inv.playerOffHand]:[])];
    if (new Set(ids).size !== ids.length || owned.some(w => ids.includes(w.id))) throw new Error('Duplicate recovery item');
    Assets.spend(inv.playerWallet, { col: Economy.recovery(parcel.floor, parcel.items.length) });
    inv.playerWeaponArsenal.push(...parcel.items); inv.recoveryParcels!.splice(inv.recoveryParcels!.indexOf(parcel), 1);
  }
  private validateTrapQueue() {
    const queue = this.save.run.pendingTrapEffects;
    if (queue && (queue.rulesetVersion !== Traps.version || !Array.isArray(queue.effects) || !queue.effects.length || queue.effects.length > TRAP_EFFECTS.length || new Set(queue.effects).size !== queue.effects.length || queue.effects.some(e => !TRAP_EFFECTS.includes(e)))) throw new Error('Invalid pending trap effects');
  }
  private validateChest() {
    const c = this.save.run.pendingChest, node = this.save.run.pendingNode;
    if (!c || c.rulesetVersion !== Traps.version || !node || node.type !== 'NODE_03_TRAP_CHEST' || c.floor !== this.floor || c.spotId !== this.save.run.activeSpotId || c.depth !== this.save.run.currentDepth || node.depth !== c.depth || node.id !== c.nodeId) throw new Error('Pending chest is missing or inconsistent');
    if(!CardinalDungeonDAGGenerator.matches(node,this.floor,c.spotId,this.save.profile.masterSeed,!!this.save.profile.campaignRulesetVersion))throw new Error('Pending chest does not match the selected route');
  }
  public get chestOffer() {
    if (!this.save.run.pendingChest) return undefined;
    this.validateChest(); this.validateTrapQueue();
    const player = this.save.inventory.player;
    return { ...Traps.snapshot(this.floor), disarmChance: Traps.disarmChance(this.floor, player.stats.DEX, player.stats.AGI) };
  }
  public resolveChest(choice: ChestChoice) {
    if (this.combat) throw new Error('A battle is already active');
    this.validateChest(); this.validateTrapQueue();
    const player = this.save.inventory.player;
    const outcome = Traps.resolve(this.floor, player.stats.DEX, player.stats.AGI, choice, this.rng);
    delete this.save.run.pendingChest;
    if (outcome === 'MIMIC') {
      this.message = '宝箱がアビス・ミミックへ変わった';
      this.encounter(Traps.generateMimic(this.floor, this.save.profile.masterSeed));
    } else {
      if (outcome === 'ENVIRONMENT') {
        for (const actor of this.party) if (actor.hp > 0) actor.hp = Math.max(1, actor.hp - Math.floor(actor.maxHp * Traps.rules.partyDamagePct));
        const prior = this.save.run.pendingTrapEffects;
        if (prior && prior.rulesetVersion !== Traps.version) throw new Error('Unsupported pending trap rules');
        this.save.run.pendingTrapEffects = { rulesetVersion: Traps.version, effects: [...new Set([...(prior?.effects ?? []), Traps.effect(this.floor)])] };
      }
      this.awardChest(false); this.resolvePending();
      this.message = outcome === 'SUCCESS' ? '罠の解除に成功。宝箱の中身を確保した' : '罠が発動。次の1戦闘に30cの罠効果を受ける。宝箱の中身を確保した';
    }
    return outcome;
  }
  private awardChest(mimic: boolean) {
    this.materials('TREASURE', mimic ? Traps.rules.mimic.treasureMultiplier : 1);
    for (let i = 0; i < 4; i++) this.addRandomWeapon(mimic, i);
  }
  public get random() { return this.rng; }
  public get isAuthorityTrial(){return this.save.profile.authorityTrial?.status==='ACTIVE'&&!!this.combat?.mirrorMode;}
  public get party() { if(this.isAuthorityTrial)return this.combat!.party;return [this.save.inventory.player, ...this.save.inventory.allies.map(a => a.actor)]; }
  public get floor() { return this.save.profile.currentActiveFloor; }
  public get floorDefinition(){return savedFloorDefinition(this.save);}
  public get market(){return CardinalTownEconomyGenerator.generateTownMarketAndRecipes(this.floor,this.state.milestoneFlags,this.save.profile.masterSeed,this.ecosystem);}
  public installFloorPackage(raw:unknown){
    if(!this.atTown||this.combat)throw new Error('階層パックは街で読み込んでください');
    const definition=AuthoredFloorResolver.fromPackage(raw),previous=this.save.profile.floorDefinitions?.find(d=>d.floor===definition.floor);
    if(previous?.definitionId===definition.definitionId)return definition;
    const state=this.save.floors[definition.floor-1];
    if(state.milestoneFlags||state.bossRoomState||state.purchasedIntelFlags||state.soldMapMilestonePct||state.uniquePityPoints||state.resolvedNodes.length||Object.keys(state.counters).length||state.questClaims?.length||state.spotExplorePct.slice(1).some(n=>n>0))throw new Error('進行済みの階層は差し替えできません');
    const next=[...(this.save.profile.floorDefinitions??[]).filter(d=>d.floor!==definition.floor),definition].sort((a,b)=>a.floor-b.floor);AuthoredFloorResolver.validate(next);
    const ecosystem=definition.floor===this.floor?AuthoredFloorResolver.ecosystem(this.floor,this.save.profile.masterSeed,definition):undefined;
    this.save.profile.floorDefinitions=next;if(ecosystem)this.ecosystem=ecosystem;return definition;
  }
  public get quests(){return this.save.profile.partyQuests?new PartyQuestManager(this.save,this.worldOptions?.bossCleared):new CampaignQuestManager(this.save);}
  public acceptQuest(id:string){if(!this.atTown||this.combat)throw new Error('Accept quests in town');if(!this.save.profile.partyQuests)throw new Error('Party quests are not enabled');return new PartyQuestManager(this.save,this.worldOptions?.bossCleared).accept(id);}
  public enableCampaign(){if(!this.atTown||this.combat)throw new Error('Enable the campaign in town');this.save.profile.campaignRulesetVersion='1.0.0';}
  public claimQuest(id:string){if(!this.atTown||this.combat)throw new Error('Report quests in town');return this.quests.claim(id);}
  public get state() { return this.progression.state; }
  public get atTown() { return this.save.run.activeSpotId === SPOTS[0]; }
  public refreshEquipment() {
    if (this.combat && !this.combat.finished) throw new Error('Cannot change equipment during combat');
    const inv = this.save.inventory;
    AuthorityEquipmentResolver.apply(inv.player, inv.playerEquippedWeapon, inv.playerSoulInventory,inv.playerOffHand,this.save.profile.authority,this.save.profile.combatTelemetry);
    inv.player.proficiency = this.save.profile.proficiencyMap[inv.playerEquippedWeapon.weaponType] ?? 0;
    for (const ally of inv.allies) SoulEquipmentResolver.apply(ally.actor, ally.equippedWeapon, ally.souls);
  }
  private syncTelemetry() {
    if(this.combat){ this.save.run.combatSerial ??= (this.save.run.lastSettledCombatSerial ?? 0) + 1; TelemetryRuntime.syncCombat(this.save,this.combat); }
  }
  private checkpointTrial(){const state=this.save.profile.authorityTrial;if(!state?.battle||!this.combat)throw new Error('Trial checkpoint unavailable');Trial.checkpoint(this.save,AuthorityTrialBattle.checkpoint(state.battle,this.combat));}
  public async persist(checkpoint?: 'ON_TOWN_ENTER' | 'ON_FLOOR_BOSS_VICTORY') {
    if(this.isAuthorityTrial){this.checkpointTrial();await this.store?.persist(this.save);return;}
    this.checkpoint();
    await this.store?.persist(this.save, checkpoint??(this.atTown&&!this.combat?'ON_TOWN_ENTER':undefined));
  }
  public checkpoint(){this.syncTelemetry();this.save.run.combatSnapshot=this.combat?.snapshot();this.save.run.randomState=this.rng.getState();}
  public routeCards() {
    const run = this.save.run;
    if (run.pendingChest || run.pendingCamp) return [];
    const rows = CardinalDungeonDAGGenerator.generate(this.floor, run.activeSpotId, this.save.profile.masterSeed,!!this.save.profile.campaignRulesetVersion);
    return(rows[run.currentDepth-1]??[]).map(node=>({node,encounterKind:Encounters.plan(this.floor,run.activeSpotId,node,this.save.profile.masterSeed,this.state.counters[`VISIT_${node.id}`]??0),revealed:run.reconSpotId===run.activeSpotId&&run.currentDepth<=(run.reconUntilDepth??0)||this.progression.scout(node,new SeededPRNG(SeededPRNG.computeDeterministicSeed(this.save.profile.masterSeed,this.floor,node.depth*100+node.lane)))}));
  }
  public startSpot(spot: SpotType, depth = 1) {
    if (this.combat || !this.atTown) throw new Error('Return to town before changing routes');
    this.progression.start(spot, depth);this.narrative.prepare(); this.save.run.safeLootCount = this.save.run.unappraisedLoot.length;
    this.message = `${this.ecosystem.context.spots[(['town', 'field', 'outpost', 'subDungeon', 'shrine', 'labyrinth'] as const)[SPOTS.indexOf(spot)]]}へ出発`;
    if(spot===SPOTS[2])this.narrative.observe(()=>{this.message=this.narrative.outpost();});
  }
  private encounter(definition: MonsterDef, rule?: CombatRule, milestoneFlags=this.state.milestoneFlags) {
    this.validateTrapQueue();
    for (const actor of this.party) { TrapConditionManager.clear(actor); actor.shieldHp=0;actor.shieldRemaining=0;actor.superArmorRemaining=0;actor.signatureCharge=false;delete actor.nextBaseDelayMultiplier;delete actor.nextPostDelayMultiplier;actor.environmentWard=!!this.save.run.environmentWard;actor.damageTaken = 0; actor.waitCount = 0; actor.activePostDelay = 0; actor.parryRemaining = 0; actor.provokeRemaining = 0; actor.guardRemaining = 0; actor.buffs = []; actor.resistance = {}; }
    this.refreshEquipment();
    this.save.run.combatSerial = Math.max(this.save.run.combatSerial ?? 0, this.save.run.lastSettledCombatSerial ?? 0) + 1;
    T1.freeze(this.save.inventory.player,this.save.profile.synthesizedTier1Skills);
    this.party.forEach(a=>SkillMasteryManager.initialize(a));
    this.combat = new CombatSession(this.party, definition, milestoneFlags, this.rng, this.events, rule, { campaign:!!this.save.profile.campaignRulesetVersion, rank5SoulCount: this.save.inventory.playerSoulInventory.filter(s=>s.rank===5).length });
    if(rule==='RULE_E_MIRROR_DUEL'){const red=this.save.run.pendingNode?.type==='NODE_07_RED_AMBUSH';const copy=structuredClone(this.save.inventory.player);copy.id=red?`RED_MIRROR_${this.save.run.combatSerial}`:definition.id;copy.name=SyllableNameGenerator.generateCharacterName(new SeededPRNG(SeededPRNG.computeDeterministicSeed(this.save.profile.masterSeed,this.floor,this.save.run.combatSerial!)),'DPS',this.party.map(a=>a.name));this.combat.enableMirror(copy);if(red)this.combat.enemy.definition.encounterKind='RED_MIRROR';else delete this.combat.enemy.definition.encounterKind;}
    this.combat.formation.stance=this.save.profile.currentTacticsStance;
    this.combat.formation.setCounterSupport(this.save.profile.counterSupport??false);
    const pending = this.save.run.pendingTrapEffects;
    if (pending) {
      if (pending.rulesetVersion !== Traps.version) throw new Error('Unsupported pending trap rules');
      TrapConditionManager.apply(this.party, pending.effects); delete this.save.run.pendingTrapEffects;
    }
  }
  public chooseNode(lane: number) {
    if (this.combat || this.save.run.pendingChest || this.save.run.pendingCamp) throw new Error('Resolve the current encounter first');
    const card = this.routeCards().find(c => c.node.lane === lane);
    if (!card) throw new Error('Route card unavailable');
    this.narrative.prepare();
    const node = card.node, run = this.save.run;
    const visits=this.state.counters[`VISIT_${node.id}`]??0;if(!Number.isSafeInteger(visits+1))throw new Error('Route visit counter overflow');this.state.counters[`VISIT_${node.id}`]=visits+1;
    run.pendingNode = node;
    if (node.terminal && run.activeSpotId === SPOTS[3]) { this.encounter(this.ecosystem.monsters[6], this.floorDefinition?.intent?.subDungeonCombatRule??'RULE_B_PART_BREAK'); return; }
    if (node.terminal && run.activeSpotId === SPOTS[2]) { this.encounter(this.ecosystem.monsters[4]); return; }
    if (node.type === 'NODE_05_SAFE_CAMP') {
      run.pendingCamp = { rulesetVersion: Economy.version, floor: this.floor, nodeId: node.id, spotId: run.activeSpotId, depth: run.currentDepth };
      this.message = '野営で料理を選ぼう。無料の食事も用意できる'; return;
    }
    if(card.encounterKind){this.encounter(Encounters.rareEnemy(this.floor,this.save.profile.masterSeed,card.encounterKind),'RULE_D_TREASURE_HUNT');return;}
    if (node.type === 'NODE_08_MONOLITH') { run.environmentWard=true;for(const actor of this.party)actor.environmentWard=true;this.resolvePending(); this.narrative.observe(()=>{this.message=this.narrative.monolith(node.id);}); return; }
    if (node.type === 'NODE_04_ANTI_CRYSTAL') { run.isAntiCrystalLocked = true; run.antiCrystalWaves = 3;this.encounter(this.ecosystem.monsters[4]);return; }
    if (node.type === 'NODE_03_TRAP_CHEST') {
      run.pendingChest = { rulesetVersion: Traps.version, floor: this.floor, nodeId: node.id, spotId: run.activeSpotId, depth: run.currentDepth };
      this.message = '封印された宝箱だ。解除するか、そのまま開けるかを選ぼう';
    } else this.encounter(this.ecosystem.monsters[node.type === 'NODE_02_ELITE' || node.type === 'NODE_07_RED_AMBUSH' ? run.activeSpotId===SPOTS[5]?5:4 : this.save.profile.campaignRulesetVersion ? Encounters.normalSpeciesSlot(this.floor,run.activeSpotId,node,this.save.profile.masterSeed,visits) : run.activeSpotId === SPOTS[5] ? 3 : run.activeSpotId === SPOTS[3] ? 2 : 0], node.type === 'NODE_06_VIP_RESCUE' ? 'RULE_C_VIP_RESCUE' : node.type === 'NODE_07_RED_AMBUSH' ? 'RULE_E_MIRROR_DUEL' : undefined);
  }
  private resolvePending() {
    const node = this.save.run.pendingNode;
    if (!node) return;
    this.progression.resolve(node);
    if (node.terminal) {
      this.message = '最奥へ到達した。街へ帰還して準備を整えよう';
    }
    delete this.save.run.pendingNode;
  }
  public startBoss() { if (this.combat)throw new Error('A battle is already active');if (this.save.run.pendingCamp) throw new Error('Choose a camp meal first'); if (this.save.run.pendingChest) throw new Error('Resolve the chest first'); if (!this.atTown && this.save.run.activeSpotId !== SPOTS[5]) throw new Error('Boss route unavailable'); this.progression.beginBoss();if(this.atTown)this.save.run.safeLootCount=this.save.run.unappraisedLoot.length;this.save.run.activeSpotId = SPOTS[5]; const flags=this.worldOptions?(this.state.milestoneFlags&~2)|(this.worldOptions.bossSealed(this.floor)?2:0):this.state.milestoneFlags;this.encounter(this.ecosystem.monsters[7],undefined,flags); }
  /** Competitive-world driver: exactly one CTB operation, with the ordinary settlement path. */
  public advanceOperation(action?:AllyAction,autonomous=false){
    const c=this.combat;if(!c||this.isAuthorityTrial)throw new Error('No world combat');
    if(action&&c.nextActor()?.role!=='PLAYER'&&!(action.kind==='PARRY'&&c.canPlayerParry))throw new Error('Player input is not available');
    if(action?.kind==='PARRY'&&!c.canPlayerParry)throw new Error('No legal counter window');
    this.narrative.prepare();
    if(autonomous&&c.pauseAtCounterWindow())c.execute(c.party.find(a=>a.role==='PLAYER')!,{kind:'PARRY'});
    else if(action?.kind==='PARRY')c.execute(c.party.find(a=>a.role==='PLAYER')!,action);
    else c.step(action);
    this.syncTelemetry();
    if(c.finished||this.save.inventory.player.hp<=0)this.finishCombat();
  }
  public retreatBoss(){
    const c=this.combat;
    if(!this.worldOptions||!c||c.finished||c.enemy.definition.rank!=='FLOOR_BOSS'||c.nextActor()?.role!=='PLAYER'||this.save.run.isAntiCrystalLocked)throw new Error('Boss retreat is not available');
    this.syncTelemetry();this.save.profile.proficiencyMap[this.save.inventory.player.weaponType]=this.save.inventory.player.proficiency;
    this.combat=undefined;delete this.save.run.combatSnapshot;this.save.run.lastSettledCombatSerial=this.save.run.combatSerial;
    this.returnToTown();
  }
  public setCounterSupport(enabled:boolean){if(typeof enabled!=='boolean'||this.isAuthorityTrial)throw new Error('Counter support is a party order');if(enabled)this.save.profile.counterSupport=true;else delete this.save.profile.counterSupport;this.combat?.formation.setCounterSupport(enabled);this.events.emit('ON_TACTICS_CHANGED',{stance:this.combat?.formation.stance??this.save.profile.currentTacticsStance,counterSupport:enabled});}
  public changeStance(stance: TacticsStance) { if(this.isAuthorityTrial){this.combat!.formation.setStance(stance);return;}this.save.profile.currentTacticsStance = stance; if(this.combat)this.combat.formation.setStance(stance);else this.events.emit('ON_TACTICS_CHANGED',{stance,counterSupport:this.save.profile.counterSupport??false}); }
  public advance(action?: AllyAction) {
    if (!this.combat) return;
    if(!this.isAuthorityTrial){this.narrative.prepare();this.narrative.lastText='';}
    const manualPlayerAction=!!action&&this.combat.nextActor()?.role==='PLAYER';
    if (action?.kind === 'PARRY' && this.combat.canPlayerParry) this.combat.execute(this.combat.party.find(p=>p.role==='PLAYER')!, action);
    else if (action && this.combat.nextActor()?.role === 'PLAYER') this.combat.step(action);
    else this.combat.step();
    let guard = 0;
    while (this.combat && !this.combat.finished && this.combat.party.some(p=>p.role==='PLAYER'&&p.hp>0) && this.combat.nextActor()?.role !== 'PLAYER') {
      if (++guard > 10000) throw new Error('No player turn reached');
      const player=this.combat.party.find(p=>p.role==='PLAYER');
      if(manualPlayerAction&&!this.isAuthorityTrial&&player&&player.activePostDelay>0&&this.combat.formation.isFront(player)&&this.combat.formation.switchCooldown===0&&this.combat.formation.responder(player,this.combat.enemy))break;
      if (this.combat.pauseAtCounterWindow()) break;
      this.combat.step();
    }
    if(this.isAuthorityTrial){this.checkpointTrial();if(this.combat.finished){const granted=Trial.settle(this.save);this.combat=undefined;this.message=granted?'影を越え、秘匿権能を獲得した':'試練に敗北。道標を使って再挑戦できる';this.refreshEquipment();}return;}
    this.syncTelemetry();
    if (this.combat?.finished || this.save.inventory.player.hp <= 0) this.finishCombat();
  }
  public switch() {
    if (!this.combat) return;
    if(!this.isAuthorityTrial)this.narrative.prepare();
    const outgoing = this.combat.party.find(a => this.combat!.formation.isFront(a) && a.activePostDelay > 0);
    if (outgoing) this.combat.switch(outgoing);
    this.syncTelemetry();
    if (this.combat.finished) this.finishCombat();
  }
  private finishCombat() {
    this.narrative.prepare();
    this.syncTelemetry();
    const combat = this.combat!;
    if ((this.save.run.combatSerial ?? 0) <= (this.save.run.lastSettledCombatSerial ?? 0)) { for (const actor of this.party) TrapConditionManager.clear(actor); this.save.run.formationSlots = [...combat.formation.slots]; this.combat = undefined; delete this.save.run.combatSnapshot; return; }
    const player = this.save.inventory.player;
    this.save.profile.proficiencyMap[player.weaponType] = player.proficiency;
    if (combat.rules?.state.escaped && player.hp > 0) {
      for (const actor of this.party) TrapConditionManager.clear(actor);
      this.combat = undefined; delete this.save.run.combatSnapshot; this.resolvePending(); this.message = `${combat.enemy.name}は逃走した。探索を続けられる`; return;
    }
    if (combat.won && player.hp > 0) {
      const enemy = combat.enemy.definition;
      this.progression.onCombatResolved(combat);
      const mimic = enemy.encounterKind === 'TRAP_MIMIC';
      if (mimic) this.awardChest(true); else { this.materials(enemy.rank); this.awardIngredients(enemy.encounterKind === 'RARE_RABBIT' ? 'RARE_RABBIT' : enemy.rank); }
      this.awardSpecialVictory(combat);
      const unique = mimic ? [false, false, false, false] : CardinalLootResolver.resolveEnemyDrop(this.state, enemy.rank, this.rng, this.save.run.activeCampMealBuff ? Economy.meal(this.save.run.activeCampMealBuff).lootMultiplier : 1);
      unique.forEach((won, i) => { if (!won) return; const w = uniqueWeaponItem(this.floor, `${this.rng.nextInt(0, 0xffffffff)}_${i}`); if (i === 0) this.save.run.unappraisedLoot.push(w); else this.save.inventory.allies[i - 1].pendingLoot.push(w);this.narrative.observe(()=>this.narrative.unique(w,i===0?'PLAYER':this.save.inventory.allies[i-1].actor.role as 'DPS'|'TANK'|'HEAL')); });
      for (let i = 0; i < 4; i++) if (this.rng.nextFloat() < enemy.soulDropRate) {
        const soul = { ...structuredClone(enemy.soul), id: `${enemy.soul.id}_${this.rng.nextInt(0, 0xffffffff)}_${i}` };
        if (!i) this.save.inventory.playerSoulInventory.push(soul); else this.save.inventory.allies[i - 1].souls.push(soul);
      }
      ExperienceProgressionManager.settleVictory(this.save, enemy);
      if (enemy.rank === 'FLOOR_BOSS') { delete this.save.run.activeCampMealBuff;delete this.save.run.environmentWard; for (const a of this.party){delete a.mealGrade;delete a.environmentWard;} this.refreshEquipment(); this.progression.bossVictory(); this.message = '階層主を討伐。次層への門が開いた'; }
      else {
        for (let i = 0; !mimic && i < 4; i++) if (this.rng.nextFloat() < 0.2) this.addRandomWeapon(false, i);
        const run = this.save.run;
        if (run.isAntiCrystalLocked && --run.antiCrystalWaves > 0) { this.encounter(this.ecosystem.monsters[run.antiCrystalWaves===1?4:5], run.antiCrystalWaves === 1 ? 'RULE_A_SEAL_CORE' : undefined); return; }
        if (run.isAntiCrystalLocked) { run.isAntiCrystalLocked = false; this.materials('ANTI_CRYSTAL'); for (let i = 0; i < 4; i++) this.addRandomWeapon(true, i, this.rng.nextFloat()<Encounters.rules.blackChestAffixChance?Encounters.rules.blackChestAffix:undefined); }
        this.resolvePending(); this.message = '戦闘に勝利。探索を続けられる';
      }
    } else {
      this.message = '緊急送還。鉱石とColを保持して街へ帰還した';
      const lost = this.save.run.unappraisedLoot.splice(this.save.run.safeLootCount);
      if (lost.length) (this.save.inventory.recoveryParcels ??= []).push({ id: `RECOVERY_F${this.floor}_B${this.save.run.combatSerial}`, floor: this.floor, items: lost });
      this.save.run.isAntiCrystalLocked = false;
      this.combat = undefined; this.returnToTown(); return;
    }
    for (const actor of this.party){TrapConditionManager.clear(actor);if(combat.mirrorMode)clearDuelState(actor);}
    this.save.run.formationSlots = [...combat.formation.slots];
    this.combat = undefined; delete this.save.run.combatSnapshot;
  }
  private awardSpecialVictory(combat:CombatSession){
    const rule=combat.rules?.state,run=this.save.run,kind=combat.enemy.definition.encounterKind??(rule?.rule==='RULE_E_MIRROR_DUEL'&&run.pendingNode?.type==='NODE_07_RED_AMBUSH'?'RED_MIRROR':undefined);
    if(rule?.rule==='RULE_C_VIP_RESCUE'&&(rule.vip?.hp??0)>0){run.reconSpotId=run.activeSpotId;run.reconUntilDepth=Math.max(run.reconUntilDepth??0,run.currentDepth+Encounters.rules.vipReconDepths);}
    const partOre=(rule?.destroyedParts.length??0)*Encounters.rules.partHighOreReward;
    for(let i=0;i<4;i++){
      if(partOre){if(i===0)run.collectedOres.highOre+=partOre;else this.save.inventory.allies[i-1].wallet.highOre+=partOre;}
      if(kind==='GOLDEN_BUG'||kind==='RED_MIRROR'){
        const bonus=Encounters.bonusReward(this.floor,kind,this.rng,run.activeCampMealBuff?Economy.meal(run.activeCampMealBuff).lootMultiplier:1),wallet=i===0?undefined:this.save.inventory.allies[i-1].wallet;
        if(wallet)for(const key of ['col','lowOre','midOre','highOre']as const)wallet[key]+=bonus[key];else{run.collectedCol+=bonus.col;for(const key of ['lowOre','midOre','highOre']as const)run.collectedOres[key]+=bonus[key];}
        if(kind==='RED_MIRROR')this.addRandomWeapon(true,i,Encounters.rules.redAffix);
      }
    }
  }
  private materials(source: DropSource, multiplier = 1) {
    for (let i = 0; i < 4; i++) {
      const drop = CardinalOreDropResolver.rollMaterialDrops(this.floor, source, this.rng, this.save.run.activeCampMealBuff ? Economy.meal(this.save.run.activeCampMealBuff).lootMultiplier : 1);
      for (const key of ['col', 'lowOre', 'midOre', 'highOre'] as const) drop[key] *= multiplier;
      if (i === 0) { this.save.run.collectedCol += drop.col; for (const k of ['lowOre', 'midOre', 'highOre'] as const) this.save.run.collectedOres[k] += drop[k]; }
      else {
        const ally = this.save.inventory.allies[i - 1];
        for (const k of ['col', 'lowOre', 'midOre', 'highOre'] as const) ally.wallet[k] += drop[k];
        if (ally.equippedWeapon.plusLevel >= 5 && ally.wallet.lowOre >= 15) Forge.refineUpperOre(ally.wallet, 'midOre', 1);
        if (ally.equippedWeapon.plusLevel >= 10 && ally.wallet.midOre >= 15) Forge.refineUpperOre(ally.wallet, 'highOre', 1);
      }
    }
  }
  private addRandomWeapon(rare = false, recipient = 0,affix?:string) {
    const stock = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(this.floor, rare ? 1 : this.state.milestoneFlags, this.rng.getState(),this.ecosystem).stock;
    const w = structuredClone(rare ? stock[stock.length - 1] : this.rng.pick(stock)); w.id += `_${this.rng.nextInt(0, 0xffffffff)}`;
    if(affix)w.affixes=[...new Set([...w.affixes,affix])];
    if (recipient === 0) this.save.run.unappraisedLoot.push(w);
    else this.save.inventory.allies[recipient - 1].pendingLoot.push(w);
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
    this.combat = undefined; delete this.save.run.combatSnapshot; delete this.save.run.pendingNode; delete this.save.run.pendingCamp; delete this.save.run.pendingChest; delete this.save.run.pendingTrapEffects;
    this.events.emit('ON_TOWN_ENTER', { floor: this.floor, returnReason: 'RETURN', digest: result.banner });
    return result;
  }
  public moveFloor(floor: number) {
    CardinalFloorScaler.assertFloor(floor);
    if (!this.atTown || this.combat || floor > this.save.profile.highestFloorReached) throw new Error('Floor unavailable');
    this.narrative.prepare();
    const fromTier = this.save.inventory.oreTier, toTier = CardinalFloorScaler.getTier(floor);
    if (toTier > fromTier) for (const wallet of [this.save.inventory.playerWallet, ...this.save.inventory.allies.map(a => a.wallet)]) Forge.convertTier(wallet, fromTier, toTier);
    this.save.inventory.oreTier = Math.max(fromTier, toTier);
    this.save.profile.currentActiveFloor = floor; this.ecosystem = savedFloorEcosystem(this.save,floor);
    this.events.emit('ON_FLOOR_UNLOCKED', { floor });
  }
  public sellWeapon(id:string){
    if(!this.atTown||this.combat)throw new Error('Sell weapons in town');const inv=this.save.inventory,index=inv.playerWeaponArsenal.findIndex(w=>w.id===id);
    if(index<0||inv.playerWeaponArsenal.filter(w=>w.id===id).length!==1||inv.playerEquippedWeapon.id===id||inv.playerOffHand?.id===id)throw new Error('Only spare owned weapons can be sold');
    const weapon=inv.playerWeaponArsenal[index];if(weapon.sockets.some(Boolean))throw new Error('Extract souls before selling a weapon');
    const col=Economy.sale(weapon),wallet={...inv.playerWallet,col:inv.playerWallet.col+col};Assets.assertWallet(wallet);inv.playerWeaponArsenal.splice(index,1);Object.assign(inv.playerWallet,wallet);return col;
  }
  public purchase(weapon: WeaponItem) {
    if (!this.atTown || this.combat) throw new Error('Shop unavailable');
    const quote = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(this.floor, this.state.milestoneFlags, this.save.profile.masterSeed,this.ecosystem).stock.find(w => w.id === weapon.id);
    if (!quote || JSON.stringify(quote) !== JSON.stringify(weapon)) throw new Error('Invalid shop quote');
    const item = structuredClone(quote);
    if (!Assets.afford(this.save.inventory.playerWallet, { col: quote.price })) throw new Error('Insufficient Col');
    item.id += `_${this.rng.nextInt(0, 0xffffffff)}`;
    Assets.spend(this.save.inventory.playerWallet, { col: quote.price }); this.save.inventory.playerWeaponArsenal.push(item);
  }
  public equip(id: string) {
    if (!this.atTown) throw new Error('Equip weapons in town');
    const index = this.save.inventory.playerWeaponArsenal.findIndex(w => w.id === id); if (index < 0) throw new Error('Weapon unavailable');
    if(this.combat)throw new Error('Cannot equip during combat');
    const inv=this.save.inventory,draft=structuredClone(inv.player),next=inv.playerWeaponArsenal[index];AuthorityEquipmentResolver.apply(draft,next,inv.playerSoulInventory,inv.playerOffHand,this.save.profile.authority,this.save.profile.combatTelemetry);
    const previous = inv.playerEquippedWeapon; inv.playerEquippedWeapon=next;inv.playerWeaponArsenal[index]=previous;this.refreshEquipment();
  }
  public ownedPlayerWeapons(){const inv=this.save.inventory;return[inv.playerEquippedWeapon,...inv.playerWeaponArsenal,...(inv.playerOffHand&&inv.playerOffHand.weaponType!=='SHIELD'?[inv.playerOffHand]:[])];}
  public socketSoul(weaponId:string,soulId:string){
    if(!this.atTown||this.combat)throw new Error('Socket souls in town');const inv=this.save.inventory,weapon=this.ownedPlayerWeapons().find(w=>w.id===weaponId),soul=inv.playerSoulInventory.find(s=>s.id===soulId);if(!weapon||!soul)throw new Error('Socket asset unavailable');
    const copy=structuredClone(weapon);Forge.socket(copy,soul,inv.playerSoulInventory,copy.sockets.indexOf(null),this.ownedPlayerWeapons().map(w=>w===weapon?copy:w));
    const draft=structuredClone(inv.player);AuthorityEquipmentResolver.apply(draft,weapon===inv.playerEquippedWeapon?copy:inv.playerEquippedWeapon,inv.playerSoulInventory,weapon===inv.playerOffHand?copy:inv.playerOffHand,this.save.profile.authority,this.save.profile.combatTelemetry);weapon.sockets=copy.sockets;this.refreshEquipment();
  }
  public prepareAuthorityTrial(subId='EMPTY'){
    if(!this.atTown||this.combat)throw new Error('Prepare trial in town');
    const inv=this.save.inventory,item=[...inv.playerWeaponArsenal,...(inv.playerShieldArsenal??[])].find(i=>i.id===subId);if(subId!=='EMPTY'&&!item)throw new Error('Trial off-hand item unavailable');
    return Trial.prepare(this.save,item?.weaponType??'EMPTY',item?.id);
  }
  public purchaseAuthorityMap(){Trial.purchaseMap(this.save);}
  public startAuthorityTrial(){if(this.combat||!this.atTown)throw new Error('Enter the hidden shrine from town');const b=Trial.begin(this.save);this.combat=AuthorityTrialBattle.create(b,this.floor,this.events);this.checkpointTrial();this.message='古祠の鏡像との単独試練';}
  public abandonAuthorityTrial(){if(!this.isAuthorityTrial)throw new Error('No active trial');Trial.cancel(this.save);this.combat=undefined;this.message='試練から帰還した';}
  public purchaseShield(id:string){
    if(!this.atTown||this.combat)throw new Error('Shield shop unavailable');const quote=CardinalShieldGenerator.market(this.floor).find(w=>w.id===id);if(!quote)throw new Error('Invalid shield quote');if(!Assets.afford(this.save.inventory.playerWallet,{col:quote.price}))throw new Error('Insufficient Col');const item=structuredClone(quote);item.id+=`_${this.rng.nextInt(0,0xffffffff)}`;Assets.spend(this.save.inventory.playerWallet,{col:quote.price});(this.save.inventory.playerShieldArsenal??=[]).push(item);
  }
  public equipOffHand(id:string){
    if(!this.atTown||this.combat)throw new Error('Equip off-hand in town');const inv=this.save.inventory;
    const item=id==='EMPTY'?undefined:[...inv.playerWeaponArsenal,...(inv.playerShieldArsenal??[])].find(w=>w.id===id);if(id!=='EMPTY'&&!item)throw new Error('Off-hand item unavailable');
    const draft=structuredClone(inv.player);AuthorityEquipmentResolver.apply(draft,inv.playerEquippedWeapon,inv.playerSoulInventory,item,this.save.profile.authority,this.save.profile.combatTelemetry);
    if(item?.weaponType==='SHIELD')inv.playerShieldArsenal=inv.playerShieldArsenal?.filter(w=>w.id!==id);else if(item)inv.playerWeaponArsenal=inv.playerWeaponArsenal.filter(w=>w.id!==id);
    const previous=inv.playerOffHand;if(previous?.weaponType==='SHIELD')(inv.playerShieldArsenal??=[]).push(previous);else if(previous)inv.playerWeaponArsenal.push(previous);inv.playerOffHand=item;this.refreshEquipment();
  }
  public claimMilestoneSupplies(){if(this.combat||!this.atTown)throw new Error('Claim quest supplies in town');return this.progression.claimMilestoneSupplies();}
  public textContext(): TextContextVariables { return CardinalTextContextBuilder.buildSnapshot(this.save); }
}
