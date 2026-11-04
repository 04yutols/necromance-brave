import {growthStatus} from './GrowthStatus.js';
import type {battleReactions} from './BattleReactions.js';
import type {GameSave,SaveAdapter,BattleVisualBatch} from '@necromance/core-runtime';
import {BattleCommandObservation,observeCombatEnemy} from './BattleCommandObservation.js';
import {uiEscape as esc} from './UIPrimitives.js';
import {ProgressionJournal} from './ProgressionJournal.js';
declare const __BUILD_COMMIT__:string;
declare const __BUILD_DIRTY__:boolean;

export const PROGRESSION_SAVE_DATABASE='necromance-brave-progression-device-v1';
const SESSION_KEY='necromance-progression-device-session-v2',LEGACY_KEY='necromance-progression-device-session-v1';
type State={screen:string;townTab:string;busy:boolean;atTown?:boolean;combat:boolean;save?:GameSave;storageIssue?:string;enemy?:ReturnType<typeof observeCombatEnemy>;reactions?:ReturnType<typeof battleReactions>|null};
type RecordRow={kind:string;at:string;pageMs:number;pageId:string;[key:string]:unknown};
type Checkpoint={persistedSha256:string|null;memorySha256:string|null;revision:number|null;matches:boolean|null};
type Session={version:'progression-device-report-2';sessionId:string;startedAt:string;device:{classification:string;model:string;os:string;browser:string;conditions:string};records:RecordRow[];droppedRecords:number;continuation?:{sessionId:string;recordCount:number;droppedRecords:number;checkpoint:RecordRow|null}};
const hash=async(value:unknown)=>value===undefined?null:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))).map(n=>n.toString(16).padStart(2,'0')).join('');
const stamp=()=>new Date().toISOString();
function summary(s:State){
 const g=s.save;
 return {screen:s.screen,townTab:s.townTab,busy:s.busy,atTown:s.atTown??null,combat:s.combat,storageIssue:s.storageIssue??null,enemy:s.enemy??null,reactions:s.reactions??null,growth:g?growthStatus(g):null,save:g?{floor:g.profile.currentActiveFloor,seed:g.profile.masterSeed,level:g.profile.playerLevel,wallet:{...g.inventory.playerWallet},potions:{...g.inventory.player.potions},spot:g.run.activeSpotId,depth:g.run.currentDepth,combatSerial:g.run.combatSerial??0,lastSettledCombatSerial:g.run.lastSettledCombatSerial??null,collectedCol:g.run.collectedCol,randomState:g.run.randomState??null,actors:[g.inventory.player,...g.inventory.allies.map(a=>a.actor)].map(a=>({id:a.id,role:a.role,hp:a.hp,sp:a.sp})),pendingNode:g.run.pendingNode?.id??null,hasCombatSnapshot:!!g.run.combatSnapshot}:null};
}

/** Opt-in observer of the actual client. It never writes to the game save adapter. */
export class ProgressionDeviceProbe {
 private session:Session;
 private readonly pageId=crypto.randomUUID();
 private readonly dialog=document.createElement('dialog');
 private readonly opener=document.createElement('button');
 private journalFailure:string|null=null;
 private queue:Promise<unknown>=Promise.resolve();
 private lastState='';
 private journal:ProgressionJournal<RecordRow>;
 private restored:Promise<void>;
 private ready=false;
 private raf=0;
 private active?:{action:string;value:string;start:number;before:ReturnType<typeof summary>;previous?:number;intervals:number[];omittedIntervals:number;hidden:boolean;trusted:boolean;clickDispatchMs:number|null;observation?:BattleCommandObservation};
 constructor(private readonly adapter:SaveAdapter,private readonly read:()=>State,private readonly options:{saveDatabase?:string;sessionKey?:string;journalDatabase?:string;rehearsal?:{normalHref:string;context:()=>unknown;restart:()=>Promise<void>}}={}){
  let previous:Omit<Session,'records'>|undefined,legacy:{sessionId:string;records:RecordRow[];droppedRecords:number;device:Session['device']}|undefined;
  try{const raw=sessionStorage.getItem(this.options.sessionKey??SESSION_KEY);if(raw){const value=JSON.parse(raw);if(value.version==='progression-device-report-2'&&value.device&&typeof value.sessionId==='string')previous=value;}else{const old=this.options.rehearsal?null:sessionStorage.getItem(LEGACY_KEY);if(old){const value=JSON.parse(old);if(value.version==='progression-device-report-1'&&Array.isArray(value.records)&&value.device){legacy=value;previous=undefined;}}}}catch{this.journalFailure='SESSION_UNAVAILABLE';}
  this.session={...(previous??{version:'progression-device-report-2',sessionId:crypto.randomUUID(),startedAt:stamp(),device:legacy?.device??{classification:'DESKTOP_PREFLIGHT',model:'',os:'',browser:'',conditions:''},droppedRecords:0,...(legacy?{continuation:{sessionId:legacy.sessionId,recordCount:legacy.records.length,droppedRecords:legacy.droppedRecords,checkpoint:legacy.records.filter(r=>r.kind==='CHECKPOINT').at(-1)??null}}:{})}),records:[]};
  this.saveMetadata();
  this.journal=new ProgressionJournal(this.session.sessionId,()=>{this.journalFailure='JOURNAL_WRITE_FAILED';},globalThis.indexedDB,this.options.journalDatabase);
  this.restored=this.journal.restore().then(records=>{this.session.records=[...records,...this.session.records];}).catch(()=>{this.journalFailure='JOURNAL_RESTORE_FAILED';});
  this.opener.id='progression-measurement';this.opener.className='progression-measurement';this.opener.type='button';this.opener.textContent=this.options.rehearsal?'テスト':'計測';this.opener.disabled=true;this.opener.setAttribute('aria-label',this.options.rehearsal?'ボス戦テストと計測を開く':'実進行の計測記録を開く');
  document.querySelector('#zone-header')!.append(this.opener);
  this.dialog.className='progression-probe-dialog';this.dialog.setAttribute('aria-labelledby','progression-probe-title');document.body.append(this.dialog);
  this.opener.addEventListener('click',()=>this.open());
  document.addEventListener('click',event=>{const target=event.target instanceof Element?event.target.closest<HTMLButtonElement>('button'):null;if(target&&!this.dialog.contains(target)&&target!==this.opener)this.record('UI_CLICK',{id:target.id||null,action:target.dataset.action??null,value:target.dataset.value??null,trusted:event.isTrusted,disabled:target.disabled});},true);
  document.addEventListener('change',event=>{const target=event.target instanceof Element?event.target:null;if(target&&!this.dialog.contains(target))this.record('UI_CHANGE',{id:target.id||null,trusted:event.isTrusted});},true);
  document.addEventListener('visibilitychange',()=>{if(this.active){this.active.previous=undefined;this.active.hidden=true;}this.record('VISIBILITY',{hidden:document.hidden});});
  window.addEventListener('pagehide',e=>{this.record('PAGEHIDE',{persisted:e.persisted,actionInProgress:this.active?.action??null});});
  window.addEventListener('pageshow',e=>{this.record('PAGESHOW',{persisted:e.persisted});});
  window.addEventListener('error',()=>this.record('PAGE_ERROR',{observed:true}));
  window.addEventListener('unhandledrejection',()=>this.record('UNHANDLED_REJECTION',{observed:true}));
  this.record('PAGE_OPEN',{scope:this.options.rehearsal?'ISOLATED_BOSS_REHEARSAL':'ACTUAL_GAME_INPUT_AND_SAVE_OBSERVATION',build:{commit:__BUILD_COMMIT__,dirty:__BUILD_DIRTY__},observationVersion:'battle-command-observation-1',commandStateVersion:'battle-reactions-growth-1',url:location.origin+location.pathname,ua:navigator.userAgent,online:navigator.onLine,viewport:this.viewport(),resumed:!!previous||!!legacy,navigation:performance.getEntriesByType('navigation').map(e=>({type:(e as PerformanceNavigationTiming).type}))});
  if(!previous)this.open();
 }
 private viewport(){return{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,visual:visualViewport?{width:visualViewport.width,height:visualViewport.height}:null,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches};}
 private record(kind:string,data:object={}){
  const row={kind,at:stamp(),pageMs:Math.round(performance.now()*100)/100,pageId:this.pageId,...data};this.session.records.push(row);this.journal.append(row);
 }
 private saveMetadata(){try{const {records,...metadata}=this.session;sessionStorage.setItem(this.options.sessionKey??SESSION_KEY,JSON.stringify(metadata));}catch{this.journalFailure='SESSION_WRITE_FAILED';}}
 booted(){this.ready=true;this.state();}
 state(){const current=this.read();this.opener.disabled=current.busy||!this.ready;const next=summary(current),key=JSON.stringify(next);if(key!==this.lastState){this.lastState=key;this.record('STATE',{state:next});}}
 begin(action:string,value:string,event:MouseEvent){
  this.active={action,value,start:performance.now(),before:summary(this.read()),intervals:[],omittedIntervals:0,hidden:document.hidden,trusted:event.isTrusted,clickDispatchMs:Number.isFinite(event.timeStamp)&&event.timeStamp<=performance.now()?Math.max(0,performance.now()-event.timeStamp):null};
  this.record('ACTION_BEGIN',{action,value,trusted:event.isTrusted,state:this.active.before});
  const tick=(time:number)=>{const a=this.active;if(!a)return;if(!document.hidden&&a.previous!==undefined){if(a.intervals.length<3600)a.intervals.push(Math.round((time-a.previous)*100)/100);else a.omittedIntervals++;}a.previous=document.hidden?undefined:time;this.raf=requestAnimationFrame(tick);};this.raf=requestAnimationFrame(tick);
 }
 resolved(batch:BattleVisualBatch|undefined){if(!this.active)return;return this.active.observation=new BattleCommandObservation(batch);}
 end(outcome:'COMPLETED'|'ERROR',battle?:{finished:boolean;won:boolean;enemyId:string;enemyRank:string}){
  cancelAnimationFrame(this.raf);const a=this.active;this.active=undefined;if(!a)return;
  const sorted=[...a.intervals].sort((x,y)=>x-y),after=summary(this.read());if(outcome==='ERROR')a.observation?.fail();
  this.record('ACTION_END',{action:a.action,value:a.value,outcome,before:a.before,after,battle:battle?{...battle,serial:a.before.save?.combatSerial??null}:null,battleObservation:a.observation?.read()??null,handlerAndPresentationMs:Math.round((performance.now()-a.start)*100)/100,clickDispatchMs:a.clickDispatchMs,visibilityChanged:a.hidden,callbackIntervals:{count:sorted.length,p95Ms:sorted.length?sorted[Math.max(0,Math.ceil(sorted.length*.95)-1)]:null,maxMs:sorted.at(-1)??null,over50Count:sorted.filter(n=>n>50).length,omittedCount:a.omittedIntervals},viewport:this.viewport()});
 }
 checkpoint(reason:string){
  // Snapshot memory now; inspect(true) deliberately preserves the adapter's write cursor.
  const memory=this.read().save,text=memory===undefined?undefined:JSON.parse(JSON.stringify(memory)),state=summary(this.read());
  const job=async()=>{
   try{
    await this.restored;
    const seen=this.adapter.inspect?await this.adapter.inspect(true):undefined;
    if(!seen){this.record('CHECKPOINT_UNAVAILABLE',{reason,state});return;}
    const [memorySha256,persistedSha256]=await Promise.all([hash(text),hash(seen.data)]);
    const checkpoint:Checkpoint={memorySha256,persistedSha256,revision:seen.meta?.revision??null,matches:memorySha256===null||persistedSha256===null?null:memorySha256===persistedSha256};
    const previous=this.session.records.filter(r=>r.kind==='CHECKPOINT'&&r.pageId!==this.pageId).at(-1)??this.session.continuation?.checkpoint;
    this.record('CHECKPOINT',{reason,state,...checkpoint,inconsistent:seen.inconsistent,issue:seen.issue?.code??null,previousPagePersistedSha256:reason==='BOOT'?previous?.persistedSha256??null:null,persistedMatchesPreviousPage:reason==='BOOT'&&typeof previous?.persistedSha256==='string'?persistedSha256===previous.persistedSha256:null});
   }catch{this.record('CHECKPOINT_ERROR',{reason,state});}
  };
  this.queue=this.queue.then(job,job);return this.queue;
 }
 private status(text:string){this.dialog.querySelector('#progression-probe-status')!.textContent=text;}
 private fields(){for(const key of ['classification','model','os','browser','conditions'] as const)this.session.device[key]=(this.dialog.querySelector<HTMLInputElement|HTMLSelectElement>(`[name="${key}"]`)!.value).slice(0,160);this.saveMetadata();this.record('CONDITIONS',{device:{...this.session.device}});}
 private open(){
  const d=this.session.device;
  this.dialog.innerHTML=`<h1 id="progression-probe-title">${this.options.rehearsal?'ボス戦テスト':'実進行の計測'}</h1>${this.options.rehearsal?`<p>通常の進行をコピーしたテストです。この入口では階層主に挑めます。成果は通常の進行へ反映しません。</p><a class="boss-rehearsal-return" href="${esc(this.options.rehearsal.normalHref)}">通常の進行へ戻る</a>`:''}${this.options.rehearsal?'<p>操作を続けて「階層主の大扉」を選びます。通常演出で形態変化と変化後の攻撃を1回見たら、計測JSONを保存してください。戦闘中でも出力できます。</p>':'<p>登録から探索・戦闘・帰還へ、普段どおり操作します。保存された進行の続きから確認できます。</p><p>この入口専用の端末保存を使います。クラウド同期は使いません。進行や能力値を計測のために追加しません。</p>'}${this.options.rehearsal?'<details><summary>端末と実施条件</summary>':''}<label>測定区分<select name="classification"><option value="DESKTOP_PREFLIGHT">デスクトップの予備確認</option><option value="IPHONE_SAFARI">iPhone実機・Safari</option><option value="OTHER_DEVICE">その他の実端末</option></select></label>${[['model','機種'],['os','OS'],['browser','ブラウザー'],['conditions','通信・実施条件']].map(([key,label])=>`<label>${label}<input name="${key}" maxlength="160" value="${esc(d[key as keyof typeof d])}" /></label>`).join('')}${this.options.rehearsal?'</details>':''}<p id="progression-probe-status" role="status">${esc(this.journalFailure??'記録はこのタブ内に保持します。最後にJSONへ保存してください。')}</p><div class="progression-probe-actions"><button type="button" id="progression-probe-continue">操作を続ける</button><button type="button" id="progression-probe-check">保存を照合</button><button type="button" id="progression-probe-reload">照合して再読み込み</button><button type="button" id="progression-probe-export">計測JSONを保存</button>${this.options.rehearsal?'<button type="button" id="boss-rehearsal-restart">テストを準備し直す</button>':''}</div><p>${this.options.rehearsal?'終わったら「通常の進行へ戻る」を選びます。通常の所持品・経験値・討伐状態は、テストの結果で変わりません。':'帰還後に「照合して再読み込み」、開き直した後に「計測JSONを保存」を選びます。'}記録には操作と保存の照合結果が含まれ、セーブ原本や認証情報は含みません。</p>`;
  this.dialog.querySelector<HTMLSelectElement>('[name="classification"]')!.value=d.classification;
  this.dialog.querySelector('#progression-probe-continue')!.addEventListener('click',()=>{this.fields();this.dialog.close();});
  const run=(id:string,task:()=>Promise<unknown>)=>this.dialog.querySelector<HTMLButtonElement>(id)!.addEventListener('click',async()=>{if(!this.ready){this.status('冒険の保存を読み込み中です。画面の準備が終わってから選んでください。');return;}if(this.read().busy){this.status('操作が終わってから選んでください。');return;}const controls=this.dialog.querySelectorAll<HTMLButtonElement>('button');controls.forEach(b=>b.disabled=true);try{this.fields();await task();}catch{this.status('記録を保存できませんでした。このタブを開いたまま再試行してください。');}finally{controls.forEach(b=>b.disabled=false);}});
  if(this.options.rehearsal)run('#boss-rehearsal-restart',async()=>{await this.journal.flush();await this.options.rehearsal!.restart();sessionStorage.removeItem(this.options.sessionKey!);location.reload();});
  run('#progression-probe-check',async()=>{await this.checkpoint('MANUAL');const last=this.session.records.at(-1);this.status(last?.kind==='CHECKPOINT'&&last.matches===true&&!last.inconsistent&&!last.issue?'画面の進行と端末保存が一致しました。':'保存の一致は確認できませんでした。JSONに結果を残します。');});
  run('#progression-probe-reload',async()=>{await this.checkpoint('BEFORE_RELOAD');this.record('RELOAD_REQUEST');await this.journal.flush();location.reload();});
  run('#progression-probe-export',async()=>{await this.checkpoint('EXPORT');await this.queue;let records=this.session.records;try{records=await this.journal.readAll();}catch{this.journalFailure='JOURNAL_EXPORT_FAILED';}const report={...this.session,records,journalBackend:'INDEXED_DB_APPEND_ONLY',pendingJournalRecords:this.journal.pendingCount,exportedAt:stamp(),currentBuild:{commit:__BUILD_COMMIT__,dirty:__BUILD_DIRTY__},journalFailure:this.journalFailure,saveDatabase:this.options.saveDatabase??PROGRESSION_SAVE_DATABASE,scope:this.options.rehearsal?'ISOLATED_BOSS_REHEARSAL':'ACTUAL_GAME_INPUT_AND_SAVE_OBSERVATION',...(this.options.rehearsal?{rehearsal:this.options.rehearsal.context(),testResultNotNaturalProgression:true}:{}),limits:{deviceIdentityIndependentlyAttested:false,physicalTouchLatencyMeasured:false,presentedFrameFpsMeasured:false,cloudSyncMeasured:false,twentyBattlesAutomaticallyCertified:false,unexpectedUnloadTailGuaranteed:false},environment:{ua:navigator.userAgent,online:navigator.onLine,viewport:this.viewport(),memory:null}};const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=this.options.rehearsal?'boss-rehearsal-report.json':'progression-device-report.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);this.status('計測JSONを保存しました。');});
  if(!this.dialog.open)this.dialog.showModal();
 }
}
