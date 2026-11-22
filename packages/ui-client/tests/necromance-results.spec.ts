import {test,expect} from '@playwright/test';
import { battleCommandSelector, routeCommitSelector } from './cycle-test-driver.js';
import type {Page,TestInfo} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {canonicalJson,sha256} from '@necromance/cardinal-engine';
import {decodeNecromanceSave,NECROMANCE_DATABASE,projectNecromanceResults} from '@necromance/core-runtime';
import {chooseOpeningAuditInput} from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
const fixturePath='docs/design/necromance-reframe/evidence/game-cycle-review-2026-11-12/preparation-fixtures-02/equipment-loot-base.json';
async function stored(page:Page){
  return decodeNecromanceSave(await page.evaluate(database=>new Promise<string>((resolve,reject)=>{
    const r=indexedDB.open(database,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');
      tx.oncomplete=()=>{db.close();resolve(q.result.current);};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
  }),NECROMANCE_DATABASE));
}
async function click(page:Page,selector:string){const before=await stored(page);await page.locator(selector).click();
  await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(before.revision);return stored(page);}
const route=async(page:Page,id:string)=>click(page,await routeCommitSelector(page,id));
const category=(page:Page)=>page.getByRole('combobox',{name:'準備のカテゴリ',exact:true});
async function start(page:Page,width=390,height=844){
  await page.setViewportSize({width,height});await page.addInitScript(()=>{const get=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return get(a);};});
  await page.goto('/necromance-opening.html');await page.locator('[data-start]').click();await page.locator('nav [data-tab="explore"]').click();
  await route(page,'begin');await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_FIRST');
}
async function finish(page:Page,attackOnly=false){
  for(let i=0;i<60;i++){
    await expect.poll(async()=>(await stored(page)).combat!.phase).not.toBe('AUTO_PENDING');
    const s=await stored(page);if(s.combat!.phase==='SETTLED')return;
    const op=chooseOpeningAuditInput(s);if(op.kind!=='ACT_TACTICAL')throw new Error('Expected hero input');
    await click(page,await battleCommandSelector(page,attackOnly?'NRA_HERO_ATTACK':op.abilityId,op.targetId));
  }throw new Error('No settlement');
}
async function openRecord(page:Page){
  await page.locator('nav [data-tab="home"]').click();await page.locator('[data-result-open]').click();
  await expect(page.getByRole('region',{name:'冒険リザルト'})).toBeVisible();
}
async function evidence(page:Page,info:TestInfo,scope:string,data:unknown){
  await page.screenshot({path:info.outputPath('screen.png')});await writeFile(info.outputPath('proof.json'),JSON.stringify({scope,data,save:await stored(page)},null,2)+'\n');
}
for(const [width,height] of [[320,568],[390,844]]){
  test(`normal opening results persist and lead to preparation at ${width}`,async({page},info)=>{
    test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,width,height);await finish(page);
    const won=await stored(page),battle=projectNecromanceResults(won).lastBattle!;
    await expect(page.locator('.no-notice').first()).toContainText('+'+battle.col+' Col');
    await expect(page.locator('[data-choice-kind="身体の扱い"]')).toHaveCount(3);
    await expect(page.locator('.nb-frame-footer [data-primary-action]')).toBeDisabled();
    const opportunity=won.ownership.opportunities.find(o=>o.choice===null)!;await route(page,opportunity.opportunityId+'_ACQUIRE');
    const acquired=await stored(page),id=acquired.ownership.ownedIds[0];
    await page.locator('[data-battle-result] summary').click();await expect(page.locator('[data-battle-result]')).toContainText('待機中');
    await page.locator('[data-result-go="individual"]').click();expect((await stored(page)).revision).toBe(acquired.revision);
    await expect(page.locator('[data-screen="roster"]')).toContainText(acquired.actors.undeadById[id].name);
    await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_SAFE');await page.locator('nav [data-tab="prep"]').click();
    await category(page).selectOption('recovery');await click(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
    await category(page).selectOption('training');await click(page,'[data-run="train-hero"]');await click(page,'[data-run="equip-hero"]');
    await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_STREET');await route(page,'SURVEY_STREET');await route(page,'D1_GATE');await route(page,'NBO_ENCOUNTER_GUARDIAN');await finish(page);
    expect((await stored(page)).combat!.outcome).toBe('VICTORY');
    for(const investigation of ['OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE'])await route(page,investigation);
    await route(page,'return');const base=await stored(page),view=projectNecromanceResults(base),journey=view.journeys.at(-1)!;
    expect(journey.battles).toHaveLength(2);expect(journey.status).toBe('RETURNED');expect(journey.openingComplete).toBe(true);
    await page.screenshot({path:info.outputPath('returned.png')});await openRecord(page);
    const report=page.getByRole('region',{name:'冒険リザルト'});await expect(report).toContainText('序盤の調査：達成済み');
    await expect(report.locator('[data-result-wallet]')).toContainText('収入 +'+journey.colGained+' Col');
    await expect(report.getByRole('heading',{name:'収入と支出',exact:true})).toBeInViewport();
    await expect(report.getByRole('heading',{name:'成長',exact:true})).toBeInViewport();
    await expect(report).toContainText('勇者 Lv.1 → '+base.progression.hero.level);await expect(report).toContainText(base.actors.undeadById[id].name);
    expect((await stored(page)).revision).toBe(base.revision);
    await page.screenshot({path:info.outputPath('result-details.png')});
    await page.locator('[data-result-go="recovery"]').click();await expect(category(page)).toHaveValue('recovery');
    await click(page,'.nb-frame-footer [data-primary-action="primary-recover"]');const healed=await stored(page);
    expect(healed.inventory.wallet).toEqual(base.inventory.wallet);expect(projectNecromanceResults(healed)).toEqual(view);
    await page.reload();await openRecord(page);expect((await stored(page)).revision).toBe(healed.revision);
    await page.locator('[data-result-go="formation"]').click();await expect(page.locator('[data-screen="roster"]')).toBeVisible();
    await openRecord(page);await page.locator('[data-result-go="explore"]').click();await route(page,'D1_ENTRY');
    const next=projectNecromanceResults(await stored(page));expect(next.journeys).toHaveLength(view.journeys.length+1);expect(next.journeys.at(-1)!.colGained).toBe(0);
    expect(next.journeys.slice(0,-1)).toEqual(view.journeys);expect(errors).toEqual([]);
    await evidence(page,info,'VISIBLE_NEW_SAVE_OPENING_RESULTS_NOT_FULL_CYCLE',{journey,errors});
  });
}
for(const treatment of ['MATERIAL','PASS'] as const){
  test(`${treatment} results are historical and do not grant again on repeated inspection`,async({page},info)=>{
    test.setTimeout(60000);await start(page);await finish(page);const s=await stored(page),body=s.ownership.opportunities.find(o=>o.choice===null)!;
    await route(page,body.opportunityId+'_'+treatment);await route(page,'return');await openRecord(page);
    const before=await stored(page),digest=sha256(canonicalJson(before));await expect(page.getByRole('region',{name:'冒険リザルト'})).toContainText(treatment==='MATERIAL'?'素材採取済み':'見送り済み');
    await expect(page.locator('[data-result-opening]')).toContainText('未達');
    for(let i=0;i<2;i++){await page.locator('nav [data-tab="home"]').click();await page.locator('[data-result-open]').click();}
    expect(sha256(canonicalJson(await stored(page)))).toBe(digest);await page.reload();await openRecord(page);
    expect(sha256(canonicalJson(await stored(page)))).toBe(digest);
    await evidence(page,info,'VISIBLE_NEW_SAVE_BODY_CHOICE_RESULTS',{treatment,digest});
  });
}
test('defeat records failure and no victory reward while keeping recovery accessible',async({page},info)=>{
  await start(page);await finish(page,true);const down=await stored(page);expect(down.combat!.outcome).toBe('DEFEAT');await openRecord(page);
  const j=projectNecromanceResults(down).journeys.at(-1)!;expect(j.status).toBe('DEFEAT');expect(j.colGained).toBe(0);expect(j.battles[0].grants).toEqual([]);
  await expect(page.getByRole('region',{name:'冒険リザルト'})).toContainText('最後の戦闘は敗北');
  await expect(page.getByRole('region',{name:'冒険リザルト'})).toContainText('成長の付与はありません');
  await page.locator('[data-result-go="recovery"]').click();await expect(category(page)).toHaveValue('recovery');
  expect((await stored(page)).revision).toBe(down.revision);await evidence(page,info,'VISIBLE_NEW_SAVE_DEFEAT_RESULTS',{journey:j});
});
test('isolated equipment replay shows the committed drop and real comparison without field equipment actions',async({page},info)=>{
  const raw=await readFile(new URL('../../../'+fixturePath,import.meta.url),'utf8');const saved=decodeNecromanceSave(raw);
  await page.goto('/necromance-opening.html');await expect(page.locator('[data-start]')).toBeVisible();
  await page.evaluate(({database,current})=>new Promise<void>((resolve,reject)=>{
    const r=indexedDB.open(database,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readwrite');
      tx.objectStore('save').put({current,generation:1,backups:[],archives:[]},'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
  }),{database:NECROMANCE_DATABASE,current:canonicalJson(saved)});
  await page.reload();await openRecord(page);const projection=projectNecromanceResults(saved),drop=projection.lastBattle!.drops[0].item;
  const panel=page.locator('[data-result-drop="'+drop.id+'"]');await panel.locator('summary').click();
  await expect(panel).toContainText(drop.name);await expect(panel).toContainText('獲得済み');await expect(panel.getByRole('table')).toContainText(String(drop.stats.patk));
  await expect(panel.locator('[data-comp-action]')).toHaveCount(0);expect((await stored(page)).revision).toBe(saved.revision);
  await page.screenshot({path:info.outputPath('equipment-comparison.png')});await panel.locator('[data-result-go="equipment"]').click();await expect(category(page)).toHaveValue('equipment');
  expect((await stored(page)).inventory.equipment).toEqual(saved.inventory.equipment);
  await evidence(page,info,'ISOLATED_EXISTING_NORMAL_RUNTIME_REPLAY_NOT_VISIBLE_ROUTE_TO_EQUIPMENT',{fixturePath,sha256:sha256(raw),dropId:drop.id});
});
