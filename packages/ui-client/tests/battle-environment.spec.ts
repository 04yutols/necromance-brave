import {test,expect,type Page} from '@playwright/test';
import {CardinalBattleEnvironment,SeededPRNG,SPOTS} from '@necromance/cardinal-engine';
import {GameRuntime,createGameSave,CombatSession} from '@necromance/core-runtime';
import {battleFlowFixture} from '../src/BattleFlowFixture.js';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../../docs/design/battle-environment/',import.meta.url));
const digest=(body:string)=>createHash('sha256').update(body).digest('hex');
const ready=(page:Page)=>expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');

test('the hall recipe and static pixels replay after reload and export with their actual projection',async({page})=>{
 await mkdir(root,{recursive:true});await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/battle-flow-lab.html?enemy=SKEL_DRAKE');await ready(page);
 const recipe=JSON.parse((await page.locator('[data-battle-scene]').getAttribute('data-environment'))!),pixels=digest(await page.locator('canvas.live-battle-canvas').evaluate((c:HTMLCanvasElement)=>c.toDataURL()));
 expect(recipe).toEqual(CardinalBattleEnvironment.forFloor({seed:recipe.seed,floor:recipe.floor,spotId:recipe.site.spotId}));await page.reload();await ready(page);expect(digest(await page.locator('canvas.live-battle-canvas').evaluate((c:HTMLCanvasElement)=>c.toDataURL()))).toBe(pixels);
 for(const[width,height]of [[390,844],[320,568]]){await page.setViewportSize({width,height});await expect.poll(async()=>page.locator('[data-battle-scene]').evaluate(h=>JSON.parse((h as HTMLElement).dataset.environmentProjection!).height===Math.round(384*h.clientHeight/h.clientWidth))).toBe(true);await page.locator('#app-viewport').screenshot({path:`${root}large-${width}.png`});expect(JSON.parse((await page.locator('[data-battle-scene]').getAttribute('data-environment'))!)).toEqual(recipe);}
 const pending=page.waitForEvent('download');await page.locator('#flow-export').click();const body=await readFile((await(await pending).path())!,'utf8'),saved=JSON.parse(body);expect(saved.environment).toEqual(recipe);expect(saved.environmentProjection.horizon).toBeGreaterThan(0);await writeFile(`${root}REVIEW.json`,body+'\n');await writeFile(`${root}REPLAY.json`,JSON.stringify({version:recipe.version,pngDigest:pixels,generationBrief:CardinalBattleEnvironment.generationBrief()},null,2)+'\n');
});

test('ordinary live commands keep their composition and resources on the stone floor',async({page})=>{
 await mkdir(root,{recursive:true});const g=new GameRuntime(createGameSave(76544));g.save.run.activeSpotId=SPOTS[1];g.combat=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(42),g.events);g.combat.party.forEach((a,n)=>a.waitCount=n?1000:0);g.combat.enemy.waitCount=200;g.save.run.combatSnapshot=g.combat.snapshot();await page.goto('/');await page.evaluate(async save=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite');t.objectStore('save').put(save,'current');t.objectStore('save').delete('local-meta');t.objectStore('save').delete('local-backups');t.oncomplete=()=>resolve();});db.close();},g.save);await page.reload();await ready(page);
 const read=()=>page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});const s=await new Promise(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return s;});const before=await read();
 for(const[width,height]of [[390,844],[320,568]]){await page.setViewportSize({width,height});await expect.poll(async()=>Math.round((await page.locator('#app-viewport').boundingBox())!.width)).toBe(width);await page.locator('#app-viewport').screenshot({path:`${root}ordinary-${width}.png`});await expect(page.locator('#zone-console [data-value="NORMAL"]')).toBeInViewport({ratio:1});expect(JSON.parse((await page.locator('[data-battle-scene]').getAttribute('data-composition'))!).partyScale).toBeLessThanOrEqual(.88);}
 expect(await read()).toEqual(before);
});

test('real ally and enemy skills remain readable over the hall and settle the same recorded outcome',async({page})=>{
 await mkdir(root,{recursive:true});await page.goto('/battle-flow-lab.html?enemy=SKEL_PLANT');await ready(page);const environment=await page.locator('[data-battle-scene]').getAttribute('data-environment');
 await page.evaluate(()=>{(window as any).environmentFrames={};let started=false;const sample=()=>{const h=document.querySelector<HTMLElement>('[data-battle-scene]');started||=!!h?.dataset.playing;if(h?.dataset.playing&&h.dataset.visualPhase==='HIT'){const index=h.dataset.playbackIndex!,plan=JSON.parse(h.dataset.playbackPlan??'[]')[Number(index)],afterStop=plan&&Number(h.dataset.playbackTime)>=plan.impacts[0]+plan.stops[0]+60;if((index==='1'||index==='2')&&afterStop&&!(window as any).environmentFrames[index])(window as any).environmentFrames[index]=(h.querySelector('canvas') as HTMLCanvasElement).toDataURL();}if(!started||h?.dataset.playing)requestAnimationFrame(sample);};requestAnimationFrame(sample);});
 await page.locator('#flow-play').click();await expect(page.locator('#zone-stage')).toHaveAttribute('aria-busy','false');expect(await page.locator('[data-battle-scene]').getAttribute('data-presentation-error')).toBeNull();expect(await page.locator('[data-battle-scene]').getAttribute('data-environment')).toBe(environment);const f=battleFlowFixture('SKEL_PLANT');await expect(page.locator('[data-enemy-hp]')).toHaveText(`${f.batch.after.enemy.hp} / ${f.batch.after.enemy.maxHp}`);
 const frames=await page.evaluate(()=>(window as any).environmentFrames);expect(Object.keys(frames)).toEqual(['1','2']);for(const[index,body]of Object.entries(frames))await writeFile(`${root}${index==='1'?'ally':'enemy'}-skill-canvas.png`,Buffer.from((body as string).split(',')[1],'base64'));
 await page.locator('#app-viewport').screenshot({path:`${root}skill-result-390.png`});
});
