import type {NarrativeState} from '../narrative/NarrativeRuntime.js';
import {PartyQuestManager, type PartyQuestSaveState} from '../dungeon/PartyQuestManager.js';
import {AuthoredFloorResolver,type AuthoredFloorDefinition} from '@necromance/cardinal-engine';
import{decodeLocalSave}from './LocalSaveCodec.js';
import{LocalSaveError,type SaveAdapter,type LocalSaveInspection,type LocalSaveBackup}from './LocalSaveStorage.js';
import { SkillMasteryManager } from '../combat/SkillMasteryManager.js';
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
  profile: { partyQuests?:PartyQuestSaveState; narrative?:NarrativeState; floorDefinitions?:AuthoredFloorDefinition[]; counterSupport?:boolean; campaignRulesetVersion?:string; accountId: number; masterSeed: number; playerName: string; playerLevel: number; playerBaseStats: Stats; unallocatedStatPoints: number; highestFloorReached: number; currentActiveFloor: number; currentTacticsStance: TacticsStance; proficiencyMap: Record<string, number>; unlockedSkillIds: string[]; authority?: SynthesizedTier2Authority; authorityTrial?: AuthorityTrialState; authorityTrialAttemptSerial?: number; hiddenTrialMapPurchased?: boolean; telemetryRulesetVersion?: string; flawlessLateWins?: number; combatTelemetry: Record<string, number>; synthesizedTier1Skills: TelemetryUnique[]; recentTextRingBuffer: string[] };
  inventory: { milestonePotionReserve?:number; playerOffHand?:OffHandItem; playerShieldArsenal?:ShieldItem[]; playerIngredients?: Ingredients; recoveryParcels?: { id: string; floor: number; items: WeaponItem[] }[]; oreTier: number; playerWallet: Wallet; player: CombatActor; playerEquippedWeapon: WeaponItem; playerWeaponArsenal: WeaponItem[]; playerSoulInventory: SoulItem[]; allies: AllyState[] };
  floors: FloorProgress[];
  run: { environmentWard?:boolean; reconUntilDepth?:number; reconSpotId?:SpotType; telemetryCursor?: { rulesetVersion: string; combatSerial: number; counts: Record<string,number>; completionSettled: boolean }; pendingCamp?: { rulesetVersion: string; nodeId: string; floor: number; depth: number; spotId: SpotType }; pendingChest?: { rulesetVersion: string; floor: number; nodeId: string; spotId: SpotType; depth: number }; pendingTrapEffects?: { rulesetVersion: string; effects: TrapEffect[] }; combatSerial?: number; lastSettledCombatSerial?: number; activeSpotId: SpotType; currentDepth: number; randomState?: number; formationSlots: string[]; isAntiCrystalLocked: boolean; antiCrystalWaves: number; activeCampMealBuff?: MealGrade; unappraisedLoot: WeaponItem[]; collectedOres: { lowOre: number; midOre: number; highOre: number }; collectedCol: number; safeLootCount: number; pendingNode?: DungeonNode; combatSnapshot?: ReturnType<CombatSession['snapshot']> };
  journal: string[];
}
export function emptyWallet(): Wallet { return { col: 0, lowOre: 0, midOre: 0, highOre: 0, soulDust: 0 }; }
export function emptyFloorProgress(floor: number): FloorProgress {
  CardinalFloorScaler.assertFloor(floor);
  return { floorNumber: floor, spotExplorePct: [100, 0, 0, 0, 0, 0], exploreProgressPct: 0, soldMapMilestonePct: 0, milestoneFlags: 0, cachedBaseUniqueRate: 0, isPityActive: false, uniquePityPoints: 0, bossRoomState: 0, purchasedIntelFlags: 0, counters: {}, resolvedNodes: [] };
}
export function createGameSave(accountId: number, inputName?: string, options:{campaign?:boolean;floorDefinitions?:AuthoredFloorDefinition[];partyQuests?:'STANDARD'|'STORY';initialFloors?:readonly number[]}={}): GameSave {
  AuthoredFloorResolver.validate(options.floorDefinitions);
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
  return { version: 2, profile: { narrative:{schemaVersion:'1.0.0',receipts:[],entries:[],weaponLore:{}}, ...(options.floorDefinitions?{floorDefinitions:structuredClone(options.floorDefinitions)}:{}), ...(options.campaign||options.partyQuests?{campaignRulesetVersion:'1.0.0'}:{}), ...(options.partyQuests?{partyQuests:PartyQuestManager.initialize('P0000',options.partyQuests)}:{}), accountId, masterSeed, playerName: name, playerLevel: 1, playerBaseStats: stats, unallocatedStatPoints: 0, highestFloorReached: 1, currentActiveFloor: 1, currentTacticsStance: 'HATE_DIVERT', proficiencyMap: Object.fromEntries(WEAPON_ROTATION_TABLE.map(w => [w.code, 0])), unlockedSkillIds: [], combatTelemetry: {}, synthesizedTier1Skills: [], recentTextRingBuffer: [] },
    inventory: { playerShieldArsenal:[], playerIngredients: { meat: 0, herb: 0, rabbit: 0 }, recoveryParcels: [], oreTier: 1, playerWallet: emptyWallet(), player, playerEquippedWeapon: weapon, playerWeaponArsenal: [], playerSoulInventory: [], allies },
    floors: Object.assign(new Array<FloorProgress>(100),Object.fromEntries((options.initialFloors??Array.from({length:100},(_,i)=>i+1)).map(f=>[f-1,emptyFloorProgress(f)]))),
    run: { activeSpotId: SPOTS[0], currentDepth: 1, formationSlots: ['PLAYER', 'TANK', 'DPS', 'HEAL'], isAntiCrystalLocked: false, antiCrystalWaves: 0, unappraisedLoot: [], collectedOres: { lowOre: 0, midOre: 0, highOre: 0 }, collectedCol: 0, safeLootCount: 0 }, journal: [] };
}
export {MemorySaveAdapter,IndexedDbSaveAdapter,LocalSaveError}from './LocalSaveStorage.js';
export type{SaveAdapter,LocalSaveInspection,LocalSaveBackup,MemorySaveBackend}from './LocalSaveStorage.js';
export class GameSaveStore {
  private lastSynced?: string;
  public lastSyncError?:string;
  public cloud?:CloudSyncController;
  constructor(private readonly adapter: SaveAdapter, private readonly syncDelta?: (delta: Partial<GameSave>) => Promise<void>) {}
  attachCloud(cloud:CloudSyncController){this.cloud=cloud;}
  public recovery?:{reason:string;code:string;backups:LocalSaveBackup[];canReplace:boolean;canAdopt:boolean};
  public loadNotes:string[]=[];
  public localBackups:LocalSaveBackup[]=[];
  private original?:unknown;
  private inspected?:LocalSaveInspection;
  private persistIssue?:LocalSaveError;
  public get storageIssue(){return this.adapter.issue??this.persistIssue;}
  public get hasOriginal(){return this.original!==undefined;}
  public exportCurrent(save?:GameSave){const value=save??this.original;try{const text=JSON.stringify(value,null,2);if(text===undefined)throw new Error('Missing original');return text;}catch{throw new LocalSaveError('CORRUPT','原本は端末内に保持されていますがJSONへ変換できません');}}
  private async inspection():Promise<LocalSaveInspection>{return this.adapter.inspect?this.adapter.inspect():{data:await this.adapter.read(),backups:[],inconsistent:false};}
  async load() {
    this.recovery=undefined;this.loadNotes=[];this.localBackups=[];
    let seen:LocalSaveInspection;
    try{seen=await this.inspection();}catch(error){this.recovery={reason:error instanceof Error?error.message:'保存先を読み込めません',code:'STORAGE_FAILED',backups:[],canReplace:false,canAdopt:false};throw error;}
    this.inspected=seen;this.original=structuredClone(seen.data);this.persistIssue=undefined;
    try{
      if(seen.issue)throw seen.issue;if(seen.inconsistent)throw new LocalSaveError('CORRUPT','端末保存が管理情報と一致しません');
      if(seen.data===undefined)return undefined;
      const decoded=decodeLocalSave(seen.data);this.loadNotes=decoded.notes;
      if(decoded.migrated){if(!this.adapter.replaceWithArchive)throw new LocalSaveError('UNSUPPORTED','この保存先では原本を保持して移行できません');decoded.save.journal.push(...decoded.notes.map(n=>'保存移行: '+n));await this.adapter.replaceWithArchive(decoded.save,'MIGRATION');}
      return decoded.save;
    }catch(error){const backups:LocalSaveBackup[]=[];for(const backup of Array.isArray(seen.backups)?seen.backups:[])try{if(!Number.isSafeInteger(backup.id)||backup.id<0||typeof backup.json!=='string')continue;decodeLocalSave(JSON.parse(backup.json));backups.push(backup);}catch{}
      let canAdopt=false;try{decodeLocalSave(seen.data);canAdopt=true;}catch{}
      this.recovery={reason:error instanceof Error?error.message:'保存を読み込めません',code:error instanceof LocalSaveError?error.code:'CORRUPT',backups,canReplace:!seen.meta||seen.meta.schemaVersion===1,canAdopt};throw error;
    }
  }
  async restoreLocalBackup(id:number){if(!this.adapter.replaceWithArchive)throw new LocalSaveError('UNSUPPORTED','この保存先は復旧に対応していません');const backup=this.inspected?.backups.find(b=>b.id===id);if(!backup)throw new Error('端末バックアップがありません');const decoded=decodeLocalSave(JSON.parse(backup.json));await this.adapter.replaceWithArchive(decoded.save,'RECOVER_BACKUP');return this.load();}
  async archiveAndStartNew(){if(!this.adapter.replaceWithArchive)throw new LocalSaveError('UNSUPPORTED','原本を保持して新規開始できません');await this.adapter.replaceWithArchive(undefined,'EXPLICIT_NEW_GAME');this.recovery=undefined;this.original=undefined;this.persistIssue=undefined;this.inspected=undefined;this.localBackups=[];}
  async adoptOriginal(){if(!this.adapter.replaceWithArchive||!this.inspected)throw new LocalSaveError('UNSUPPORTED','原本を保持して復旧できません');const decoded=decodeLocalSave(this.inspected.data);await this.adapter.replaceWithArchive(decoded.save,'EXPLICIT_ADOPT_ORIGINAL');return this.load();}
  async listLocalBackups(){const seen=this.adapter.inspect?await this.adapter.inspect(true):await this.inspection();this.inspected=seen;this.localBackups=[];for(const backup of Array.isArray(seen.backups)?seen.backups:[])try{if(!Number.isSafeInteger(backup.id)||backup.id<0||typeof backup.json!=='string')continue;decodeLocalSave(JSON.parse(backup.json));this.localBackups.push(backup);}catch{}return this.localBackups;}
  async importLocalSave(text:string){if(text.length>32*1024*1024)throw new Error('保存ファイルが大きすぎます');if(!this.adapter.replaceWithArchive)throw new LocalSaveError('UNSUPPORTED','原本を保持して読み込めません');const decoded=decodeLocalSave(JSON.parse(text));await this.adapter.replaceWithArchive(decoded.save,'EXPLICIT_IMPORT');return this.load();}

  async persist(save: GameSave, checkpoint?: 'ON_TOWN_ENTER' | 'ON_FLOOR_BOSS_VICTORY') {
    if(this.recovery)throw new LocalSaveError('CORRUPT','保存の復旧方法を選んでから進めてください');
    CardinalFloorScaler.assertFloor(save.profile.currentActiveFloor);
    try{if(!(this.cloud?.validatesLocalWrites??this.adapter.validatesLocalWrites))decodeLocalSave(save);if(this.cloud)await this.cloud.persistLocal(save,checkpoint);else await this.adapter.write(structuredClone(save));this.persistIssue=undefined;}
    catch(error){this.persistIssue=error instanceof LocalSaveError?error:new LocalSaveError('STORAGE_FAILED','端末保存に失敗しました。未保存の進行を退避してください');throw this.persistIssue;}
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
