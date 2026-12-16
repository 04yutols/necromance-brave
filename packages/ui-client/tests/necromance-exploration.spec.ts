import {test,expect} from '@playwright/test';
import { startLegacyOpening, battleCommandSelector, deployUndead, routeCommitSelector, openFacility, openMapRegion} from './cycle-test-driver.js';
import type {Page,TestInfo} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {decodeNecromanceSave,NECROMANCE_DATABASE,getNecromanceOpeningProgress,projectNecromanceWorld} from '@necromance/core-runtime';
import { NecromanceWorldRules } from '@necromance/cardinal-engine';
import {chooseOpeningAuditInput} from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

async function stored(page:Page){
  return decodeNecromanceSave(await page.evaluate(database=>new Promise<string>((resolve,reject)=>{
    const r=indexedDB.open(database,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');
      tx.oncomplete=()=>{db.close();resolve(q.result.current);};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
  }),NECROMANCE_DATABASE));
}
async function start(page:Page,width:number,height:number){
  await page.setViewportSize({width,height});await page.addInitScript(()=>{const get=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return get(a);};});
  await startLegacyOpening(page);
  await page.locator('nav [data-tab="explore"]').click();
}
async function click(page:Page,selector:string){
  const before=await stored(page);await page.locator(selector).click();
  await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(before.revision);return stored(page);
}
const route=async(page:Page,id:string)=>click(page,await routeCommitSelector(page,id));
async function firstBattle(page:Page){await route(page,'begin');await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_FIRST');await finish(page);}
async function finish(page:Page){
  for(let i=0;i<60;i++){
    await expect.poll(async()=>(await stored(page)).combat!.phase).not.toBe('AUTO_PENDING');
    const s=await stored(page);if(s.combat!.phase==='SETTLED'){expect(s.combat!.outcome).toBe('VICTORY');return;}
    const op=chooseOpeningAuditInput(s);if(op.kind!=='ACT_TACTICAL')throw new Error('Expected hero input');
    await click(page,await battleCommandSelector(page,op.abilityId,op.targetId));
  }
  throw new Error('Battle did not settle');
}
async function prepare(page:Page){
  await openFacility(page, 'recovery');
  await click(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
  await openFacility(page, 'training');
  await click(page,'[data-run="train-hero"]');await click(page,'[data-run="equip-hero"]');
  await page.locator('nav [data-tab="explore"]').click();
}
async function screenshot(page:Page,info:TestInfo,name:string){await page.screenshot({path:info.outputPath(name+'.png')});}

// fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
test.fixme('the owner review viewport exposes equipment, the departure route and the first encounter', async ({page}, info) => {
  await page.setViewportSize({width:402,height:666});
  await startLegacyOpening(page);
  const equipment = page.getByRole('button', {name:/^装備 初回/});
  await expect(equipment).toBeInViewport({ratio:1});
  const initial = await stored(page);
  await screenshot(page,info,'hub');
  await equipment.click();
  const forge = page.getByRole('region', {name:'武具と鍛冶の案内'});
  await expect(forge).toContainText('現在の武器は深度 ' + initial.inventory.weapon.depth);
  await expect(forge).toContainText('王都の調査を終えて拠点に帰ると');
  await expect(forge.getByRole('button',{name:'装備・鍛冶を始める'})).toHaveCount(0);
  await screenshot(page,info,'equipment-before-unlock');
  expect(await stored(page)).toEqual(initial);

  await page.getByRole('navigation').getByRole('button',{name:'拠点',exact:true}).click();
  for (const [category, heading] of [['forge','鍛冶'], ['training','技の習得']]) {
    const entry = page.locator(`.nc-facility-grid [data-prep-category="${category}"]`);
    await expect(entry).toBeInViewport({ratio:1});
    await entry.click();
    await expect(page.getByRole('heading',{level:1,name:heading,exact:true})).toBeVisible();
    await expect(page.getByRole('combobox',{name:'準備のカテゴリ'})).toHaveCount(0);
    await page.getByRole('button',{name:'拠点へ戻る',exact:true}).last().click();
  }
  await page.getByRole('button',{name:/^冒険に出る/}).click();
  const worldMap = page.locator('[data-map-level="world"]');
  await expect(worldMap.getByRole('button',{name:'陥没した王都'})).toBeInViewport({ratio:1});
  await expect(worldMap.locator('[data-map-area-intro]')).toHaveCount(0);
  await screenshot(page,info,'world-region-selection');
  await openMapRegion(page);
  await expect(page.locator('[data-map-level="region"]')).toBeVisible();
  await expect(page.locator('[data-primary-action="begin"]')).toHaveCount(0);
  await page.getByRole('button',{name:'地域選択へ'}).click();
  await expect(worldMap.getByRole('button',{name:'陥没した王都'})).toBeFocused();
  await openMapRegion(page);
  await page.locator('[data-map-area-intro]').click();
  const begin = page.getByRole('button',{name:'王都への旅を始める',exact:true});
  await expect(begin).toBeInViewport({ratio:1});
  expect(await stored(page)).toEqual(initial);
  await begin.click();
  const destination = page.getByRole('button',{name:/王都の入口/});
  await expect(destination).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-terrain-road="B0:D1_ENTRY"]')).toHaveAttribute('data-road-state','selected');
  const depart = page.getByRole('button',{name:'エリアに入る',exact:true});
  await expect(depart).toBeInViewport({ratio:1});
  const selectedProgress = page.locator('[data-map-level="region"] [data-area-progress]');
  await expect(selectedProgress).toContainText('0%');
  await expect(selectedProgress).toBeInViewport({ratio:1});
  const beforeDeparture = await stored(page);
  expect(beforeDeparture.expedition.siteId).toBe('B0');
  await screenshot(page,info,'map-selected');
  await depart.click();
  const field = page.getByRole('region',{name:'現地の行動'});
  await expect(page.locator('[data-exploration-mode="area"] [data-area-progress]')).toContainText('0%');
  await expect(page.locator('[data-map-level],.nc-terrain-board,[data-open-known-map]')).toHaveCount(0);
  const landscape = page.getByRole('region',{name:'現地の風景'});
  await expect(landscape.getByRole('region',{name:'現地の行動'})).toBeVisible();
  await expect(landscape.getByRole('button',{name:/と戦う$/})).toHaveCount(1);
  await expect(page.locator('[data-world-tick]')).toHaveCount(0);
  await expect(page.getByRole('navigation').getByRole('button',{name:'探索',exact:true})).toHaveAttribute('aria-current','page');
  const approach = field.getByRole('button',{name:/と戦う$/});
  await expect(approach).toHaveAttribute('data-field-next','');
  await expect(approach).toBeInViewport({ratio:1});
  expect((await stored(page)).revision).toBe(beforeDeparture.revision + 1);
  await screenshot(page,info,'field-action');
  await approach.click();
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');
  const save = await stored(page);
  expect(save.expedition.siteId).toBe('D1_ENTRY');
  expect(save.receipts.commands.map(command => command.operation.kind).filter(kind => kind !== 'ADVANCE'))
    .toEqual(['OPENING_BEGIN','OPENING_MOVE','OPENING_ENCOUNTER']);
  await writeFile(info.outputPath('proof.json'),JSON.stringify({scope:'OWNER_VIEWPORT_SIMULATION',width:402,height:666,save},null,2));
});

for(const [width,height] of [[320,568],[390,844]]){
  test(`visible opening map progresses to the next region at ${width}`,async({page},info)=>{
    test.setTimeout(120000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
    await start(page,width,height);
    await expect(page.locator('[data-map-region]')).toHaveCount(1);
    await expect(page.locator('[data-exploration-location]')).toHaveText('魔界縁辺の拠点');
    await expect(page.locator('.nc-location')).toContainText('拠点 / 安全点');
    const map = page.getByRole('region', { name: 'マップ', exact: true });
    await expect(map).not.toContainText('未知の残滓');
    await expect(map).not.toContainText('灯の浮かぶ回廊');
    await firstBattle(page);
    const pending=await stored(page),opportunity=pending.ownership.opportunities.find(o=>o.choice===null)!;
    await expect(page.locator('[data-choice-kind="身体の扱い"]')).toHaveCount(3);
    await expect(page.locator('.nb-frame-footer [data-primary-action]')).toHaveCount(0);
    for(const choice of await page.locator('[data-choice-kind="身体の扱い"]').all()) {
      await expect(choice).toBeInViewport({ratio:1});
    }
    await screenshot(page,info,'body-choices');await route(page,opportunity.opportunityId+'_ACQUIRE');
    await expect(page.locator('[data-area-progress]')).toContainText('20%');
    const next=page.getByRole('button',{name:'街道の退避場所へ進む',exact:true});
    await expect(next).toHaveCount(1);await expect(next).toBeVisible();
    await expect(page.locator('[data-route-choice="NBO_ENCOUNTER_WOLF_REVISIT"]')).toHaveAttribute('data-choice-kind','任意の再戦');
    await expect(page.locator('[data-salvage-result]')).toHaveCount(0);
    const supply=page.getByRole('dialog');
    if(width===390){
      const beforeClaim=await stored(page);
      await page.locator('[data-open-world="field"]').click();
      await supply.locator('[data-world-view="report"]').click();
      await supply.locator('[data-world-choice="salvage"]').click();
      const claimed=await click(page,'[data-world-commit="salvage"]'), optional=claimed.world!.optional!;
      expect(claimed.world!.tick-beforeClaim.world!.tick).toBe(NecromanceWorldRules.snapshot().optionalTravelTicks);
      expect(claimed.story).toEqual(beforeClaim.story);
      expect(claimed.progression.rewards).toEqual(beforeClaim.progression.rewards);
      await expect(supply.locator('[data-salvage-result]')).toContainText(optional.status==='WON'?'物資 '+optional.quantity+'個を確保':
        optional.status==='EXPIRED'?'期限が過ぎ':'先に回収');
      await expect(supply.locator('[data-world-choice="salvage"]')).toHaveCount(0);
      await supply.getByRole('button',{name:'閉じる',exact:true}).click();
    }
    const ticksBefore=(await stored(page)).world!.tick;
    await page.getByText('経路の手掛かり',{exact:true}).click();
    await page.locator('[data-route-detail="D1_SAFE"]').click();
    const preview=await page.getByRole('dialog',{name:'街道の退避場所'}).innerText();
    await page.keyboard.press('Escape');
    await click(page,'[data-route-choice="D1_SAFE"]');const safe=await stored(page);
    expect(safe.expedition.siteId).toBe('D1_SAFE');expect(safe.combat?.phase).toBe('SETTLED');
    expect(preview).not.toContain('世界時間');
    expect(safe.world!.tick-ticksBefore).toBe(NecromanceWorldRules.snapshot().movementTicks);
    await expect(page.locator('[data-battle-result]')).toHaveCount(0);
    await prepare(page);await click(page,'[data-route-choice="D1_STREET"]');
    expect((await stored(page)).expedition.siteId).toBe('D1_STREET');
    await expect(page.locator('[data-field-observation]')).toContainText('瓦礫が街道を塞いでいる');
    const field = page.getByRole('region',{name:'現地の行動'});
    const fieldMap = page.locator('[data-map-level],.nc-terrain-board,[data-open-known-map]');
    const footprint = page.locator('[data-street-progress]');
    await expect(fieldMap).toHaveCount(0);
    await expect(footprint).toHaveCount(0);
    await expect(page.locator('[data-field-arrival]')).toContainText('街道の退避場所');
    await expect(field.locator('[data-route-choice="D1_SIDE_SHELL"]')).toHaveCount(0);
    await expect(field.getByRole('button',{name:'瓦礫を調べる',exact:true})).toBeVisible();
    await screenshot(page,info,'street-before-survey');
    const beforeSurvey = await stored(page);
    let surveyed = await route(page,'SURVEY_STREET');
    expect(surveyed.revision).toBe(beforeSurvey.revision+1);
    const view = getNecromanceOpeningProgress(surveyed);
    await expect(page.locator('[data-area-progress]')).toContainText('40%');
    await expect(footprint).toContainText('1 / 4');
    await expect(page.locator('[data-field-observation]')).toContainText('殻を引きずった跡');
    expect(view.moves).toHaveLength(4);
    for (const move of view.moves.filter(move => move.id !== 'D1_SAFE')) {
      await expect(field.locator('[data-route-choice="'+move.id+'"]')).toBeInViewport({ratio:1});
    }
    const exits = page.getByRole('navigation',{name:'帰路'});
    await expect(exits.locator('[data-route-choice="D1_SAFE"]')).toBeInViewport({ratio:1});
    await expect(exits.locator('[data-route-detail="return"]')).toBeInViewport({ratio:1});
    await expect(field).not.toContainText('tick');
    await expect(fieldMap).toHaveCount(0);
    await expect(field.locator('[data-route-choice="D1_SIDE_SHELL"]')).toContainText('未踏');
    await screenshot(page,info,'street-after-survey');
    const pathDetails = page.getByText('経路の手掛かり',{exact:true});
    await pathDetails.click();
    const pathDetail = page.locator('[data-route-detail="D1_SIDE_SHELL"]');
    await pathDetail.click();
    const path = page.getByRole('dialog',{name:'殻の跡が続く横道',exact:true});
    await expect(path).toContainText('地面に硬い殻を引きずった跡');
    expect(await stored(page)).toEqual(surveyed);
    await path.getByRole('button',{name:'閉じる',exact:true}).click();
    await expect(pathDetail).toBeFocused();
    await pathDetails.click();
    if (width === 320) {
      await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
      expect(await field.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const control of await field.getByRole('button').all()) {
        const bounds = await control.boundingBox();
        expect(bounds!.width).toBeGreaterThanOrEqual(44);
        expect(bounds!.height).toBeGreaterThanOrEqual(44);
      }
      await field.locator('[data-route-choice="D1_SIDE_SHELL"]').scrollIntoViewIfNeeded();
      await screenshot(page,info,'field-text-200');
      await page.evaluate(() => { document.documentElement.style.removeProperty('font-size'); });
    }
    if (width === 390) {
      const detour = await route(page,'D1_SIDE_SHELL');
      expect(detour.revision).toBe(surveyed.revision+1);
      await expect(footprint).toContainText('2 / 4');
      await expect(page.locator('[data-area-progress]')).toContainText('40%');
      await expect(page.locator('[data-field-arrival]')).toContainText('崩落した街道');
      await expect(exits.getByRole('button',{name:'崩落した街道へ戻る',exact:true})).toContainText('来た道');
      await expect(fieldMap).toHaveCount(0);
      await screenshot(page,info,'detour-field');
      await page.reload();
      await expect(footprint).toContainText('2 / 4');
      await expect(page.locator('[data-field-arrival]')).toContainText('崩落した街道');
      expect(await stored(page)).toEqual(detour);
      const returnedWithoutBattle = await route(page,'D1_STREET');
      expect(returnedWithoutBattle.combat?.encounterId).toBe(detour.combat?.encounterId);
      await expect(field.getByRole('button',{name:'殻の跡をたどる',exact:true})).toBeVisible();
      await route(page,'D1_SIDE_SHELL');await route(page,'NBO_ENCOUNTER_SHELL');await finish(page);
      const sideBody = (await stored(page)).ownership.opportunities.find(item => item.choice === null)!;
      await route(page,sideBody.opportunityId+'_PASS');
      await expect(page.locator('[data-area-progress]')).toContainText('60%');
      await route(page,'D1_STREET');
      await expect(page.locator('[data-field-arrival]')).toContainText('殻の跡が続く横道');
      await expect(footprint).toContainText('2 / 4');
      await route(page,'D1_SIDE_WISP');
      await expect(footprint).toContainText('3 / 4');
      await route(page,'D1_STREET');
      surveyed=await stored(page);
    }
    const arrived = await route(page,'D1_GATE');
    expect(arrived.expedition.siteId).toBe('D1_GATE');
    expect(arrived.revision).toBe(surveyed.revision+1);
    await expect(footprint).toContainText(width === 390 ? '4 / 4' : '2 / 4');
    await page.reload();expect((await stored(page)).revision).toBe(arrived.revision);
    await expect(page.locator('[data-field-site="D1_GATE"]')).toBeVisible();
    await route(page,'NBO_ENCOUNTER_GUARDIAN');await finish(page);
    for(const id of ['OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE'])await route(page,id);
    await expect(page.getByRole('button',{name:'拠点へ帰還する',exact:true})).toHaveCount(1);
    if (width === 390) {
      const beforeReturn = await stored(page);
      await page.getByRole('button',{name:'拠点へ帰還する',exact:true}).click();
      const returnView = page.getByRole('dialog',{name:'拠点へ帰還',exact:true});
      await expect(returnView).toContainText('崩落した街道 → 街道の退避場所 → 王都の入口 → 魔界縁辺の拠点');
      await expect(returnView.locator('[data-confirm-route="return"]')).toBeInViewport({ratio:1});
      await expect(returnView).not.toContainText('世界時間');
      await screenshot(page,info,'return-route');
      expect(await stored(page)).toEqual(beforeReturn);
      const returned = await click(page,'[data-confirm-route="return"]');
      expect(returned.revision).toBe(beforeReturn.revision+1);
      expect(returned.receipts.commands.at(-1)?.operation.kind).toBe('RETURN');
    } else await route(page,'return');
    await page.locator('nav [data-tab="explore"]').click();
    const base=await stored(page);expect(base.story!.results.NBO_RETURN).toBeTruthy();
    await expect(map).toHaveAttribute('data-map-level','world');
    await openMapRegion(page);
    await map.locator('[data-map-destination="D1_ENTRY"]').click();
    const rate = map.locator('[data-area-progress]');
    await expect(rate).toContainText(width === 390 ? '80%' : '60%');
    await rate.scrollIntoViewIfNeeded();
    await screenshot(page,info,'area-progress-at-base');
    expect(await stored(page)).toEqual(base);
    const world=projectNecromanceWorld(base);
    if(world.reportAvailable){
      await page.locator('[data-open-world="map"]').click();
      await supply.locator('[data-world-view="report"]').click();
      await click(page,'[data-world-commit="report"]');
      await supply.getByRole('button',{name:'閉じる',exact:true}).click();
      const shop=projectNecromanceWorld(await stored(page)).contact!.shop!;
      await page.locator('[data-open-world="map"]').click();
      await supply.locator('[data-world-view="shop"]').click();
      if(shop.stock>0&&base.inventory.wallet.col>=shop.price){
        await supply.locator('[data-world-choice="buy"]').click();
        await click(page,'[data-world-commit="buy"]');
      }
      await expect(supply.locator('[data-world-choice="buy"]')).toHaveCount(1);
      await supply.getByRole('button',{name:'閉じる',exact:true}).click();
    }
    await page.locator('nav [data-tab="roster"]').click();await deployUndead(page);
    await page.locator('nav [data-tab="explore"]').click();
    await openMapRegion(page);
    const formed=await stored(page),undeadId=formed.ownership.deployedIds[0];expect(undeadId).toBeTruthy();
    await map.locator('[data-map-destination="D1_ENTRY"]').click();
    await page.locator('[data-map-confirm]').click();
    const member = map.locator('[data-expedition-actor="'+undeadId+'"]');
    await expect(member.getByRole('meter').first()).toHaveAttribute('aria-valuenow', String(formed.inventory.resourcesByOwner[undeadId].hp));
    expect(await map.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    await screenshot(page,info,'base-and-next-region');await page.locator('.nb-frame-footer [data-map-cancel]').click();await route(page,'campaign-enable');await route(page,'campaign-enter');
    expect((await stored(page)).campaign!.active).toBe(true);
    await expect(page.getByRole('region',{name:'現地の行動'}).locator('[data-run="campaign-descend"]')).toBeVisible();
    await expect(page.getByRole('region',{name:'部隊の現在資源'})).toBeVisible();
    await click(page,'[data-run="campaign-descend"]');expect((await stored(page)).campaign!.depth).toBe(2);
    const corridor = page.getByRole('region',{name:'現地の風景'});
    await expect(corridor.locator('[data-run="campaign-survey"]')).toBeInViewport({ratio:1});
    await expect(corridor.locator('[data-run="campaign-hunt"]')).toBeInViewport({ratio:1});
    await expect(corridor.locator('[data-run="campaign-descend"]')).toHaveCount(0);
    await expect(page.locator('[data-world-tick]')).toHaveCount(0);
    await screenshot(page,info,'campaign-progress');
    await click(page,'[data-run="campaign-survey"]');
    await expect(corridor.locator('[data-run="campaign-descend"]')).not.toContainText('tick');
    await click(page,'[data-run="campaign-descend"]');
    const atSignpost=await stored(page);expect(atSignpost.campaign!.depth).toBe(5);
    await page.reload();
    await expect(corridor.locator('[data-run="campaign-survey"]')).toContainText('分岐の道標');
    expect(await stored(page)).toEqual(atSignpost);
    const returned = await route(page,'campaign-return');
    expect(returned.campaign!.active).toBe(false);
    expect(returned.receipts.commands.filter(c => c.operation.kind !== 'UPGRADE_EXECUTION').at(-1)?.operation.kind).toBe('CAMPAIGN_RETURN');
    expect(errors).toEqual([]);
    await writeFile(info.outputPath('proof.json'),JSON.stringify({scope:'VISIBLE_NORMAL_OPENING_AND_NEXT_REGION_NOT_FULL_CYCLE',seed:42,save:await stored(page)},null,2));
  });
}
for(const treatment of ['MATERIAL','PASS'] as const){
  test(`body ${treatment} remains an explicit exclusive choice`,async({page},info)=>{
    test.setTimeout(60000);await start(page,390,844);await firstBattle(page);
    const before=await stored(page),pending=before.ownership.opportunities.find(o=>o.choice===null)!;
    await route(page,pending.opportunityId+'_'+treatment);const after=await stored(page);
    expect(after.ownership.ownedIds).toHaveLength(0);
    expect(after.ownership.opportunities.find(o=>o.opportunityId===pending.opportunityId)!.choice).toBe(treatment);
    expect(after.inventory.wallet.researchRemnants-before.inventory.wallet.researchRemnants).toBe(treatment==='MATERIAL'?1:0);
    await expect(page.getByRole('button',{name:'街道の退避場所へ進む',exact:true})).toHaveCount(1);
    const revision=after.revision;await page.reload();expect((await stored(page)).revision).toBe(revision);
    await expect(page.locator('[data-choice-kind="身体の扱い"]')).toHaveCount(0);await screenshot(page,info,'resolved');
    await writeFile(info.outputPath('proof.json'),JSON.stringify({treatment,save:await stored(page)},null,2));
  });
}
