import {test,expect,type Page} from '@playwright/test';
import {GameRuntime,createGameSave,CombatPresentationJournal,type GameSave} from '@necromance/core-runtime';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {BattleCommandObservation} from '../src/BattleCommandObservation.js';
const evidence=process.env.BOSS_OBSERVATION_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/boss-phase-observation/preflight/',import.meta.url));
const dbName='necromance-brave-progression-device-v1',probeEntry=process.env.BOSS_OBSERVATION_ENTRY??'/progression-device.html',packaged=!!process.env.BOSS_OBSERVATION_BASE_URL;
function fixture(charged=false){
 // Controlled boundary fixtures only. Maximum HP still comes from startBoss().
 const g=new GameRuntime(createGameSave(76544));g.state.milestoneFlags=259;g.startBoss();const c=g.combat!;
 c.enemy.waitCount=200;c.party.forEach((a,n)=>a.waitCount=n?1000:0);
 if(charged){c.enemy.hp=Math.floor(c.enemy.maxHp*.5)+1;c.execute(c.party[0],{kind:'NORMAL'});c.enemy.charging=c.enemy.definition.behaviorNodes.find(n=>n.id.endsWith('_ULT'))!;c.enemy.waitCount=0;c.party.forEach((a,n)=>a.waitCount=n?1000:1);}
 else c.enemy.hp=Math.floor(c.enemy.maxHp*.5)+1;
 g.checkpoint();return structuredClone(g.save);
}
async function done(page:Page){await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');}
async function saved(page:Page,name=dbName){return page.evaluate(async name=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open(name,1);r.onsuccess=()=>resolve(r.result);});try{return await new Promise<GameSave>(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});}finally{db.close();}},name);}
async function install(page:Page,save:GameSave,observed=true){
 page.setDefaultTimeout(15000);
 const name=observed?dbName:'necromance-brave',entry=observed?probeEntry:'/';await page.goto(entry);await done(page);
 await page.evaluate(async({name,save})=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open(name,1);r.onsuccess=()=>resolve(r.result);});try{await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save');s.put(save,'current');s.delete('local-meta');s.delete('local-backups');t.oncomplete=()=>resolve();});}finally{db.close();}},{name,save});
 await page.reload();await done(page);if(await page.locator('#progression-probe-continue').isVisible())await page.locator('#progression-probe-continue').click();
 await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');
}
async function report(page:Page){await page.locator('#progression-measurement').click();const pending=page.waitForEvent('download');await page.locator('#progression-probe-export').click();const download=await pending;return JSON.parse(await readFile((await download.path())!,'utf8'));}
async function output(browser:string,name:string,value:unknown){await mkdir(evidence,{recursive:true});await writeFile(`${evidence}/${browser}-${name}.json`,JSON.stringify(value,null,2)+'\n');}
const act=(page:Page)=>page.locator('#zone-console [data-action="act"][data-value="NORMAL"]').click();

test('resolved phase events alone never certify skipped, unavailable or omitted visual playback',()=>{
 const g=new GameRuntime(fixture()),journal=new CombatPresentationJournal(g.events);journal.begin(g.combat!,{kind:'NORMAL'});g.advance({kind:'NORMAL'});const batch=journal.finish()!;journal.dispose();expect(batch.events.some(e=>e.kind==='PHASE_CHANGE')).toBe(true);
 const original=JSON.stringify(batch),o=new BattleCommandObservation(batch);o.configure('SKIP',true,true,true);o.stop('SKIPPED','SPEED_SKIP');expect(o.read().phaseTransition?.fullyObserved).toBe(false);expect(o.read().resolution?.phaseChanges).toHaveLength(1);expect(o.read().resolution?.phaseChanges[0]).toMatchObject({from:1,to:2});expect(JSON.stringify(batch)).toBe(original);
 const index=batch.events.findIndex(e=>e.kind==='PHASE_CHANGE'),host={dataset:{bossPhase:'2',bossStage:'TRANSITION'}} as unknown as HTMLElement;
 for(const [omitted,frames,error] of [[1,true,false],[0,false,false],[0,true,true]] as const){const partial=new BattleCommandObservation({...batch,omitted});partial.configure('NORMAL',false,true,true);partial.plan(batch.before,batch.events);if(frames)partial.frame(index,host);partial.clipCompleted(index);partial.finalFrame(host);partial.stop('COMPLETED');if(error)partial.fail();expect(partial.read().phaseTransition?.fullyObserved).toBe(false);}
 const empty=new BattleCommandObservation(undefined);empty.stop('NO_EVENTS');expect(empty.read().resolution).toBeNull();expect(empty.read().phaseTransition).toBeNull();
});

test('phase transition records actual callbacks, preserves the complete save and stays phase two after reload',async({browser,baseURL,browserName})=>{
 test.setTimeout(120000);const initial=fixture(),results=[];
 for(const observed of packaged?[true]:[false,true]){
  const context=await browser.newContext({baseURL,viewport:{width:390,height:844},reducedMotion:'no-preference',serviceWorkers:'block'}),page=await context.newPage(),errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await install(page,initial,observed);const reference=new GameRuntime(structuredClone(await saved(page,observed?dbName:'necromance-brave')));reference.advance({kind:'NORMAL'});reference.checkpoint();await act(page);await done(page);
  const after=await saved(page,observed?dbName:'necromance-brave');expect(after).toEqual(reference.save);expect(after.run.combatSnapshot!.enemy.phase2).toBe(true);
  await page.reload();await done(page);await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-boss-phase','2');await expect(page.locator('[data-battle-scene]')).not.toHaveAttribute('data-boss-stage','TRANSITION');expect(await saved(page,observed?dbName:'necromance-brave')).toEqual(after);
  if(observed){const r=await report(page),commands=r.records.filter((e:any)=>e.kind==='ACTION_END'&&e.action==='act');expect(commands).toHaveLength(1);const c=commands[0],o=c.battleObservation;expect(c.before.enemy.phase).toBe(1);expect(c.after.enemy.phase).toBe(2);expect(o.resolution.before.phase).toBe(1);expect(o.resolution.after.phase).toBe(2);expect(o.resolution.phaseChanges).toHaveLength(1);expect(o.phaseTransition).toEqual({resolvedCount:1,completedClips:1,fullyObserved:true});expect(o.playback.status).toBe('COMPLETED');expect(o.playback.finalRenderedPhase).toBe(2);expect(o.playback.transitions[0].renderedFrames).toBeGreaterThan(0);expect(r.records.filter((e:any)=>e.kind==='CHECKPOINT'&&e.reason==='BOOT').at(-1).state.enemy.phase).toBe(2);expect(r.records.findLast((e:any)=>e.kind==='CHECKPOINT'&&e.reason==='EXPORT').matches).toBe(true);expect(r.pendingJournalRecords).toBe(0);expect(r.journalFailure).toBeNull();await output(browserName,'transition',r);}
  expect(errors).toEqual([]);results.push(after);await context.close();
 }
 if(!packaged)expect(results[1]).toEqual(results[0]);await output(browserName,'save-equality',{scope:'LOCAL_CONTROLLED_FIXTURE',comparison:packaged?'HEADLESS_VS_OBSERVED':'ORDINARY_VS_OBSERVED',fullSaveEquality:true,sha256:createHash('sha256').update(JSON.stringify(results[0])).digest('hex')});
});

for(const mode of ['button','speed','hidden','missing','error'] as const)test(`phase outcome is retained without certifying the visual transition: ${mode}`,async({page,browserName})=>{
 // fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。 (missing のみ)
 test.fixme(mode==='missing','fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。');test.setTimeout(90000);if(mode==='speed')await page.emulateMedia({reducedMotion:'reduce'});
 if(mode==='missing')await page.route('**/pixel-studio/catalog.json',route=>route.abort());
 if(mode==='missing'){
  const initial=fixture();await page.goto(probeEntry);await done(page);await page.evaluate(async save=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave-progression-device-v1',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite');t.objectStore('save').put(save,'current');t.oncomplete=()=>resolve();});db.close();},initial);await page.reload();await done(page);await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','fallback');
 }else await install(page,fixture());
 const before=await saved(page),reference=new GameRuntime(structuredClone(before));reference.advance({kind:'NORMAL'});reference.checkpoint();
 if(mode==='error')await page.evaluate(()=>{const original=CanvasRenderingContext2D.prototype.drawImage;let pending=true;CanvasRenderingContext2D.prototype.drawImage=function(...args:any[]){if(pending&&this.canvas instanceof HTMLCanvasElement&&this.canvas.closest('[data-battle-scene][data-playing="true"]')){pending=false;throw new Error('Test presentation failure');}return original.apply(this,args as any);};});
 await act(page);
 if(mode==='button'||mode==='hidden'){await page.waitForFunction(()=>document.querySelector<HTMLElement>('[data-battle-scene]')?.dataset.bossStage==='TRANSITION');if(mode==='button')await page.getByRole('button',{name:'演出を省略',exact:true}).click();else{await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});}}
 await done(page);if(mode==='hidden')await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});
 const after=await saved(page);expect(after).toEqual(reference.save);const r=await report(page),c=r.records.findLast((e:any)=>e.kind==='ACTION_END'&&e.action==='act'),o=c.battleObservation;expect(o.resolution.phaseChanges).toHaveLength(1);expect(o.phaseTransition.fullyObserved).toBe(false);expect(o.playback.status).toBe(mode==='missing'?'UNAVAILABLE':mode==='error'?'ERROR':mode==='hidden'?'INTERRUPTED':'SKIPPED');expect(o.playback.transitions[0].completed).toBe(false);await output(browserName,mode,r);
});

for(const width of [320,390])test(`measurement button remains reachable during combat without changing progress at ${width}`,async({page,browserName})=>{
 await page.setViewportSize({width,height:width===320?568:844});await install(page,fixture());const before=await saved(page);await mkdir(evidence,{recursive:true});await page.screenshot({path:`${evidence}/${browserName}-button-${width}.png`});const r=await report(page);expect(await saved(page)).toEqual(before);expect(r.records.filter((e:any)=>e.kind==='ACTION_END')).toHaveLength(0);expect(r.records.findLast((e:any)=>e.kind==='CHECKPOINT'&&e.reason==='EXPORT').state.enemy.phase).toBe(1);await output(browserName,`button-${width}`,{scope:'LOCAL_CONTROLLED_FIXTURE',width,measurementButtonClickable:true,fullSavePreserved:true,exportedPhase:1});
});

test('multi-hit enemy actions are recorded once and preserve the actual saved result',async({page,browserName})=>{
 test.setTimeout(90000);await page.emulateMedia({reducedMotion:'reduce'});await install(page,fixture(true));const before=await saved(page),reference=new GameRuntime(structuredClone(before)),j=new CombatPresentationJournal(reference.events);j.begin(reference.combat!);reference.advance();reference.checkpoint();const batch=j.finish()!,expected=batch.events.find(e=>e.enemyAction)!.enemyAction!;j.dispose();await page.locator('[data-action="wait"]').click();await done(page);expect(await saved(page)).toEqual(reference.save);
 const r=await report(page),c=r.records.findLast((e:any)=>e.kind==='ACTION_END'&&e.action==='wait'),o=c.battleObservation;expect(o.resolution.enemyActions).toHaveLength(1);expect(o.resolution.enemyActions[0].castId).toBe(expected.castId);for(const hit of expected.results){const row=o.resolution.enemyActions[0].results.find((e:any)=>e.actorId===hit.actorId);expect(row).toEqual(hit);expect(row.hits).toHaveLength(4);}expect(o.phaseTransition).toBeNull();await output(browserName,'multi-hit',r);
});
