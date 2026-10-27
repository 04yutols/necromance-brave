import { SkillMasteryManager } from '../combat/SkillMasteryManager.js';
import type { CloudState, CloudTransaction } from '../cloud/CloudSyncController.js';
import type { CloudSyncController } from '../cloud/CloudSyncController.js';
import type { OffHandItem, ShieldItem } from '@necromance/cardinal-engine';
import type { AuthorityTrialState } from '../combat/AuthorityTrialManager.js';
import type { SynthesizedTier2Authority } from '@necromance/cardinal-engine';
import { CardinalFloorScaler, CardinalTownEconomyGenerator, SeededPRNG, SyllableNameGenerator, WeaponItem, SoulItem, SPOTS, SpotType, WEAPON_ROTATION_TABLE, TelemetryUnique, CardinalProgressionRules, TrapEffect, Ingredients, MealGrade } from '@necromance/cardinal-engine';
import type { CombatSession } from '../combat/CombatSession.js';
import type { DungeonNode } from '@necromance/cardinal-engine';
import { CombatActor, createActor, Stats, TacticsStance } from '../combat/types.js';
export interface Wallet { col: number; lowOre: number; midOre: number; highOre: number; soulDust: number }
export interface AllyState { actor: CombatActor; ingredients?: Ingredients; equippedWeapon: WeaponItem; wallet: Wallet; pendingLoot: WeaponItem[]; souls: SoulItem[]; actionDigestLog: string[] }
export interface FloorProgress {
  questClaims?:string[]; floorNumber: number; decodedMonolithIds?:string[]; spotExplorePct: number[]; exploreProgressPct: number; soldMapMilestonePct: number;
  milestoneFlags: number; cachedBaseUniqueRate: number; isPityActive: boolean; uniquePityPoints: number;
  bossRoomState: 0 | 1 | 2; purchasedIntelFlags: number; counters: Record<string, number>; resolvedNodes: string[];
}
export interface GameSave {
  version: 2;
  profile: { counterSupport?:boolean; campaignRulesetVersion?:string; accountId: number; masterSeed: number; playerName: string; playerLevel: number; playerBaseStats: Stats; unallocatedStatPoints: number; highestFloorReached: number; currentActiveFloor: number; currentTacticsStance: TacticsStance; proficiencyMap: Record<string, number>; unlockedSkillIds: string[]; authority?: SynthesizedTier2Authority; authorityTrial?: AuthorityTrialState; authorityTrialAttemptSerial?: number; hiddenTrialMapPurchased?: boolean; telemetryRulesetVersion?: string; flawlessLateWins?: number; combatTelemetry: Record<string, number>; synthesizedTier1Skills: TelemetryUnique[]; recentTextRingBuffer: string[] };
  inventory: { milestonePotionReserve?:number; playerOffHand?:OffHandItem; playerShieldArsenal?:ShieldItem[]; playerIngredients?: Ingredients; recoveryParcels?: { id: string; floor: number; items: WeaponItem[] }[]; oreTier: number; playerWallet: Wallet; player: CombatActor; playerEquippedWeapon: WeaponItem; playerWeaponArsenal: WeaponItem[]; playerSoulInventory: SoulItem[]; allies: AllyState[] };
  floors: FloorProgress[];
  run: { environmentWard?:boolean; reconUntilDepth?:number; reconSpotId?:SpotType; telemetryCursor?: { rulesetVersion: string; combatSerial: number; counts: Record<string,number>; completionSettled: boolean }; pendingCamp?: { rulesetVersion: string; nodeId: string; floor: number; depth: number; spotId: SpotType }; pendingChest?: { rulesetVersion: string; floor: number; nodeId: string; spotId: SpotType; depth: number }; pendingTrapEffects?: { rulesetVersion: string; effects: TrapEffect[] }; combatSerial?: number; lastSettledCombatSerial?: number; activeSpotId: SpotType; currentDepth: number; randomState?: number; formationSlots: string[]; isAntiCrystalLocked: boolean; antiCrystalWaves: number; activeCampMealBuff?: MealGrade; unappraisedLoot: WeaponItem[]; collectedOres: { lowOre: number; midOre: number; highOre: number }; collectedCol: number; safeLootCount: number; pendingNode?: DungeonNode; combatSnapshot?: ReturnType<CombatSession['snapshot']> };
  journal: string[];
}
export function emptyWallet(): Wallet { return { col: 0, lowOre: 0, midOre: 0, highOre: 0, soulDust: 0 }; }
export function createGameSave(accountId: number, inputName?: string, options:{campaign?:boolean}={}): GameSave {
  if (!Number.isSafeInteger(accountId) || accountId < 0) throw new RangeError('Account id must be a nonnegative safe integer');
  const masterSeed = SeededPRNG.computeDeterministicSeed(accountId, 1, 0), rng = new SeededPRNG(masterSeed), names: string[] = [];
  if (inputName && !SyllableNameGenerator.isNameAllowed(inputName)) throw new Error('Invalid player name');
  const name = inputName?.trim() || SyllableNameGenerator.generateCharacterName(rng); names.push(name);
  const stock = CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1, 0, masterSeed).stock;
  const weapon = structuredClone(stock[0]);
  const stats = { ...CardinalProgressionRules.rules.initialStats };
  const player = createActor('PLAYER', 'PLAYER', 1, stats, weapon.atk, name);
  player.experience = 0; player.progressionRulesetVersion = CardinalProgressionRules.version;
  const allies = (['DPS', 'TANK', 'HEAL'] as const).map(role => {
    const allyName = SyllableNameGenerator.generateCharacterName(rng, role, names); names.push(allyName);
    const w = structuredClone(stock.find(w => w.weaponType === (role === 'DPS' ? 'RAPIER' : role === 'TANK' ? 'KATANA' : 'DAGGER') && w.rarity === 'COMMON')!);
    const actor = createActor(role, role, 1, stats, w.atk, allyName); actor.weaponType = w.weaponType; actor.totalWT = w.weightWT + (role === 'TANK' ? 8 : 2); actor.physicalAttr = WEAPON_ROTATION_TABLE.find(meta => meta.code === w.weaponType)!.physicalAttr;
    actor.experience = 0; actor.progressionRulesetVersion = CardinalProgressionRules.version;
    return { actor, equippedWeapon: w, wallet: emptyWallet(), pendingLoot: [], souls: [], actionDigestLog: [] };
  });
  [player,...allies.map(a=>a.actor)].forEach(a=>SkillMasteryManager.initialize(a));
  return { version: 2, profile: { ...(options.campaign?{campaignRulesetVersion:'1.0.0'}:{}), accountId, masterSeed, playerName: name, playerLevel: 1, playerBaseStats: stats, unallocatedStatPoints: 0, highestFloorReached: 1, currentActiveFloor: 1, currentTacticsStance: 'HATE_DIVERT', proficiencyMap: Object.fromEntries(WEAPON_ROTATION_TABLE.map(w => [w.code, 0])), unlockedSkillIds: [], combatTelemetry: {}, synthesizedTier1Skills: [], recentTextRingBuffer: [] },
    inventory: { playerShieldArsenal:[], playerIngredients: { meat: 0, herb: 0, rabbit: 0 }, recoveryParcels: [], oreTier: 1, playerWallet: emptyWallet(), player, playerEquippedWeapon: weapon, playerWeaponArsenal: [], playerSoulInventory: [], allies },
    floors: Array.from({ length: 100 }, (_, i) => ({ floorNumber: i + 1, spotExplorePct: [100, 0, 0, 0, 0, 0], exploreProgressPct: 0, soldMapMilestonePct: 0, milestoneFlags: 0, cachedBaseUniqueRate: 0, isPityActive: false, uniquePityPoints: 0, bossRoomState: 0, purchasedIntelFlags: 0, counters: {}, resolvedNodes: [] })),
    run: { activeSpotId: SPOTS[0], currentDepth: 1, formationSlots: ['PLAYER', 'TANK', 'DPS', 'HEAL'], isAntiCrystalLocked: false, antiCrystalWaves: 0, unappraisedLoot: [], collectedOres: { lowOre: 0, midOre: 0, highOre: 0 }, collectedCol: 0, safeLootCount: 0 }, journal: [] };
}
export interface SaveAdapter { read(): Promise<GameSave | undefined>; write(save: GameSave): Promise<void>; cloudTransaction?:CloudTransaction }
export class MemorySaveAdapter implements SaveAdapter {
  private data?: GameSave;
  private cloudState:CloudState={};
  public cloudTransaction:CloudTransaction=async update=>{
    const result=update(structuredClone(this.cloudState),this.data?structuredClone(this.data):undefined);
    this.cloudState=structuredClone(result.state);if(result.save)this.data=structuredClone(result.save);return structuredClone(result.value);
  };
  async read() { return this.data ? structuredClone(this.data) : undefined; }
  async write(save: GameSave) { this.data = structuredClone(save); }
}
// Injected browser IDB factory keeps this package DOM-independent and Node-compatible.
export class IndexedDbSaveAdapter implements SaveAdapter {
  constructor(private readonly factory: any, private readonly name = 'necromance-brave') {}
  private async database(): Promise<any> {
    return new Promise((resolve, reject) => { const request = this.factory.open(this.name, 1); request.onupgradeneeded = () => request.result.createObjectStore('save'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  }
  public cloudTransaction:CloudTransaction=async update=>{
    const db=await this.database();
    try{return await new Promise((resolve,reject)=>{
      const transaction=db.transaction('save','readwrite'),store=transaction.objectStore('save'),stateRequest=store.get('cloud'),saveRequest=store.get('current');
      let value:unknown,failure:unknown;
      saveRequest.onsuccess=()=>{
        try{const result=update(stateRequest.result??{},saveRequest.result);store.put(result.state,'cloud');if(result.save)store.put(result.save,'current');value=result.value;}
        catch(error){failure=error;transaction.abort();}
      };
      transaction.oncomplete=()=>resolve(value as never);transaction.onerror=()=>reject(failure??transaction.error);transaction.onabort=()=>reject(failure??transaction.error);
    });}finally{db.close();}
  };

  async read(): Promise<GameSave | undefined> {
    const db = await this.database();
    try { return await new Promise((resolve, reject) => { const transaction = db.transaction('save', 'readonly'); const request = transaction.objectStore('save').get('current'); transaction.oncomplete = () => resolve(request.result); transaction.onerror = () => reject(transaction.error); }); } finally { db.close(); }
  }
  async write(save: GameSave): Promise<void> {
    const db = await this.database();
    try { await new Promise<void>((resolve, reject) => { const transaction = db.transaction('save', 'readwrite'); transaction.objectStore('save').put(save, 'current'); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error); }); } finally { db.close(); }
  }
}
export class GameSaveStore {
  private lastSynced?: string;
  public lastSyncError?:string;
  public cloud?:CloudSyncController;
  constructor(private readonly adapter: SaveAdapter, private readonly syncDelta?: (delta: Partial<GameSave>) => Promise<void>) {}
  attachCloud(cloud:CloudSyncController){this.cloud=cloud;}
  async load() { return this.adapter.read(); }
  async persist(save: GameSave, checkpoint?: 'ON_TOWN_ENTER' | 'ON_FLOOR_BOSS_VICTORY') {
    CardinalFloorScaler.assertFloor(save.profile.currentActiveFloor);
    if(this.cloud)await this.cloud.persistLocal(save,checkpoint);else await this.adapter.write(structuredClone(save));
    if (checkpoint && this.syncDelta) {
      const previous = this.lastSynced ? JSON.parse(this.lastSynced) as GameSave : undefined;
      const delta: Partial<GameSave> = {};
      for (const key of Object.keys(save) as (keyof GameSave)[]) if (key !== 'run' && JSON.stringify(save[key]) !== JSON.stringify(previous?.[key])) Object.assign(delta, { [key]: save[key] });
      if (Object.keys(delta).length) {
        try{await this.syncDelta(structuredClone(delta));this.lastSynced=JSON.stringify(save);this.lastSyncError=undefined;}
        catch{this.lastSyncError='SYNC_FAILED';}
      }
    }
  }
}
