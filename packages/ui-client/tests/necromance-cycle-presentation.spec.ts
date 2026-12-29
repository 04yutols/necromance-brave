import {test,expect} from '@playwright/test';
import { startLegacyOpening, routeCommitSelector, openFacility } from './cycle-test-driver.js';
import type {Page,TestInfo,Locator} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {decodeNecromanceSave,NECROMANCE_DATABASE} from '@necromance/core-runtime';
import {visibleLayout} from './visible-layout.js';

test.use({actionTimeout:15000});
const sizes=[[320,568],[390,645],[390,844],[430,932]] as const;
async function stored(page:Page){return page.evaluate(database=>new Promise<string>((resolve,reject)=>{
  const r=indexedDB.open(database,1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');tx.oncomplete=()=>{db.close();resolve(q.result.current);};tx.onerror=()=>reject(tx.error);};
}),NECROMANCE_DATABASE);}
async function start(page:Page){
  await page.addInitScript(()=>{const original=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return original(a);};});
  await startLegacyOpening(page);
}
async function enterBattle(page:Page){await page.locator('nav [data-tab="explore"]').click();
  for(const id of ['begin','D1_ENTRY','NBO_ENCOUNTER_FIRST'])await page.locator(await routeCommitSelector(page,id)).click();
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');
}
async function insideViewport(page:Page,loc:Locator){
  const box=(await loc.boundingBox())!;expect(box).toBeTruthy();const viewport=page.viewportSize()!;
  expect(box.y).toBeGreaterThanOrEqual(0);expect(box.y+box.height).toBeLessThanOrEqual(viewport.height+1);
  expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(viewport.width+1);
}
async function proof(page:Page,info:TestInfo,scope:string,data:unknown){await writeFile(info.outputPath('proof.json'),JSON.stringify({scope,data,save:decodeNecromanceSave(await stored(page))},null,2)+'\n');}
for(const [width,height] of sizes)test('one visible scene and readable cycle controls at '+width+'x'+height,async({page},info)=>{
  test.setTimeout(90000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width,height});await start(page);
  await expect(page.locator('[data-home-hero] img[data-adopted-art="hero-04"]')).toBeVisible();
  await expect(page.locator('[data-scene-theme="outpost"]')).toBeVisible();await expect(page.locator('[data-screen="home"] h1')).toHaveText('魔界縁辺の拠点');
  const home=await stored(page);await expect(page.locator('.nc-home')).not.toContainText(/黒鉄の生きた剣|魔界深度 -|第1層/);
  const header=page.locator('.nb-frame-header');
  const title=header.locator('.nb-zero-header-title');
  await expect(title).toHaveText('ネクロマンスブレイブ');
  const titleBox=(await title.boundingBox())!,headerBox=(await header.boundingBox())!;
  expect(titleBox.height).toBeLessThan(20);
  expect(titleBox.y+titleBox.height).toBeLessThanOrEqual(headerBox.y+headerBox.height+1);
  await expect(header.locator('[data-world-tick], .nb-zero-header-meta')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('home.png')});
  await openFacility(page,'recovery');await page.locator('nav [data-tab="home"]').click();expect(await stored(page)).toBe(home);
  await page.locator('nav [data-tab="explore"]').click();await page.locator(await routeCommitSelector(page,'begin')).click();await page.locator(await routeCommitSelector(page,'D1_ENTRY')).click();
  await expect(page.locator('[data-field-site="D1_ENTRY"][data-field-art="street"] .nc-field-landscape')).toBeVisible();await expect(page.locator('[data-scene-theme="ruins"]')).toHaveCount(1);await page.screenshot({path:info.outputPath('exploration.png')});
  await page.locator('[data-route-choice="NBO_ENCOUNTER_FIRST"]').click();await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');
  await expect(page.locator('[data-hero-sword-ready]')).toBeVisible();await expect(page.locator('[data-art-role="PROTAGONIST"]')).toHaveCount(1);await expect(page.locator('.nb-hero-sword')).toHaveCount(1);
  const before=await stored(page);await expect(page.locator('[data-intent]')).toHaveCount(0);await insideViewport(page,page.locator('.nc-battle-decision'));await insideViewport(page,page.locator('.nb-order'));await insideViewport(page,page.locator('.nc-battle-art'));
  for(const selector of ['[data-command="NRA_HERO_ATTACK"]','.nc-battle-actions [data-battle-panel="skills"]']){await insideViewport(page,page.locator(selector));await expect(page.locator(selector)).toBeEnabled();}
  const geometry=await page.locator('.nc-battle-art').evaluate(el=>{const box=el.getBoundingClientRect(),actors=[...el.querySelectorAll('.nb-silhouette')].map(e=>e.getBoundingClientRect());return {width:box.width,height:box.height,actorHeights:actors.map(r=>r.height),within:actors.every(r=>r.top>=box.top&&r.bottom<=box.bottom),canvasWidth:el.querySelector('canvas')!.width};});
  expect(geometry.within).toBe(true);expect(Math.min(...geometry.actorHeights)).toBeGreaterThanOrEqual(52);expect(geometry.canvasWidth).toBeGreaterThan(200);
  expect(Math.max(...geometry.actorHeights)).toBeLessThanOrEqual(geometry.height);
  expect(geometry.width).toBeGreaterThanOrEqual(width-24);
  expect(geometry.height).toBeGreaterThanOrEqual(height<=600?96:Math.round(height*.20));
  await expect(page.locator('.nc-battle-header')).toContainText('王都の入口');
  await expect(page.locator('[data-world-tick], .nb-res-pill, [data-command="retreat"]')).toHaveCount(0);
  await page.screenshot({path:info.outputPath('battle.png')});
  await page.locator('.nc-battle-actions [data-battle-panel="skills"]').click();
  await expect(page.locator('[data-skill-sheet-list]')).toBeVisible();
  await expect(page.locator('[data-battle-select-skill="NRA_BIND"] img[data-skill-icon="NRA_BIND"]')).toHaveJSProperty('naturalWidth', 128);
  await expect(page.locator('[data-battle-direct-skill="NRA_BIND"]')).toBeEnabled();
  await page.locator('[data-battle-close]').click();
  expect(await stored(page)).toBe(before);
  const accessibility=await visibleLayout(page);expect(accessibility.controlsReachable).toBeGreaterThan(5);await page.reload();expect(await stored(page)).toBe(before);expect(errors).toEqual([]);
  await proof(page,info,'VISIBLE_NEW_SAVE_SCENE_LAYOUT_AND_EXISTING_PIXEL_MATERIALS_NOT_HUMAN_REVIEW',{width,height,header,geometry,accessibility,errors});
});
test('reduced motion keeps the existing static pixel actor without creating a turn',async({page},info)=>{
  await page.emulateMedia({reducedMotion:'reduce'});await start(page);await enterBattle(page);
  await expect(page.locator('[data-hero-sword-ready]')).toBeVisible();const before=await stored(page);
  await expect(page.locator('.nb-hero-sword')).toBeVisible();await expect(page.locator('[data-art-role="ENEMY"]')).toHaveAttribute('data-pixel-rendered','true');
  await page.locator('[data-battle-panel="status"]').click();await page.locator('[data-battle-panel="actions"]').click();expect(await stored(page)).toBe(before);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('[data-battle-panel="more"]').click();await page.locator('[data-battle-panel="media"]').click();
  await page.getByRole('combobox',{name:'動き',exact:true}).selectOption('off');await page.locator('[data-battle-panel="actions"]').click();
  await expect(page.locator('[data-motion-enabled]')).toHaveAttribute('data-motion-enabled','false');await expect(page.locator('.nb-hero-sword')).toBeVisible();
  expect(await page.locator('.nc-battle').evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0);expect(await stored(page)).toBe(before);
  await page.screenshot({path:info.outputPath('screen.png')});await proof(page,info,'REDUCED_MOTION_AND_SETTING_OFF_STATIC_PIXEL_ONLY',{sameSave:true});
});
test('unavailable optional materials retain visible vector actors and native commands',async({page},info)=>{
  await page.route('**/pixel-studio/**',r=>r.abort());await start(page);await expect(page.locator('[data-home-hero] img[data-adopted-art="hero-04"]')).toBeVisible();await enterBattle(page);
  await expect(page.locator('.nb-tableau')).not.toHaveAttribute('data-hero-sword-ready');
  const fallback=page.locator('[data-art-role="PROTAGONIST"] > svg');await expect(fallback).toHaveCSS('opacity','1');await expect(fallback).toBeVisible();
  const before=decodeNecromanceSave(await stored(page));await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
  await expect.poll(async()=>decodeNecromanceSave(await stored(page)).revision).toBeGreaterThan(before.revision);
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');await page.screenshot({path:info.outputPath('screen.png')});
  await proof(page,info,'OPTIONAL_PIXEL_MATERIAL_FAILURE_VECTOR_FALLBACK_NOT_HUMAN_REVIEW',{inputAccepted:true});
});
