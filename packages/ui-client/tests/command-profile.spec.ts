import {test,expect,type Page} from '@playwright/test';
import {GameRuntime,type GameSave} from '@necromance/core-runtime';
import {SPOTS} from '@necromance/cardinal-engine';
import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {localCommandProfiling} from '../src/CommandPhaseProfile.js';

const evidence=process.env.COMMAND_PROFILE_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/command-phases/preflight/',import.meta.url));
const entry='/progression-device.html',dbName='necromance-brave-progression-device-v1';
const done=async(page:Page)=>{await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');await expect.poll(()=>page.locator('[data-portrait-kind="loading"]').count()).toBe(0);};
async function saved(page:Page){return page.evaluate(async name=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open(name,1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});try{return await new Promise<GameSave>(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});}finally{db.close();}},dbName);}
const hash=(save:GameSave)=>createHash('sha256').update(JSON.stringify(save)).digest('hex');
const read=(page:Page)=>page.evaluate(()=>(window as any).__necromanceCommandProfile?.read()??null);

test('command profiling is limited to an explicit loopback progression diagnostic',()=>{
 for(const hostname of ['localhost','127.0.0.1','[::1]'])expect(localCommandProfiling({hostname,search:'?commandProfile=1'},true)).toBe(true);
 expect(localCommandProfiling({hostname:'example.com',search:'?commandProfile=1'},true)).toBe(false);
 expect(localCommandProfiling({hostname:'127.0.0.1',search:'?commandProfile=1'},false)).toBe(false);
 expect(localCommandProfiling({hostname:'127.0.0.1',search:''},true)).toBe(false);
});

test('actual first commands expose phases while preserving the complete saved result',async({browser,baseURL,browserName})=>{
 test.setTimeout(180000);
 const bootstrap=await browser.newContext({baseURL,viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'}),initialPage=await bootstrap.newPage();
 await initialPage.addInitScript(()=>{const original=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function<T extends ArrayBufferView|null>(array:T):T{if(array instanceof Uint32Array&&array.length===1){array[0]=4260564952;return array;}return original(array);};});
 await initialPage.goto(entry);await done(initialPage);await initialPage.locator('#progression-probe-continue').click();await initialPage.locator('[data-action="register"]').click();await done(initialPage);await initialPage.locator('[data-action="confirm-party"]').click();await done(initialPage);const initial=await saved(initialPage);await bootstrap.close();
 const runs:any[]=[];
 for(const diagnostic of [false,true]){
  const context=await browser.newContext({baseURL,viewport:{width:390,height:844},reducedMotion:'no-preference',serviceWorkers:'block'}),page=await context.newPage(),errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(entry);await done(page);
  await page.evaluate(async({name,save})=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open(name,1);r.onsuccess=()=>resolve(r.result);});try{await new Promise<void>((resolve,reject)=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save');s.put(save,'current');s.delete('local-meta');s.delete('local-backups');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});}finally{db.close();}}, {name:dbName,save:initial});
  await page.goto(entry+(diagnostic?'?commandProfile=1':''));await done(page);await page.locator('#progression-measurement').click();await page.locator('#progression-probe-continue').click();
  const reference=new GameRuntime(structuredClone(initial));await page.locator('#town-depart').click();await page.locator('#map-depart').click();await done(page);reference.startSpot(SPOTS[1]);
  for(let steps=0;!reference.combat&&steps<8;steps++){
   const card=reference.routeCards().find(c=>c.node.type==='NODE_01_NORMAL'&&!c.encounterKind)??reference.routeCards()[0];expect(card).toBeDefined();reference.chooseNode(card.node.lane);await page.locator(`#route-lane-${card.node.lane}`).click();await done(page);
   if(reference.save.run.pendingCamp){reference.cook('BASIC');await page.locator('[data-action="cook"][data-value="BASIC"]').click();await done(page);}
   if(reference.save.run.pendingChest){reference.resolveChest('DISARM');await page.locator('[data-action="chest"][data-value="DISARM"]').click();await done(page);}
  }
  expect(reference.combat).toBeDefined();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');
  const cpuSession=diagnostic&&browserName==='chromium'&&process.env.COMMAND_PROFILE_CPU==='1'?await context.newCDPSession(page):undefined;
  if(cpuSession){await cpuSession.send('Profiler.enable');await cpuSession.send('Profiler.setSamplingInterval',{interval:1000});await cpuSession.send('Profiler.start');}
  const checkpoints:string[]=[];
  for(let turn=0;reference.combat&&turn<2;turn++){
   const player=reference.combat.nextActor()?.role==='PLAYER';reference.advance(player?{kind:'NORMAL'}:undefined);reference.checkpoint();await page.locator(player?'#zone-console [data-value="NORMAL"]':'[data-action="wait"]').click();await done(page);
   const current=await saved(page);expect(current.run.randomState).toBe(reference.save.run.randomState);checkpoints.push(hash(current));
   if(reference.combat)await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');
  }
  const cpu=cpuSession?(await cpuSession.send('Profiler.stop')).profile:undefined;await cpuSession?.detach();
  const profile=await read(page);if(diagnostic){expect(profile.commands.every((c:any)=>c.outcome==='COMPLETED'&&!c.truncated&&!c.hidden)).toBe(true);const commands=profile.commands.filter((c:any)=>c.action==='act'||c.action==='wait');expect(commands.length).toBeGreaterThan(0);for(const command of commands){for(const phase of ['input.setup','game.handle','game.advance','game.persist','result.prepare','presentation.prepare','presentation.play','presentation.frame','presentation.cleanup','ui.render','probe.end'])expect(command.spans.some((s:any)=>s.name===phase),phase).toBe(true);expect(command.render.samples.length).toBeGreaterThan(0);expect(command.firstCallbackMs).not.toBeNull();}}else expect(profile).toBeNull();
  const final=await saved(page);await page.reload();await done(page);expect(await saved(page)).toEqual(final);expect(errors).toEqual([]);
  runs.push({diagnostic,checkpoints,finalSha256:hash(final),profile,cpu,recordedErrors:errors});await context.close();
 }
 expect(runs[1].checkpoints).toEqual(runs[0].checkpoints);expect(runs[1].finalSha256).toBe(runs[0].finalSha256);
 await mkdir(evidence,{recursive:true});await writeFile(`${evidence}/${browserName}-actual-command.json`,JSON.stringify({version:'actual-command-phase-preflight-1',scope:'DESKTOP_REAL_CLIENT_CONTROLLED_INITIAL_SAVE',sameAsPhysicalBattle50:false,completeSaveEquality:true,seed:initial.profile.masterSeed,runs},null,2)+'\n');
});

test('ordinary game ignores the local diagnostic query',async({page})=>{
 await page.goto('/?commandProfile=1');await done(page);expect(await read(page)).toBeNull();await expect(page.locator('#progression-measurement')).toHaveCount(0);
});
