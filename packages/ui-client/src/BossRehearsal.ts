import {GameRuntime,GameSaveStore,MemorySaveAdapter,type GameSave,type SaveAdapter,PartyQuestManager} from '@necromance/core-runtime';
import {sha256} from '@necromance/cardinal-engine';
export const BOSS_TEST_DATABASE='necromance-brave-boss-rehearsal-v1';
export const BOSS_TEST_SESSION='necromance-boss-rehearsal-session-v1';
export const BOSS_TEST_JOURNAL='necromance-brave-boss-rehearsal-journal-v1';
export type BossTestOrigin={version:1;trialId:string;sourceDatabase:string;sourceRevision:number|null;sourceSha256:string;floor:number;temporaryUnlock:true};

/** Only the caller's isolated copy is changed. Ordinary boss eligibility remains authoritative. */
export async function createBossRehearsalCopy(source:GameSave){
 const memory=new MemorySaveAdapter({contents:{data:structuredClone(source),backups:[],cloud:{}},archives:[]}),save=await new GameSaveStore(memory).load();if(!save)throw new Error('通常の進行を読み込めませんでした');
 const g=new GameRuntime(save);
 if(!g.atTown||g.combat||save.profile.authorityTrial?.status==='ACTIVE'||save.run.pendingCamp||save.run.pendingChest)throw new Error('通常の進行で街へ帰還してから、ボス戦テストを開いてください。');
 // Temporarily remove unclaimed contracts while canonical accept() constructs the
 // required receipts. Restore unrelated contracts afterwards, without rewards.
 const party=save.profile.partyQuests,accepted=party?Object.fromEntries(Object.entries(party.instances).filter(([,v])=>v.status==='ACCEPTED')):{};
 if(party)for(const id of Object.keys(accepted))delete party.instances[id];
 const definitions=g.quests.definitions(),visited=new Set<string>();
 const unlock=(id:string)=>{if(visited.has(id))return;visited.add(id);const q=definitions.find(q=>q.id===id);if(!q)throw new Error('テスト用の依頼条件を確認できませんでした');if(q.prerequisite)unlock(q.prerequisite);if(party){if(!party.instances[id])new PartyQuestManager(save).accept(id,0);party.instances[id].status='CLAIMED';}g.state.questClaims=[...new Set([...(g.state.questClaims??[]),id])];};
 for(const q of definitions.filter(q=>q.requiredForBoss))unlock(q.id);
 if(party)for(const [id,instance]of Object.entries(accepted))if(!party.instances[id])party.instances[id]=instance;
 g.state.milestoneFlags|=256;g.state.bossRoomState=0;
 g.checkpoint();return save;
}

export function rehearsalPresentationStorage(storage:Pick<Storage,'getItem'|'setItem'|'removeItem'>){return{getItem:(k:string)=>storage.getItem('boss-rehearsal:'+k),setItem:(k:string,v:string)=>storage.setItem('boss-rehearsal:'+k,v),removeItem:(k:string)=>storage.removeItem('boss-rehearsal:'+k)};}

export class BossRehearsal {
 public origin?:BossTestOrigin;
 constructor(private readonly source:Pick<SaveAdapter,'inspect'>,private readonly target:SaveAdapter,private readonly factory:IDBFactory,private readonly sourceDatabase:string){}
 private async metadata(value?:BossTestOrigin){const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=this.factory.open(BOSS_TEST_DATABASE,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});try{return await new Promise<BossTestOrigin|undefined>((resolve,reject)=>{const tx=db.transaction('save',value?'readwrite':'readonly'),s=tx.objectStore('save'),r=value?s.put(value,'boss-rehearsal-origin'):s.get('boss-rehearsal-origin');tx.oncomplete=()=>resolve(value??r.result);tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
 async prepare(reset=false){
  const target=await this.target.inspect?.();if(!target||target.issue||target.inconsistent)throw new Error('テスト用の保存先を確認できませんでした');
  if(target.data!==undefined&&!reset){this.origin=await this.metadata();if(!this.origin||this.origin.version!==1)throw new Error('テスト情報を確認できません。「テストを準備し直す」を選んでください。');return;}
  const seen=await this.source.inspect?.(true);if(!seen||seen.data===undefined||seen.issue||seen.inconsistent)throw new Error('通常の進行を確認できませんでした。通常の入口で保存を確認してください。');
  const copy=await createBossRehearsalCopy(seen.data as GameSave),origin:BossTestOrigin={version:1,trialId:crypto.randomUUID(),sourceDatabase:this.sourceDatabase,sourceRevision:seen.meta?.revision??null,sourceSha256:sha256(JSON.stringify(seen.data)),floor:copy.profile.currentActiveFloor,temporaryUnlock:true};
  if(reset){if(!this.target.replaceWithArchive)throw new Error('テストの再準備に対応していません');await this.target.replaceWithArchive(copy,'BOSS_REHEARSAL_RESTART');}else await this.target.write(copy);
  await this.metadata(origin);this.origin=origin;
 }
}
