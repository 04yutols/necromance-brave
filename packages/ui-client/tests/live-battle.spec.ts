import {test,expect,type Page} from '@playwright/test';
import {createGameSave,GameRuntime,CombatSession,CombatPresentationJournal} from '@necromance/core-runtime';
import {SeededPRNG} from '@necromance/cardinal-engine';
import {fileURLToPath} from 'node:url';
import {battleActorAsset,battleEnemyAsset,battleVisualPolicy} from '../src/renderer/BattleVisualPolicy.js';

function fixture(axe=false,unsupported=false){
 const g=new GameRuntime(createGameSave(76544));if(axe){const weapon=g.market.stock.find(w=>w.weaponType==='AXE_2H'&&w.rarity==='COMMON')!;g.save.inventory.playerWallet.col=weapon.price;g.purchase(weapon);g.equip(g.save.inventory.playerWeaponArsenal.find(w=>w.weaponType==='AXE_2H')!.id);}
 g.save.run.activeSpotId='SPOT_02_FIELD';g.combat=new CombatSession(g.party,g.ecosystem.monsters[unsupported?1:0],0,new SeededPRNG(76544),g.events);g.combat.legacySkills=axe;g.combat.party.forEach((a,n)=>a.waitCount=n?1000:0);g.combat.enemy.waitCount=200;return g;
}
async function install(page:Page,g:GameRuntime,ready='true'){
 await g.persist();await page.goto('/');await page.evaluate(async save=>{const db=await new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});try{await new Promise<void>((resolve,reject)=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save');s.put(save,'current');s.delete('local-meta');s.delete('local-backups');t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);});}finally{db.close();}},g.save);await page.reload();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready',ready);
}
async function saved(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});try{return await new Promise<any>(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});}finally{db.close();}});}

test('real CTB damage is presented on contact, commands remain fixed and the operation settles once',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));const g=fixture();await install(page,g);await page.setViewportSize({width:390,height:844});const before=await saved(page),hp=await page.locator('[data-enemy-hp]').textContent();
 await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-playing','true');await expect(page.getByRole('main')).toHaveAttribute('aria-busy','true');await expect(page.locator('[data-action="act"][data-value="NORMAL"]')).toBeDisabled();
 await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-visual-phase','HIT');expect(await page.locator('[data-enemy-hp]').textContent()).not.toBe(hp);await page.locator('#app-viewport').screenshot({path:fileURLToPath(new URL('../../../docs/verification/live-battle-hit.png',import.meta.url))});
 await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const after=await saved(page);expect(after.run.combatSnapshot.actions).toBe(before.run.combatSnapshot.actions+1);expect(after.run.combatSnapshot.enemy.hp).toBeLessThan(before.run.combatSnapshot.enemy.hp);await expect(page.locator('[data-enemy-hp]')).toHaveText(`${after.run.combatSnapshot.enemy.hp} / ${after.run.combatSnapshot.enemy.maxHp}`);
 expect(await page.locator('[data-battle-scene]').getAttribute('data-presentation-error')).toBeNull();await page.reload();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(after));await expect(page.locator('[data-battle-scene]')).not.toHaveAttribute('data-playing','true');expect(errors).toEqual([]);
});

test('a killing hit finishes visually before victory and skip never duplicates the saved outcome',async({page})=>{
 const g=fixture();g.combat!.enemy.hp=1;await install(page,g);await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-playing','true');await page.getByRole('button',{name:'演出を省略',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await expect(page.locator('[data-battle-scene]')).toHaveCount(0);const once=await saved(page);expect(once.run.combatSnapshot).toBeUndefined();await page.reload();expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(once));
});

test('heavy weapon playback fits short and tall mobile viewports and respects reduced motion',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await install(page,fixture(true));
 for(const viewport of [{width:320,height:568},{width:390,height:844}]){await page.setViewportSize(viewport);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);for(const cls of ['NORMAL','PARRY'])await expect(page.locator(`#zone-console [data-value="${cls}"]`)).toBeInViewport({ratio:1});}
 await page.locator('[data-action="act"][data-value="HEAVY"]').click();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-visual-phase','HIT');await page.locator('#app-viewport').screenshot({path:fileURLToPath(new URL('../../../docs/verification/live-battle-heavy.png',import.meta.url))});await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');expect(errors).toEqual([]);
 await page.emulateMedia({reducedMotion:'reduce'});await page.reload();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');await expect(page.getByLabel('戦闘演出の速度')).toHaveValue('SKIP');await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await expect(page.locator('[data-battle-scene]')).not.toHaveAttribute('data-playing','true');
});

test('unprepared art uses the actual weapon and species; neutral skills do not gain false elements',async({page})=>{
 const g=fixture(false,true),j=new CombatPresentationJournal(g.events),view=j.read(g.combat!);expect(battleEnemyAsset(view)).toBeUndefined();expect(battleActorAsset(view.party.find(a=>a.role==='DPS')!)).toBeUndefined();const event={kind:'ATTACK' as const,actorId:view.party[0].id,targetId:view.enemy.id,damage:1,hits:1,weight:'LIGHT' as const,skillId:'SK_SW1_01',after:view};expect(battleVisualPolicy(view,event,g.combat!.skillRulesetVersion).elemental).toBe(false);j.dispose();
 await install(page,g);await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');
});

test('battle artwork reloads offline without replaying saved combat history',async({page,context})=>{
 await install(page,fixture());await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});const before=await saved(page);await context.setOffline(true);await page.reload();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(before));
});

test.describe('missing battle artwork',()=>{
 test.use({serviceWorkers:'block'});
 test('unavailable materials keep the original artwork and never block a real command',async({page})=>{
  await page.route('**/pixel-studio/catalog.json',route=>route.abort());await install(page,fixture(),'fallback');await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');expect((await saved(page)).run.combatSnapshot.actions).toBe(1);
 });
});

test('hiding the page flushes visual playback without repeating domain actions',async({page})=>{
 await install(page,fixture());await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-playing','true');const once=await saved(page);await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(once));
});
