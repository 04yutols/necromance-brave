import { CardinalPartyQuestGenerator as Generator, CardinalWorldRules as Rules, canonicalJson, sha256, bindText, type PartyQuestDefinition, type WorldMode, type FloorQuestDef } from '@necromance/cardinal-engine';
import type { GameSave } from '../store/GameSaveStore.js';
import { CampaignQuestManager } from './CampaignQuestManager.js';
import { savedFloorDefinition, savedFloorEcosystem } from '../store/ResolvedFloor.js';
import { CardinalTextContextBuilder } from '../store/CardinalTextContextBuilder.js';
import { AssetTransaction } from '../town/AssetTransaction.js';

export interface AcceptedPartyQuest {
  id: string; definition: PartyQuestDefinition; acceptedAtMs: number;
  baselines: Record<string, number>; status: 'ACCEPTED' | 'CLAIMED';
}
export interface PartyQuestSaveState {
  version: '1.0.0'; partyId: string; mode: WorldMode;
  worldId?: string;
  instances: Record<string, AcceptedPartyQuest>;
}

/** Party-local contracts. The optional world fact callback never grants personal credit. */
export class PartyQuestManager {
  constructor(private readonly save: GameSave, private readonly worldBossCleared: (floor: number) => boolean = floor => save.floors[floor - 1].bossRoomState === 2) {}
  public static initialize(partyId: string, mode: WorldMode = 'STANDARD',worldId?:string): PartyQuestSaveState {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(partyId)) throw new Error('Invalid party identity');
    Rules.assertMode(mode);
    if(worldId!==undefined&&!/^[A-Za-z0-9_-]{1,64}$/.test(worldId))throw new Error('Invalid quest world identity');
    return { version: '1.0.0', partyId, mode, ...(worldId?{worldId}:{}),instances: {} };
  }
  private get contract() { const value = this.save.profile.partyQuests; if (!value) throw new Error('Party quests are not enabled'); return value; }
  private get state() { return this.save.floors[this.save.profile.currentActiveFloor - 1]; }
  public get enabled() { return this.save.profile.partyQuests?.version === '1.0.0'; }
  private generated(floor = this.save.profile.currentActiveFloor) {
    return Generator.generate(floor, this.save.profile.masterSeed, this.contract.mode, savedFloorDefinition(this.save, floor) ? savedFloorEcosystem(this.save, floor) : undefined);
  }
  private instanceId(q: PartyQuestDefinition) { return sha256(canonicalJson(this.contract.worldId?[this.contract.worldId,this.contract.partyId,q.id,q.version]:[this.save.profile.accountId, this.save.profile.masterSeed, this.contract.partyId, q.id, q.version])); }
  public static validate(save: Pick<GameSave, 'profile' | 'floors'>): void {
    const state = save.profile.partyQuests;
    if (state === undefined) return;
    if (!state || state.version !== '1.0.0' || !/^[A-Za-z0-9_-]{1,64}$/.test(state.partyId) || state.worldId!==undefined&&!/^[A-Za-z0-9_-]{1,64}$/.test(state.worldId)||!state.instances || Array.isArray(state.instances) || Object.keys(state).some(k => !['version', 'partyId', 'mode', 'instances','worldId'].includes(k))) throw new Error('Invalid party quest state');
    Rules.assertMode(state.mode);
    if (Object.keys(state.instances).length > 1296) throw new Error('Party quest collection exceeds bounds');
    const definitions = new Map<number, PartyQuestDefinition[]>(); let active = 0;
    for (const [key, item] of Object.entries(state.instances)) {
      if (!item || !item.definition || !['ACCEPTED', 'CLAIMED'].includes(item.status) || !Number.isSafeInteger(item.acceptedAtMs) || item.acceptedAtMs < 0 || !item.baselines || Array.isArray(item.baselines)) throw new Error('Invalid accepted quest');
      const q = item.definition;
      Generator.assertDefinition(q);
      if (!definitions.has(q.floor)) definitions.set(q.floor, Generator.generate(q.floor, save.profile.masterSeed, state.mode, savedFloorDefinition(save, q.floor) ? savedFloorEcosystem(save, q.floor) : undefined));
      if (key !== q.id || canonicalJson(definitions.get(q.floor)!.find(d => d.id === key)) !== canonicalJson(q)) throw new Error('Accepted quest differs from its canonical definition');
      const id = sha256(canonicalJson(state.worldId?[state.worldId,state.partyId,q.id,q.version]:[save.profile.accountId, save.profile.masterSeed, state.partyId, q.id, q.version]));
      if (item.id !== id || Object.keys(item).some(k => !['id', 'definition', 'acceptedAtMs', 'baselines', 'status'].includes(k))) throw new Error('Invalid accepted quest identity');
      for (const [objectiveId, value] of Object.entries(item.baselines)) if (!q.objectives.some(o => o.id === objectiveId && o.basis === 'SINCE_ACCEPTANCE') || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid quest baseline');
      if (q.objectives.some(o => o.basis === 'SINCE_ACCEPTANCE' && !Object.hasOwn(item.baselines, o.id))) throw new Error('Missing quest baseline');
      const claimed = save.floors[q.floor - 1].questClaims?.includes(q.id) ?? false;
      if ((item.status === 'CLAIMED') !== claimed) throw new Error('Party quest receipt disagrees with floor progress');
      if (q.prerequisiteId && state.instances[q.prerequisiteId]?.status !== 'CLAIMED') throw new Error('Invalid party quest prerequisite');
      if (item.status === 'ACCEPTED') active++;
    }
    if (active > Rules.rules.world.maxActiveQuests) throw new Error('Party quest limit exceeded');
    for (const floor of save.floors) if(floor) for (const id of floor.questClaims ?? []) if (state.instances[id]?.status !== 'CLAIMED') throw new Error('Unowned party quest claim');
  }
  public definitions(): FloorQuestDef[] {
    return this.generated().map(q => ({ id: q.id, floor: q.floor, chain: q.id.split('_').slice(-2, -1)[0], step: Number(q.id.split('_').at(-1)), title: q.title, briefing: q.briefing, completion: q.completion, prerequisite: q.prerequisiteId, requiredForBoss: q.requiredForDeparture, objectives: q.objectives.map(o => o.condition), reward: q.reward }));
  }
  public progress(objective: Parameters<CampaignQuestManager['progress']>[0]) { return new CampaignQuestManager(this.save).progress(objective); }
  public views() {
    const definitions = this.definitions(), generated = this.generated();
    return definitions.map((q, index) => {
      const def = generated[index], instance = this.contract.instances[q.id], claimed = instance?.status === 'CLAIMED';
      const unlocked = (!q.prerequisite || this.contract.instances[q.prerequisite]?.status === 'CLAIMED') && (!def.offerAfterWorldClear || this.worldBossCleared(q.floor));
      const progress = q.objectives.map((o, i) => { const p = this.progress(o); return def.objectives[i].basis === 'SINCE_ACCEPTANCE' ? { ...p, value: Math.max(0, p.value - (instance?.baselines[def.objectives[i].id] ?? 0)) } : p; });
      return { ...q, accepted: !!instance, claimed, unlocked, progress, ready: !!instance && !claimed && unlocked && progress.every(p => p.value >= p.required) };
    });
  }
  public missingForBoss() {
    if (this.state.bossRoomState === 2) return [];
    return this.definitions().filter(q => q.requiredForBoss && this.contract.instances[q.id]?.status !== 'CLAIMED');
  }
  private assertTown() {
    if (this.save.run.activeSpotId !== 'SPOT_01_TOWN' || this.save.run.combatSnapshot || this.save.profile.authorityTrial?.status === 'ACTIVE') throw new Error('Accept and report quests in town');
  }
  public accept(id: string, acceptedAtMs = Date.now()) {
    this.assertTown(); PartyQuestManager.validate(this.save);
    if (!Number.isSafeInteger(acceptedAtMs) || acceptedAtMs < 0) throw new Error('Invalid quest acceptance time');
    if (this.contract.instances[id]) throw new Error('Quest already accepted');
    if (Object.values(this.contract.instances).filter(q => q.status === 'ACCEPTED').length >= Rules.rules.world.maxActiveQuests) throw new Error('Party quest limit reached');
    const view = this.views().find(q => q.id === id), definition = this.generated().find(q => q.id === id);
    if (!view?.unlocked || !definition) throw new Error('Quest is not offered');
    const baselines: Record<string, number> = {};
    for (const o of definition.objectives) if (o.basis === 'SINCE_ACCEPTANCE') baselines[o.id] = this.progress(o.condition).value;
    const instance: AcceptedPartyQuest = { id: this.instanceId(definition), definition: structuredClone(definition), acceptedAtMs, baselines, status: 'ACCEPTED' };
    this.contract.instances[id] = instance;
    return structuredClone(instance);
  }
  public claim(id: string) {
    this.assertTown(); PartyQuestManager.validate(this.save);
    const instance = this.contract.instances[id], q = this.views().find(q => q.id === id);
    if (!instance || !q?.ready) throw new Error('Accepted quest objectives are incomplete');
    const wallet = { ...this.save.inventory.playerWallet };
    AssetTransaction.assertWallet(wallet);
    for (const objective of instance.definition.objectives) if (objective.condition.kind === 'DELIVERY') AssetTransaction.spend(wallet, { col: objective.condition.col, lowOre: objective.condition.lowOre, midOre: objective.condition.midOre });
    for (const key of Object.keys(q.reward) as (keyof typeof q.reward)[]) wallet[key] += q.reward[key];
    AssetTransaction.assertWallet(wallet);
    const text = bindText(q.completion, CardinalTextContextBuilder.buildSnapshot(this.save));
    Object.assign(this.save.inventory.playerWallet, wallet);
    instance.status = 'CLAIMED'; (this.state.questClaims ??= []).push(id);
    this.save.journal.push(q.title, text);
    return { quest: q as FloorQuestDef, text };
  }
}
