import {expect} from '@playwright/test';
import type {Page,TestInfo} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {createNecromanceGame,decodeNecromanceSave,encodeNecromanceSave,NECROMANCE_DATABASE} from '@necromance/core-runtime';
import {NECROMANCE_OPENING_CYCLE_VERSION} from '@necromance/cardinal-engine';
import type {NecromanceSave,StoredNecromance} from '@necromance/core-runtime';
import {chooseOpeningAuditInput} from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
/** Open the fixed exploration disclosure only when the desired detail is hidden. */
export async function revealDistrictDetails(page: Page) {
  const details = page.locator('[data-district-more]');
  if (await details.count() && await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
}
export async function closeDistrictDetails(page: Page) {
  const details = page.locator('[data-district-more][open]');
  if (await details.count()) await details.locator(':scope > summary').click();
}
export const tab=(p:Page,id:string)=>p.locator('nav [data-tab="'+id+'"]');
export const run=(p:Page,id:string)=>p.locator('[data-run="'+id+'"]');
export const select=(p:Page,name:string)=>p.getByRole('combobox',{name,exact:true});
export async function record(page:Page):Promise<StoredNecromance>{return page.evaluate(database=>new Promise<StoredNecromance>((resolve,reject)=>{
 const r=indexedDB.open(database,1);r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');tx.oncomplete=()=>{db.close();resolve(q.result);};tx.onerror=()=>reject(tx.error);};
}),NECROMANCE_DATABASE);}
export const raw=async(p:Page)=>(await record(p)).current!;
/** Fast UI polling. Codec replay is still required for every recorded checkpoint. */
export const state=async(p:Page)=>JSON.parse(await raw(p)) as NecromanceSave;
export async function dismissIntroIfPresent(p:Page){const introSkip=p.locator('[data-intro-skip]');await expect(introSkip.or(tab(p,'home'))).toBeVisible();if(await introSkip.isVisible()){await introSkip.click();await expect(tab(p,'home')).toBeVisible();}}
/** Gameplay suites skip observed dialogue through the same control as the player. */
export async function skipObservedFilms(p:Page){
  await p.addLocatorHandler(p.locator('dialog.nb-film [data-skip]'), async button => {
    while (await button.isVisible()) await button.click();
  });
}
export async function start(p:Page,seed=42,watchFilms=false){
  if (!watchFilms) await skipObservedFilms(p);
  await p.addInitScript(seed=>{const get=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=seed;return a;}return get(a);};},seed);await p.goto('/necromance-opening.html');await p.locator('[data-start]').click();await dismissIntroIfPresent(p);await expect(tab(p,'home')).toBeVisible();}
export async function resumeLegacyOpening(p:Page,seed=42,worldId='LEGACY_OPENING_BROWSER') {
  await expect(p.locator('[data-start]')).toBeVisible();
  const current = encodeNecromanceSave(createNecromanceGame({worldId,seed,rulesetVersion:NECROMANCE_OPENING_CYCLE_VERSION}));
  await restoreRecord(p,{current,generation:1,backups:[],archives:[]});
  await p.evaluate(() => sessionStorage.setItem('necromance-dev-legacy-campaign', '1'));
  await p.reload();
  await expect(tab(p,'home')).toBeVisible();
}
export async function startLegacyOpening(p:Page,seed=42,worldId='LEGACY_OPENING_BROWSER') {
  await p.goto('/necromance-opening.html?legacyCampaign=1');
  await resumeLegacyOpening(p,seed,worldId);
}
export async function commit(p:Page,selector:string){const before=await state(p);await p.locator(selector).click();await expect.poll(async()=>(await state(p)).revision).toBeGreaterThan(before.revision);return state(p);}
export const mapDeparture = '[data-primary-action="depart-map"]';
export async function openMapRegion(page: Page, continuation = false) {
  const regions = page.locator('[data-map-level="world"] [data-map-region]');
  if (await regions.count()) await (continuation ? regions.last() : regions.first()).click();
  if (await page.locator('[data-map-areas]').count()) await page.locator('[data-map-areas]').click();
}
export async function routeCommitSelector(page: Page, id: string) {
  if (id.startsWith('board-') || id === 'return') await closeDistrictDetails(page);
  await openMapRegion(page, id === 'campaign-enter' || id === 'campaign-update');
  if (id === 'begin') {
    await page.locator('[data-map-area-intro]').click();
    await page.locator('[data-map-confirm]').click();
    return '[data-primary-action="begin"]';
  }
  if (id === 'return' || id === 'campaign-return') {
    await page.locator(`[data-route-detail="${id}"]`).click();
    return `[data-confirm-route="${id}"]`;
  }
  const boardAliases: Record<string,string> = { NBO_ENCOUNTER_FIRST:'board-wolf', NBO_ENCOUNTER_WOLF_REVISIT:'board-wolf', D1_SAFE:'board-refuge' };
  const routeId = boardAliases[id] && await page.locator('[data-exploration-mode="district-board"]').count() ? boardAliases[id] : id;
  const selector = `[data-route-choice="${routeId}"]`;
  const target = page.locator(selector);
  if (await target.getAttribute('data-district-tile')) {
    await target.click();
    return `[data-district-confirm="${routeId}"]`;
  }
  if (await target.getAttribute('data-map-destination')) {
    await target.click();
    await page.locator('[data-map-confirm]').click();
    return mapDeparture;
  }
  return selector;
}
export const route = async (page: Page, id: string) => commit(page, await routeCommitSelector(page, id));
export async function battleCommandSelector(page: Page, id: string, targetId: string) {
  const command = `[data-command="${id}"]`;
  if (await page.locator(command).count()) {
    await expect(page.locator(command)).toBeVisible();
    return command;
  }
  const picker = page.locator(`[data-battle-target-skill="${id}"]`);
  if (await picker.count()) {
    await picker.click();
    const targetCard = page.locator(`[data-battle-choose-target="${targetId}"]`);
    if (await targetCard.count()) await targetCard.click();
    else await select(page,'技の対象').selectOption(targetId);
    return command;
  }
  if (await page.locator('[data-battle-skill-back]').count()) {
    await page.locator('[data-battle-skill-back]').click();
  }
  const selectSkill = page.locator(`[data-battle-select-skill="${id}"]`);
  if (!await selectSkill.count()) {
    if (await page.locator('[data-battle-close]').count()) {
      await page.locator('[data-battle-close]').click();
      if (await page.locator(command).count()) {
        await expect(page.locator(command)).toBeVisible();
        return command;
      }
    }
    await page.locator('[data-battle-panel="skills"]').click();
  }
  if (await selectSkill.getAttribute('data-command') === id) return command;
  await selectSkill.click();
  const immediate = `[data-battle-choose-target="${targetId}"][data-command]`;
  if (await page.locator(immediate).count()) return immediate;
  const targetCard = page.locator(`[data-battle-choose-target="${targetId}"]`);
  if (await targetCard.count() && await targetCard.getAttribute('aria-pressed') !== 'true') {
    await targetCard.click();
  }
  await expect(page.locator(command)).toBeVisible();
  return command;
}
export const facilityView = (page: Page) => page.locator('main[data-prep-view]');
export async function openFacility(page: Page, id: string) {
  const view = facilityView(page);
  const targetView = id === 'forge' ? 'equipment' : id === 'supply' ? 'recovery' : id;
  if (await view.count() && await view.getAttribute('data-prep-view') === targetView) {
    return;
  }
  if (id === 'loadout') {
    const loadoutLink = page.locator('[data-prep-category="loadout"]');
    if (!await loadoutLink.isVisible()) await openFacility(page, 'training');
    await loadoutLink.click();
    await expect(view).toHaveAttribute('data-prep-view', 'loadout');
    return;
  }
  await tab(page, 'home').click();
  if (targetView === 'link') await tab(page, 'roster').click();
  if (['world', 'shop'].includes(targetView)) await page.locator('[data-home-tile="supplies"]').click();
  if (['weapon', 'formation'].includes(targetView)) await page.locator('[data-hero-level]').click();
  const source = targetView === 'growth' ? '[data-hero-level]' :
    `${['world', 'shop', 'link', 'weapon', 'formation'].includes(targetView) ? '.nc-camp-tabs ' : ''}[data-prep-category="${targetView}"]`;
  await page.locator(source).click();
  await expect(view).toHaveAttribute('data-prep-view', targetView);
}
export async function category(p:Page,id:string){await tab(p,'home').click();await openFacility(p,id);}
export async function recover(p:Page){await category(p,'recovery');return commit(p,'.nb-frame-footer [data-primary-action="primary-recover"]');}
export async function finish(p:Page){for(let i=0;i<100;i++){
 await expect.poll(async()=>(await state(p)).combat!.phase).not.toBe('AUTO_PENDING');const s=await state(p);
 if(s.combat!.phase==='SETTLED'){expect(s.combat!.outcome).toBe('VICTORY');await expect(p.locator('[data-screen="explore"]')).toBeVisible();return;}
 const op=chooseOpeningAuditInput(s);if(op.kind!=='ACT_TACTICAL')throw new Error('Expected a public-state hero decision');await commit(p,await battleCommandSelector(p,op.abilityId,op.targetId));
}throw new Error('Battle did not settle within 100 hero opportunities');}
export async function first(p:Page){
  await tab(p,'explore').click();
  await openMapRegion(p);
  if (await p.locator('[data-map-area-intro]').count()) await route(p,'begin');
  await route(p,'D1_ENTRY');
  await route(p,'NBO_ENCOUNTER_FIRST');
}
export async function deployUndead(page: Page, actorId?: string, slotNum?: number) {
  if (!await page.locator('[data-s2-screen="party"], [data-s2-screen="party-swap"]').count()) {
    await tab(page, 'roster').click();
  }
  if (!await page.locator('[data-s2-screen="party-swap"]').count()) {
    if (slotNum) {
      await page.locator(`[data-roster-open-swap="${slotNum}"]`).click();
    } else {
      const emptySlot = page.locator('[data-roster-open-swap][data-slot-state="empty"]').first();
      if (await emptySlot.count()) await emptySlot.click();
      else await page.locator('[data-roster-open-swap="1"]').click();
    }
    await expect(page.locator('[data-s2-screen="party-swap"]')).toBeVisible();
  }
  const cand = actorId
    ? page.locator(`[data-swap-candidate="${actorId}"]`)
    : page.locator('[data-swap-candidate]:not([data-swap-candidate="__REMOVE__"]):not(:disabled)').first();
  if (await cand.getAttribute('aria-pressed') !== 'true') await cand.click();
  return commit(page, '[data-run="swap-commit"]');
}
export async function removeUndead(page: Page, slotNum = 1) {
  if (!await page.locator('[data-s2-screen="party"], [data-s2-screen="party-swap"]').count()) {
    await tab(page, 'roster').click();
  }
  if (!await page.locator('[data-s2-screen="party-swap"]').count()) {
    await page.locator(`[data-roster-open-swap="${slotNum}"]`).click();
    await expect(page.locator('[data-s2-screen="party-swap"]')).toBeVisible();
  }
  await page.locator('[data-swap-candidate="__REMOVE__"]').click();
  return commit(page, '[data-run="swap-commit"]');
}
export async function evidence(p:Page,info:TestInfo,scope:string,data:unknown){const saved=await raw(p);decodeNecromanceSave(saved);await writeFile(info.outputPath('proof.json'),JSON.stringify({scope,data,save:JSON.parse(saved)},null,2)+'\n');await p.screenshot({path:info.outputPath('screen.png')});}
/** Deliberate isolation/fault harness only; never use for a visible-start journey. */
export async function restoreRecord(p:Page,value:StoredNecromance){await p.evaluate(({database,value})=>new Promise<void>((resolve,reject)=>{
 const r=indexedDB.open(database,1);r.onupgradeneeded=()=>r.result.createObjectStore('save');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readwrite');tx.objectStore('save').put(value,'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};
}),{database:NECROMANCE_DATABASE,value});}
