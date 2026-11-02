import {test,expect,type Page} from '@playwright/test';
import {createGameSave} from '@necromance/core-runtime';
import {recoveryBattleFixture as fixture,type RecoveryMode as Mode} from './fixtures/RecoveryBattleFixture.js';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const stage=process.env.RECOVERY_STAGE==='before'?'before':'after';
const root=fileURLToPath(new URL(`../../../docs/design/battle-recovery-quality/${stage}/`,import.meta.url));
const modes=['ALLY_DOWN','EVADE_WOLF','EVADE_PLANT'] as const;

async function install(page:Page,initial:ReturnType<typeof createGameSave>,speed='NORMAL'){
 await page.goto('/');await page.evaluate(async({save,speed})=>{
  const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});
  await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save');s.put(save,'current');s.delete('local-meta');s.delete('local-backups');t.oncomplete=()=>resolve();});db.close();localStorage.setItem('necromance-battle-presentation',speed);
 },{save:initial,speed});await page.reload();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');
}
async function saved(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});const save=await new Promise<any>(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return save;});}
async function state(page:Page){return page.locator('[data-battle-scene]').evaluate(h=>{const d=(h as HTMLElement).dataset;return{playing:d.playing,active:d.activeActor,pose:d.actorPose,formation:JSON.parse(d.formationTransition??'null'),anchors:JSON.parse(d.partyAnchors??'[]'),labels:JSON.parse(d.damageLabels??'[]'),protections:JSON.parse(d.numberProtectedRects??'[]'),lights:JSON.parse(d.environmentLight??'[]'),targets:document.querySelectorAll('[data-incoming-state]').length};});}
async function clean(page:Page){const end=await state(page);expect(end.playing).toBeUndefined();expect(end.active).toBeUndefined();expect(end.pose).toBeUndefined();expect(end.formation).toBeNull();expect(end.labels).toEqual([]);expect(end.lights).toEqual([]);expect(end.targets).toBe(0);return end;}
const overlaps=(a:number[],b:number[])=>a[0]<b[0]+b[2]&&a[0]+a[2]>b[0]&&a[1]<b[1]+b[3]&&a[1]+a[3]>b[1];

for(const mode of modes)for(const[width,height]of [[390,844],[320,568]])test(`${mode}-${width} follows actual outcomes through recovery`,async({page})=>{
 test.setTimeout(60000);await mkdir(root,{recursive:true});await page.setViewportSize({width,height});const f=fixture(mode),name=`${mode.toLowerCase()}-${width}`,errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await install(page,f.initial);
 if(mode==='ALLY_DOWN'){expect(f.batch.after.party.find(a=>a.role==='TANK')).toMatchObject({hp:0,front:false});expect(f.batch.after.party.find(a=>a.role==='DPS')!.front).toBe(true);}
 else expect(f.batch.events.every(e=>e.enemyAction?.results.every(r=>r.evaded&&!r.hits.length))).toBe(true);
 const home=await state(page);await page.locator('#app-viewport').screenshot({path:`${root}${name}-ready.png`});
 await page.evaluate(()=>{const w=window as any;w.recoveryFrames=[];w.recoveryMotion=[];w.recoveryContact=null;w.recoveryLive=true;let last=-100;const sample=()=>{const h=document.querySelector<HTMLElement>('[data-battle-scene]');if(h){const d=h.dataset,frame={playing:d.playing,index:Number(d.playbackIndex),time:Number(d.playbackTime),phase:d.visualPhase,stage:d.playbackStage,formation:JSON.parse(d.formationTransition??'null'),anchors:JSON.parse(d.partyAnchors??'[]'),labels:JSON.parse(d.damageLabels??'[]'),protections:JSON.parse(d.numberProtectedRects??'[]'),lights:JSON.parse(d.environmentLight??'[]'),feedback:document.querySelector('[data-command-phase]')?.textContent,targets:document.querySelectorAll('[data-incoming-state]').length};w.recoveryFrames.push(frame);if(d.playing&&d.visualPhase==='HIT'&&!w.recoveryContact)w.recoveryContact=h.querySelector<HTMLCanvasElement>('canvas')!.toDataURL();if(d.playing&&frame.formation?.reason==='AUTO'&&performance.now()-last>=40){last=performance.now();w.recoveryMotion.push(h.querySelector<HTMLCanvasElement>('canvas')!.toDataURL());}}if(w.recoveryLive)requestAnimationFrame(sample);};requestAnimationFrame(sample);});
 await page.locator('[data-action="wait"]').click();await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','true');await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');const end=await clean(page),actual=await saved(page),capture=await page.evaluate(()=>{const w=window as any;w.recoveryLive=false;return{frames:w.recoveryFrames,contact:w.recoveryContact,motion:w.recoveryMotion};});expect(actual.run.combatSnapshot).toEqual(f.expected);expect(errors).toEqual([]);expect(capture.contact).toBeTruthy();
 if(stage==='after'){
  for(const frame of capture.frames)for(const label of frame.labels)expect(frame.protections.some((r:number[])=>overlaps(label,r))).toBe(false);
  if(mode==='ALLY_DOWN'){const frames=capture.frames.filter((r:any)=>r.formation?.reason==='AUTO');expect(frames.length).toBeGreaterThan(2);expect(frames.some((r:any)=>r.formation.progress>0&&r.formation.progress<1)).toBe(true);for(const frame of frames){expect(frame.labels).toEqual([]);expect(frame.lights).toEqual([]);expect(frame.targets).toBe(0);}}
  else{const target=f.batch.events[0].targetId,origin=home.anchors.find((a:any)=>a.id===target).point;for(const frame of capture.frames.filter((r:any)=>r.playing)){expect(frame.anchors.find((a:any)=>a.id===target).point).toEqual(origin);expect(frame.feedback).not.toMatch(/命中/);}expect(capture.frames.some((r:any)=>r.feedback?.includes('回避'))).toBe(true);}
 }
 await writeFile(`${root}${name}-contact.png`,Buffer.from(capture.contact.split(',')[1],'base64'));await page.locator('#app-viewport').screenshot({path:`${root}${name}-settled.png`});
 if(capture.motion.length){await mkdir(`${root}${name}-motion`,{recursive:true});for(const[n,png]of capture.motion.entries())await writeFile(`${root}${name}-motion/${String(n).padStart(3,'0')}.png`,Buffer.from((png as string).split(',')[1],'base64'));}
 await writeFile(`${root}${name}.json`,JSON.stringify({mode,width,height,...f,home,end,frames:capture.frames,finalSave:actual},null,2)+'\n');
});

for(const speed of ['FAST','SKIP'])test(`automatic formation ${speed} keeps actual state and clears presentation`,async({page})=>{
 await mkdir(root,{recursive:true});const f=fixture('ALLY_DOWN');await install(page,f.initial,speed);await page.locator('[data-action="wait"]').click();await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');const end=await clean(page),actual=await saved(page);expect(actual.run.combatSnapshot).toEqual(f.expected);await writeFile(`${root}ally-down-${speed.toLowerCase()}.json`,JSON.stringify({speed,expected:f.expected,end,finalSave:actual},null,2)+'\n');
});

for(const mode of ['ALLY_DOWN','EVADE_WOLF'] as const)for(const route of ['RELOAD','LEAVE','HIDDEN'] as const)test(`${mode} ${route} restores saved outcome without replay`,async({page})=>{
 test.setTimeout(60000);await mkdir(root,{recursive:true});const f=fixture(mode);await install(page,f.initial);await page.locator('[data-action="wait"]').click();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-playing','true');const once=await saved(page);expect(once.run.combatSnapshot).toEqual(f.expected);
 if(route==='RELOAD')await page.reload();else if(route==='LEAVE'){await page.goto('/pixel-lab.html');await page.goto('/');}else{await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');await clean(page);await page.evaluate(()=>{delete (document as any).hidden;document.dispatchEvent(new Event('visibilitychange'));});}
 await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');const end=await clean(page),actual=await saved(page);expect(actual).toEqual(once);await writeFile(`${root}${mode.toLowerCase()}-${route.toLowerCase()}.json`,JSON.stringify({mode,route,expected:f.expected,end,finalSave:actual},null,2)+'\n');
});

for(const route of ['SKIP','HIDDEN'] as const)test(`${route} during automatic settlement clears movement without new actions`,async({page})=>{
 test.skip(stage==='before','Automatic settlement is part of the new renderer');await mkdir(root,{recursive:true});const f=fixture('ALLY_DOWN');await install(page,f.initial);await page.locator('[data-action="wait"]').click();
 await page.waitForFunction(()=>{const raw=document.querySelector<HTMLElement>('[data-battle-scene]')?.dataset.formationTransition;return raw&&JSON.parse(raw).reason==='AUTO';});const once=await saved(page);
 if(route==='SKIP')await page.getByRole('button',{name:'演出を省略',exact:true}).click();else await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
 await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');const end=await clean(page),actual=await saved(page);expect(actual).toEqual(once);expect(actual.run.combatSnapshot).toEqual(f.expected);await writeFile(`${root}settlement-${route.toLowerCase()}.json`,JSON.stringify({route,end,expected:f.expected,finalSave:actual},null,2)+'\n');
});

test('recovery comparison fits mobile viewports and loads all evidence and movement frames',async({page})=>{
 test.skip(stage==='before','Comparison requires both versions');await page.goto(new URL('../../../docs/design/battle-recovery-quality/preview.html',import.meta.url).href);
 for(const [width,height]of [[320,568],[390,844],[1280,1000]]){await page.setViewportSize({width,height});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
 for(const width of ['320','390']){await page.locator('#size').selectOption(width);for(const mode of modes){await page.locator('#mode').selectOption(mode.toLowerCase());for(const phase of ['ready','contact','settled']){await page.locator('#phase').selectOption(phase);await expect.poll(()=>page.locator('.pair img').evaluateAll(images=>images.every(i=>(i as HTMLImageElement).complete&&(i as HTMLImageElement).naturalWidth>0))).toBe(true);}}for(let n=0;n<=6;n++){await page.locator('#frame').fill(String(n));await expect.poll(()=>page.locator('#motion').evaluate(i=>(i as HTMLImageElement).complete&&(i as HTMLImageElement).naturalWidth>0)).toBe(true);}}
 await page.getByRole('button',{name:'補充移動を再生'}).click();await expect(page.locator('#frame')).toHaveValue('6');await page.setViewportSize({width:390,height:844});await page.locator('#mode').selectOption('ally_down');await page.locator('#phase').selectOption('settled');await page.screenshot({path:`${root}comparison-page.png`,fullPage:true});
});
