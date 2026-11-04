import {test,expect,type Page} from '@playwright/test';
import {GameRuntime,createGameSave,CombatSession} from '@necromance/core-runtime';
import {CHARACTER_WEAPONS,SeededPRNG,CardinalShieldGenerator,CardinalUniqueSkillSynthesizer,SPOTS,type WeaponCategory} from '@necromance/cardinal-engine';
import {fileURLToPath} from 'node:url';
const shot=(page:Page,name:string)=>page.locator('#app-viewport').screenshot({path:fileURLToPath(new URL(`../../../docs/design/character-loadouts/${name}.png`,import.meta.url))});
function fixture(main:WeaponCategory='SWORD_1H',sub?:'SHIELD'|'RAPIER'|'SCYTHE'){
 const g=new GameRuntime(createGameSave(76544));for(const type of CHARACTER_WEAPONS){if(g.save.inventory.playerEquippedWeapon.weaponType===type)continue;const w=g.market.stock.find(w=>w.weaponType===type&&w.rarity==='COMMON')!;g.save.inventory.playerWallet.col+=w.price;g.purchase(w);}if(main!=='SWORD_1H')g.equip(g.save.inventory.playerWeaponArsenal.find(w=>w.weaponType===main)!.id);
 if(sub){g.save.inventory.playerOffHand=sub==='SHIELD'?CardinalShieldGenerator.market(1)[0]:structuredClone(g.market.stock.find(w=>w.weaponType===sub&&w.rarity==='COMMON')!);g.save.profile.authority=CardinalUniqueSkillSynthesizer.synthesizeTier2Authority(main,sub,{STR:1000,AGI:1000,VIT:1000,DEX:1000});g.refreshEquipment();}return g;
}
async function install(page:Page,g:GameRuntime){await g.persist();await page.goto('/');await page.evaluate(async save=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite');t.objectStore('save').put(save,'current');t.objectStore('save').delete('local-meta');t.objectStore('save').delete('local-backups');t.oncomplete=()=>resolve();});db.close();},g.save);await page.reload();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');}
async function saved(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});const value=await new Promise<any>(resolve=>{const r=db.transaction('save').objectStore('save').get('current');r.onsuccess=()=>resolve(r.result);});db.close();return value;});}
async function pixelParty(page:Page){await expect.poll(()=>page.locator('.prep-member [data-portrait-kind="pixel"]').count(),{timeout:15000}).toBe(4);}

test('every real weapon preview and all four party roles use pixel characters without changing the save',async({page})=>{
 test.setTimeout(90000);const g=fixture();await install(page,g);await page.getByRole('button',{name:'編成・作戦',exact:true}).click();await pixelParty(page);const before=await saved(page);
 await page.locator('[data-prep-actor="HEAL"]').click();await expect(page.locator('.prep-profile [data-portrait-kind]')).toHaveAttribute('data-portrait-kind','pixel');await shot(page,'party-heal-390');await page.setViewportSize({width:320,height:568});await page.locator('#zone-stage').evaluate(el=>el.scrollTop=0);await shot(page,'party-heal-320');
 await page.locator('.ui-tabs [data-value="equipment"]').click();
 for(const weapon of [g.save.inventory.playerEquippedWeapon,...g.save.inventory.playerWeaponArsenal]){
  await page.locator(`[data-equipment-preview="${weapon.id}"]`).click();const portrait=page.locator('.gear-portrait [data-portrait-kind]');await expect(portrait).toHaveAttribute('data-portrait-kind','pixel');const input=JSON.parse((await portrait.locator('[data-portrait-input]').getAttribute('data-portrait-input'))!);expect(input.weapon).toBe(weapon.weaponType);expect(input.itemId).toBe(weapon.id);expect(input.subEquipment).toBe('EMPTY');expect(input.floor).toBe(weapon.floor);
  if(weapon.weaponType==='RAPIER'){await page.locator('.gear-showcase').scrollIntoViewIfNeeded();await shot(page,'rapier-320');}
  expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(before));
 }
});

test('shield and dual weapon equipment keep separate real identities in the town and preparation screens',async({page})=>{
 for(const [main,sub]of [['SWORD_1H','SHIELD'],['SWORD_1H','RAPIER'],['AXE_2H','SCYTHE']] as const){
  const g=fixture(main,sub);await install(page,g);await expect(page.locator('.town-hero-actor [data-portrait-kind]')).toHaveAttribute('data-portrait-kind','pixel',{timeout:15000});await page.getByRole('button',{name:'編成・作戦',exact:true}).click();await pixelParty(page);const before=await saved(page),portrait=page.locator('.prep-profile [data-portrait-input]'),input=JSON.parse((await portrait.getAttribute('data-portrait-input'))!);await expect(page.locator('.prep-profile [data-portrait-kind]')).toHaveAttribute('data-portrait-kind','pixel');expect(input.weapon).toBe(main);expect(input.itemId).toBe(g.save.inventory.playerEquippedWeapon.id);expect(input.subEquipment).toBe(sub);expect(input.subItemId).toBe(g.save.inventory.playerOffHand!.id);await shot(page,`offhand-${sub.toLowerCase()}-390`);expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(before));
 }
});

test('all seven main weapons and secondary loadouts remain pixel rendered during real battle commands',async({page})=>{
 test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 for(const [main,sub]of [...CHARACTER_WEAPONS.map(w=>[w,undefined] as const),['RAPIER','SHIELD'],['AXE_2H','SCYTHE']] as const){
  const g=fixture(main,sub);g.save.run.activeSpotId=SPOTS[1];g.combat=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(76544),g.events);g.combat.party.forEach((a,n)=>a.waitCount=n?1000:0);g.combat.enemy.waitCount=200;await install(page,g);await expect(page.locator('[data-battle-scene]')).toHaveAttribute('data-ready','true',{timeout:15000});const modes=JSON.parse((await page.locator('.live-battle-canvas').getAttribute('data-actor-art'))!);expect(modes).toHaveLength(4);expect(modes.every((a:any)=>a.kind==='pixel')).toBe(true);expect(modes.find((a:any)=>a.id===g.party[0].id)).toMatchObject({weapon:main,sub:sub??'EMPTY'});
  if(!sub&&['RAPIER','KATANA'].includes(main))await page.locator('#app-viewport').screenshot({path:fileURLToPath(new URL(`../../../docs/design/equipment-readability/actual-${main.toLowerCase()}-390.png`,import.meta.url))});
  if(main==='RAPIER'&&sub==='SHIELD'){
   for(const size of [{width:390,height:844},{width:390,height:760},{width:320,height:568}]){await page.setViewportSize(size);await page.waitForFunction(()=>{const c=document.querySelector<HTMLCanvasElement>('.live-battle-canvas');return c&&Math.abs(c.height/c.width-c.clientHeight/c.clientWidth)<.01;});await expect(page.locator('.battle-turns li:visible')).toHaveCount(3);await shot(page,`battle-shield-${size.width}-${size.height}`);}
   await page.setViewportSize({width:390,height:844});await page.locator('[data-battle-inspect="order"]').click();await expect(page.locator('.battle-order-full li')).toHaveCount(g.party.length+1);await page.keyboard.press('Escape');
  }const before=await saved(page);await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');expect((await saved(page)).run.combatSnapshot.actions).toBe(before.run.combatSnapshot.actions+1);expect(await page.locator('[data-battle-scene]').getAttribute('data-presentation-error')).toBeNull();
 }
 expect(errors).toEqual([]);
});

test('return report uses the actual rapier pixel character after the real town batch',async({page})=>{
 const g=fixture('RAPIER');g.startSpot(SPOTS[1]);await install(page,g);await page.getByRole('button',{name:'街へ帰還する',exact:true}).click();await expect(page.locator('[data-return-report]')).toBeVisible();await expect(page.locator('.return-hero-art [data-portrait-kind]')).toHaveAttribute('data-portrait-kind','pixel',{timeout:15000});const after=await saved(page),input=JSON.parse((await page.locator('.return-hero-art [data-portrait-input]').getAttribute('data-portrait-input'))!);expect(input.weapon).toBe('RAPIER');expect(input.itemId).toBe(after.inventory.playerEquippedWeapon.id);await shot(page,'return-rapier-390');await page.reload();await expect(page.locator('.return-hero-art [data-portrait-kind]')).toHaveAttribute('data-portrait-kind','pixel',{timeout:15000});expect(JSON.stringify(await saved(page))).toBe(JSON.stringify(after));
});
