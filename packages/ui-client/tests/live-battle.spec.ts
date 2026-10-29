import {test,expect,type Page} from '@playwright/test';
import {createGameSave,GameRuntime,CombatSession,CombatPresentationJournal} from '@necromance/core-runtime';
import {SeededPRNG,CardinalSwordSkillRules,CardinalMonsterAndSoulGenerator} from '@necromance/cardinal-engine';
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

test('battle and command choice fit one screen; only the learned-skill panel scrolls',async({page})=>{
 const g=fixture(),p=g.combat!.party.find(a=>a.role==='PLAYER')!,prof=Math.max(...CardinalSwordSkillRules.forWeapon(p.weaponType,g.combat!.skillRulesetVersion).map(s=>s.unlockProf));p.proficiency=prof;g.save.profile.proficiencyMap[p.weaponType]=prof;await install(page,g);
 for(const viewport of [{width:390,height:844},{width:320,height:568}]){
  await page.setViewportSize(viewport);const geometry=await page.evaluate(()=>{const stage=document.querySelector('#zone-stage')!,field=document.querySelector('[data-battle-scene]')!.getBoundingClientRect(),footer=document.querySelector('#zone-console')!.getBoundingClientRect(),cards=[...document.querySelectorAll('.actor-card')].map(el=>el.getBoundingClientRect()),panel=document.querySelector('#battle-panel-skills')!;return{outerOverflow:stage.scrollHeight-stage.clientHeight,fieldTop:field.top,fieldBottom:field.bottom,fieldHeight:field.height,footerTop:footer.top,cards:cards.map(c=>({top:c.top,bottom:c.bottom})),innerOverflow:panel.scrollHeight-panel.clientHeight};});
  expect(geometry.outerOverflow).toBeLessThanOrEqual(1);expect(geometry.fieldHeight).toBeGreaterThan(90);expect(geometry.fieldBottom).toBeLessThan(geometry.cards[0].top);expect(geometry.innerOverflow).toBeGreaterThan(0);
  for(const tab of ['剣技','道具','戦術','戦況'])await expect(page.getByRole('tab',{name:tab,exact:true})).toBeInViewport({ratio:1});for(const command of ['NORMAL','PARRY'])await expect(page.locator(`#zone-console [data-value="${command}"]`)).toBeInViewport({ratio:1});
  const before=await page.locator('[data-battle-scene]').boundingBox();await page.locator('[data-action="skill"]').last().scrollIntoViewIfNeeded();expect(await page.locator('[data-battle-scene]').boundingBox()).toEqual(before);await page.locator('#battle-panel-skills').evaluate(el=>el.scrollTop=0);
  await page.locator('#app-viewport').screenshot({path:fileURLToPath(new URL(`../../../docs/design/battle-ui/${viewport.width===320?'short':'mobile'}.png`,import.meta.url))});
 }
});

test('opening-resistance guidance also fits a short battle viewport',async({page})=>{
 const g=new GameRuntime(createGameSave(99006));g.combat=new CombatSession(g.party,CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42),g.events);g.save.run.activeSpotId='SPOT_06_LABYRINTH';await page.setViewportSize({width:320,height:568});await install(page,g);await expect(page.getByText('開幕体幹耐性 20c / 3段スイッチで突破',{exact:true})).toBeVisible();expect(await page.locator('#zone-stage').evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThanOrEqual(1);
});

test('command tabs and keyboard navigation preserve the arena and never write game progress',async({page})=>{
 await install(page,fixture());const before=await saved(page),field=await page.locator('[data-battle-scene]').boundingBox();await page.getByRole('tab',{name:'道具',exact:true}).click();await expect(page.getByRole('button',{name:'回復薬',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'解毒薬',exact:true})).toBeVisible();await page.getByRole('tab',{name:'道具',exact:true}).press('ArrowRight');await expect(page.getByRole('tab',{name:'戦術',exact:true})).toBeFocused();await expect(page.getByLabel('戦闘演出の速度')).toBeVisible();await page.getByRole('tab',{name:'戦術',exact:true}).press('End');await expect(page.getByRole('log')).toBeVisible();await page.getByRole('tab',{name:'戦況',exact:true}).press('Home');await expect(page.getByRole('tab',{name:'剣技',exact:true})).toBeFocused();expect(await page.locator('[data-battle-scene]').boundingBox()).toEqual(field);expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(before));
});

test('a stale battle tab can reach save recovery without the pinned layout clipping it',async({page,context})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await install(page,fixture());const other=await context.newPage();await other.emulateMedia({reducedMotion:'reduce'});await other.goto('/');await expect(other.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await other.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(other.getByRole('heading',{name:'別のタブで進行が更新されました',exact:true})).toBeVisible();await expect(other.locator('#zone-stage')).toHaveAttribute('data-scene','other');expect(await other.locator('#zone-stage').evaluate(el=>getComputedStyle(el).overflowY)).toBe('auto');await other.getByRole('button',{name:'最新の端末保存を読み直す',exact:true}).click();await expect(other.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true');await other.close();
});
