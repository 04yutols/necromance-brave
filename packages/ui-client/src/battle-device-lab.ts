import './battle-device-lab.css';
import {BATTLE_DEVICE_REPORT_VERSION,summarizeFrames,type FrameSample,type ProbeSpeed} from './renderer/BattleDeviceMetrics.js';
import type {BattleRenderReport} from './renderer/BattleRenderProfile.js';
import type {BattleStudyRecord} from './renderer/BattleStudyProbe.js';
import {isBattleStudyLocation} from './renderer/BattleStudyNavigation.js';
import {emptyLoadTiming,readLoadPerformance,type BattleLoadTiming} from './renderer/BattleLoadTiming.js';
declare const __BUILD_COMMIT__:string;
declare const __BUILD_DIRTY__:boolean;

const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const form=$<HTMLFormElement>('probe-form'),frame=$<HTMLIFrameElement>('probe-frame'),status=$('status');
const storageKey='necromance-device-probe-report-v1';
const declaredStudy=document.documentElement.dataset.studyPath;
const studyPath=declaredStudy==='/battle-flow-lab'||/^\/battle-flow-[0-9a-f]{12}$/.test(declaredStudy??'')?declaredStudy!:'/battle-flow-lab.html';
const expectedCommit=document.documentElement.dataset.measurementCommit??__BUILD_COMMIT__;
type RunStatus='RUNNING'|'COMPLETE'|'INTERRUPTED'|'FAILED';
interface Trial {samplerMs:number;renderProfile:BattleRenderReport|null;index:number;status:RunStatus;reason?:string;requestToFirstSampleMs:number|null;elapsedMs:number;samples:FrameSample[];metrics:ReturnType<typeof summarizeFrames>;truncated:boolean;outcomeMatches:boolean|null;cleanup:boolean|null;heapBytes:number|null;viewportStart:ReturnType<typeof viewport>;viewportEnd:ReturnType<typeof viewport>|null}
interface Report {sceneCode?:{commit:string;dirty:boolean};expectedCommit:string;version:typeof BATTLE_DEVICE_REPORT_VERSION;scope:'ISOLATED_BATTLE_REPLAY';status:RunStatus;reason?:string;startedAt:string;code:{commit:string;dirty:boolean};device:{kind:string;model:string;os:string;browser:string;conditions:string;userAgent:string;online:boolean;secureContext:boolean;url:string;viewport:ReturnType<typeof viewport>;reducedMotion:boolean};config:{enemy:string;speed:ProbeSpeed;repeat:number;profile:boolean;seed:76544;floor:1};loadToReadyMs:number|null;loading?:BattleLoadTiming;study?:BattleStudyRecord;trials:Trial[]}
let report:Report|undefined,controller:AbortController|undefined;
const text=(id:string,value:string)=>{$(id).textContent=value;if(id==='status')$('replay-progress').textContent=value;};
const value=(id:string)=>($<HTMLInputElement|HTMLSelectElement>(id)).value.trim();
const reasonText=(reason:string)=>({CANCELLED:'操作で中断しました。',HIDDEN:'画面が非表示になりました。',PAGEHIDE:'画面を離れました。',BUILD_VERSION_MISMATCH:'計測画面と戦闘画面の版が揃いませんでした。案内された新しい計測URLを開いてください。',FRAME_LOAD_TIMEOUT:'戦闘画面の読み込みが時間内に終わりませんでした。',FRAME_PAGE_UNEXPECTED:'計測用の戦闘画面を開けませんでした。ページを開き直してください。',FRAME_ACCESS_DENIED:'戦闘画面へのアクセスを確認できませんでした。ログイン状態を確認してページを開き直してください。',ARTWORK_READY_TIMEOUT:'描画素材の準備が時間内に終わりませんでした。',ARTWORK_UNAVAILABLE:'描画素材を読み込めませんでした。',PLAYBACK_TIMEOUT:'演出が時間内に終了しませんでした。',STUDY_BRIDGE_UNAVAILABLE:'計測用の戦闘記録を取得できませんでした。',DISPLAY_RESULT_MISMATCH:'結果の表示を戦闘記録と照合できませんでした。',STUDY_CHANGED:'反復中に戦闘記録が変わりました。'} as Record<string,string>)[reason]??'予期しないエラーが発生しました。';
const heap=()=>{const n=(performance as Performance&{memory?:{usedJSHeapSize?:number}}).memory?.usedJSHeapSize;return typeof n==='number'&&Number.isFinite(n)?n:null;};
const check=(signal:AbortSignal)=>{if(signal.aborted)throw new Error(String(signal.reason??'CANCELLED'));};
function viewport(win:Window){return{width:win.innerWidth,height:win.innerHeight,dpr:win.devicePixelRatio,visualWidth:win.visualViewport?.width??null,visualHeight:win.visualViewport?.height??null};}
function persist(){if(!report)return;try{sessionStorage.setItem(storageKey,JSON.stringify(report));}catch{status.textContent+=' このタブへ退避できなかったため、JSONで保存してください。';}}
function render(){
 if(!report)return;$('results').hidden=false;$<HTMLButtonElement>('export').disabled=false;
 const labels:Record<RunStatus,string>={RUNNING:'計測中',COMPLETE:'完了',INTERRUPTED:'中断',FAILED:'失敗'};
 text('summary',`${report.device.kind==='DESKTOP_PREFLIGHT'?'デスクトップの予備測定':'実機として入力された条件'} / ${labels[report.status]} / ${report.trials.filter(t=>t.status==='COMPLETE').length}回完了・予定${report.config.repeat}回`);
 $('rows').replaceChildren();const ms=(n:number|null)=>n===null?'未取得':`${n.toFixed(1)} ms`;
 for(const t of report.trials){const tr=document.createElement('tr');for(const v of [String(t.index),labels[t.status],ms(t.requestToFirstSampleMs),ms(t.metrics.p95Ms),ms(t.metrics.maxMs),String(t.metrics.over50)]){const td=document.createElement('td');td.textContent=v;tr.append(td);}$('rows').append(tr);}
}
function waitForFrame(url:string,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{
 const done=(error?:Error)=>{clearTimeout(timer);frame.removeEventListener('load',loaded);signal.removeEventListener('abort',aborted);error?reject(error):resolve();};
 const loaded=()=>{try{const actual=frame.contentWindow?.location.href;if(!actual||actual==='about:blank')return;if(isBattleStudyLocation(new URL(url,location.href).href,actual)&&frame.contentDocument?.body.hasAttribute('data-flow-study'))done();else done(new Error('FRAME_PAGE_UNEXPECTED'));}catch{done(new Error('FRAME_ACCESS_DENIED'));}},aborted=()=>done(new Error(String(signal.reason)));const timer=setTimeout(()=>done(new Error('FRAME_LOAD_TIMEOUT')),20000);
 frame.addEventListener('load',loaded);signal.addEventListener('abort',aborted,{once:true});frame.src=url;
});}
function waitForReady(signal:AbortSignal){return new Promise<void>((resolve,reject)=>{
 const doc=frame.contentDocument!;const finish=(error?:Error)=>{clearTimeout(timer);observer.disconnect();signal.removeEventListener('abort',aborted);error?reject(error):resolve();};
 const inspect=()=>{const ready=doc.querySelector<HTMLElement>('[data-battle-scene]')?.dataset.ready;if(ready==='true')finish();else if(ready==='fallback')finish(new Error('ARTWORK_UNAVAILABLE'));};
 const observer=new MutationObserver(inspect),aborted=()=>finish(new Error(String(signal.reason))),timer=setTimeout(()=>finish(new Error('ARTWORK_READY_TIMEOUT')),20000);
 observer.observe(doc.documentElement,{subtree:true,attributes:true,childList:true});signal.addEventListener('abort',aborted,{once:true});inspect();
});}
function observeResult(study:BattleStudyRecord){
 const doc=frame.contentDocument!,host=doc.querySelector<HTMLElement>('[data-battle-scene]')!,party=study.batch.after.party;
 const outcomeMatches=Number(doc.querySelector('[data-enemy-hp]')?.textContent?.split('/')[0])===study.batch.after.enemy.hp&&party.every(a=>{const card=doc.querySelector(`[data-battle-actor="${CSS.escape(a.id)}"]`);return Number(card?.querySelector('[data-party-hp]')?.textContent)===a.hp&&Number(card?.querySelector('[data-party-sp]')?.textContent)===a.sp;});
 const cleanup=!host.dataset.playing&&!host.dataset.activeActor&&!host.dataset.actorPose&&!host.dataset.formationTransition&&host.dataset.damageLabels==='[]';return{outcomeMatches,cleanup};
}
function trial(index:number,signal:AbortSignal):Promise<Trial>{return new Promise(resolve=>{
 const doc=frame.contentDocument!,win=frame.contentWindow!,stage=doc.querySelector<HTMLElement>('#zone-stage')!,start=performance.now();
 const result:Trial={samplerMs:0,renderProfile:null,index,status:'RUNNING',requestToFirstSampleMs:null,elapsedMs:0,samples:[],metrics:summarizeFrames([]),truncated:false,outcomeMatches:null,cleanup:null,heapBytes:null,viewportStart:viewport(win),viewportEnd:null};report!.trials.push(result);
 let id=0,started=false,last:number|undefined,finished=false;
 const finish=(reason?:string)=>{if(finished)return;finished=true;clearTimeout(timer);observer.disconnect();win.cancelAnimationFrame(id);signal.removeEventListener('abort',aborted);result.elapsedMs=performance.now()-start;result.metrics=summarizeFrames(result.samples);result.heapBytes=heap();
  try{result.renderProfile=win.necromanceBattleStudy?.renderProfile()??null;result.viewportEnd=viewport(win);if(reason){result.status=signal.aborted?'INTERRUPTED':'FAILED';result.reason=reason;}else{const study=win.necromanceBattleStudy!.read();if(!report!.study)report!.study=study;const sameStudy=JSON.stringify(report!.study)===JSON.stringify(study);Object.assign(result,observeResult(study));result.status=result.outcomeMatches&&result.cleanup&&sameStudy&&!result.truncated&&!result.renderProfile?.truncated?'COMPLETE':'FAILED';if(result.status==='FAILED')result.reason=sameStudy?'DISPLAY_RESULT_MISMATCH':'STUDY_CHANGED';}}catch(error){result.status='FAILED';result.reason=error instanceof Error?error.message:String(error);}resolve(result);
 };
 const inspect=()=>{if(stage.getAttribute('aria-busy')==='true')started=true;if(started&&stage.getAttribute('aria-busy')==='false')finish();};
 const sample=()=>{if(finished)return;const samplingStart=performance.now(),now=performance.now(),host=doc.querySelector<HTMLElement>('[data-battle-scene]');if(host?.dataset.playing&&host.dataset.playbackTime!==undefined){result.requestToFirstSampleMs??=now-start;if(last!==undefined){if(result.samples.length<6000)result.samples.push({at:now-start,interval:now-last,phase:host.dataset.visualPhase??'UNKNOWN',index:Number(host.dataset.playbackIndex??-1),actorId:host.dataset.activeActor??'',time:Number(host.dataset.playbackTime??0)});else result.truncated=true;}last=now;}else last=undefined;id=win.requestAnimationFrame(sample);result.samplerMs+=performance.now()-samplingStart;};
 const aborted=()=>finish(String(signal.reason)),observer=new MutationObserver(inspect),timer=setTimeout(()=>finish('PLAYBACK_TIMEOUT'),30000);observer.observe(stage,{attributes:true,attributeFilter:['aria-busy']});signal.addEventListener('abort',aborted,{once:true});id=win.requestAnimationFrame(sample);
 doc.querySelector<HTMLButtonElement>('#flow-play')!.click();inspect();
});}
async function run(){
 if(controller)return;if(document.activeElement instanceof HTMLElement)document.activeElement.blur();const kind=value('kind'),repeat=Number(value('repeat'));
 if(!Number.isInteger(repeat)||repeat<1||repeat>60){text('status','反復回数は1〜60の整数にしてください。');return;}
 if(kind!=='DESKTOP_PREFLIGHT'&&['model','os','browser'].some(id=>!value(id))){text('status','実機では、機種名・OSの版・ブラウザーの版を入力してください。');return;}
 controller=new AbortController();const signal=controller.signal;
 report={expectedCommit,version:BATTLE_DEVICE_REPORT_VERSION,scope:'ISOLATED_BATTLE_REPLAY',status:'RUNNING',startedAt:new Date().toISOString(),code:{commit:__BUILD_COMMIT__,dirty:__BUILD_DIRTY__},device:{kind,model:value('model'),os:value('os'),browser:value('browser'),conditions:value('conditions'),userAgent:navigator.userAgent,online:navigator.onLine,secureContext:isSecureContext,url:location.href,viewport:viewport(window),reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches},config:{enemy:value('enemy'),speed:value('speed') as ProbeSpeed,repeat,profile:$<HTMLInputElement>('profile').checked,seed:76544,floor:1},loadToReadyMs:null,trials:[]};
 report.loading=emptyLoadTiming();
 form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(el=>el.disabled=true);$('replay').hidden=false;document.body.dataset.running='true';text('status','戦闘記録を読み込んでいます。');
 try{if(expectedCommit!==__BUILD_COMMIT__)throw new Error('BUILD_VERSION_MISMATCH');const load=performance.now();await waitForFrame(`${studyPath}?probe=1&profile=${report.config.profile?'1':'0'}&enemy=${encodeURIComponent(report.config.enemy)}`,signal);const loaded=performance.now();report.loading.frameNavigationMs=loaded-load;check(signal);await waitForReady(signal);check(signal);const ready=performance.now();report.loadToReadyMs=ready-load;report.loading.postLoadReadyMs=ready-loaded;
  const collectionStart=performance.now();let timing:Performance|undefined;try{timing=frame.contentWindow?.performance;}catch{}Object.assign(report.loading,readLoadPerformance(timing,location.origin));report.loading.collectionMs=performance.now()-collectionStart;
  if(!frame.contentWindow?.necromanceBattleStudy)throw new Error('STUDY_BRIDGE_UNAVAILABLE');
  report.sceneCode=frame.contentWindow.necromanceBattleStudy.build?.();
  if(!report.sceneCode||report.sceneCode.commit!==__BUILD_COMMIT__||report.sceneCode.dirty!==__BUILD_DIRTY__)throw new Error('BUILD_VERSION_MISMATCH');
  const speed=frame.contentDocument!.querySelector<HTMLSelectElement>('[aria-label="戦闘演出の速度"]')!;speed.value=report.config.speed;speed.dispatchEvent(new Event('change'));
  for(let n=1;n<=repeat;n++){check(signal);text('status',`反復再生を計測中 ${n} / ${repeat}`);const result=await trial(n,signal);persist();if(result.status!=='COMPLETE')throw new Error(result.reason??'TRIAL_INCOMPLETE');}
  report.status='COMPLETE';text('status',`反復再生の計測が完了しました。${report.config.speed==='SKIP'?'省略のため描画間隔は未取得です。':''}`);
 }catch(error){report.status=signal.aborted?'INTERRUPTED':'FAILED';report.reason=String(signal.aborted?signal.reason:error instanceof Error?error.message:error);text('status',report.status==='INTERRUPTED'?`計測を中断しました。${reasonText(report.reason)}未完了の回は成功に含めません。`:`計測を完了できませんでした。${reasonText(report.reason)}`);
 }finally{frame.contentDocument?.querySelector<HTMLButtonElement>('.battle-skip')?.click();frame.src='about:blank';controller=undefined;delete document.body.dataset.running;$('replay').hidden=true;form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLButtonElement>('input,select,button').forEach(el=>el.disabled=false);render();persist();$('status').focus({preventScroll:true});}
}
form.addEventListener('submit',e=>{e.preventDefault();void run();});
$('stop').addEventListener('click',()=>controller?.abort('CANCELLED'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)controller?.abort('HIDDEN');});
window.addEventListener('pagehide',()=>{controller?.abort('PAGEHIDE');if(report?.status==='RUNNING'){report.status='INTERRUPTED';report.reason='PAGEHIDE';persist();}});
$('export').addEventListener('click',()=>{if(!report)return;const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='battle-device-report.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
try{const saved=sessionStorage.getItem(storageKey);if(saved){const data=JSON.parse(saved);if(data.version===BATTLE_DEVICE_REPORT_VERSION&&Array.isArray(data.trials)&&data.trials.length<=60){report=data;if(report!.status==='RUNNING'){report!.status='INTERRUPTED';report!.reason='RESTORED_INCOMPLETE';}render();text('status',`このタブに退避した結果を表示しています。${data.code?.commit!==__BUILD_COMMIT__?'前の版の結果です。新しい計測を始めてください。':'実機の区分は記録内の入力情報を確認してください。'}`);}}}catch{report=undefined;$('results').hidden=true;$<HTMLButtonElement>('export').disabled=true;text('status','前回の計測記録を読み込めませんでした。新しく計測できます。');}
text('build',`ビルド元 ${__BUILD_COMMIT__.slice(0,12)}${__BUILD_DIRTY__?' / 未コミットの変更あり':''}`);
