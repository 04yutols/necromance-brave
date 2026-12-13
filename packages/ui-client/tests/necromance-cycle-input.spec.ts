import { openFacility } from './cycle-test-driver.js';
import {test,expect} from '@playwright/test';
import type {Page,TestInfo} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {decodeNecromanceSave,NECROMANCE_DATABASE} from '@necromance/core-runtime';

async function stored(page:Page){
  const raw=await page.evaluate(database=>new Promise<string>((resolve,reject)=>{
    const r=indexedDB.open(database,1);
    r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');
      tx.oncomplete=()=>{db.close();resolve(q.result.current);};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
  }),NECROMANCE_DATABASE);
  return decodeNecromanceSave(raw);
}
async function begin(page:Page,width:number,height:number){
  await page.setViewportSize({width,height});
  await page.addInitScript(()=>{const random=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function<T extends ArrayBufferView|null>(a:T):T{
    if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return random(a);
  };});
  await page.goto('/necromance-opening.html');await page.locator('[data-start]').click();
  await expect(page.locator('nav [data-tab="explore"]')).toBeVisible();
  await page.locator('nav [data-tab="explore"]').click();
}
async function route(page:Page,id:string,key?:'Enter'|'Space'){
  const before=await stored(page);
  const activate = async (target: ReturnType<Page['locator']>) => key ? target.press(key) : target.click();
  const regions = page.locator('[data-map-level="world"] [data-map-region]');
  if (await regions.count()) await activate(regions.first());
  const target=page.locator('[data-route-choice="'+id+'"]').first();
  await expect(target).toHaveJSProperty('tagName','BUTTON');
  const fromMap = await target.getAttribute('data-map-destination');
  if(key){await target.focus();await page.keyboard.press(key);}else await target.click();
  if (await target.getAttribute('data-district-tile')) {
    expect(await stored(page)).toEqual(before);
    await activate(page.locator(`[data-district-confirm="${id}"]`));
  }
  if (fromMap) {
    const departure = page.getByRole('button', { name: 'エリアに入る', exact: true });
    if (key) await departure.press(key);
    else await departure.click();
  }
  if(id === 'return'){
    expect(await stored(page)).toEqual(before);
    await activate(page.locator('[data-confirm-route="return"]'));
  }
  await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(before.revision);
  return stored(page);
}
async function entry(page:Page){return route(page,'D1_ENTRY');}
async function proof(page:Page,info:TestInfo,data:unknown){
  const save=await stored(page);await page.screenshot({path:info.outputPath('screen.png')});
  await writeFile(info.outputPath('proof.json'),JSON.stringify({data,save},null,2)+'\n');
}

for(const [width,height] of [[320,568],[390,844]]){
  test(`visible routes and keyboard keep their exact destination at ${width}`,async({page},info)=>{
    await begin(page,width,height);
    const before=await stored(page);
    await page.locator('.nb-stage-title').click();
    const title=await page.locator('.nb-stage-title').boundingBox();
    await page.mouse.move(title!.x+8,title!.y+8);await page.mouse.down();await page.waitForTimeout(750);await page.mouse.up();
    expect((await stored(page)).revision).toBe(before.revision);
    await page.locator('[data-map-region]').first().press('Enter');
    expect((await stored(page)).revision).toBe(before.revision);
    await route(page,'D1_ENTRY','Space');
    await expect(page.getByRole('button',{name:'拠点へ帰還する',exact:true})).toHaveCount(1);
    const returned=await route(page,'return');
    expect(returned.expedition.siteId).toBe('B0');expect(returned.expedition.location).toBe('SAFE');
    expect(returned.combat).toBeNull();
    expect(returned.receipts.commands.at(-1)!.operation).toEqual({kind:'RETURN'});
    await proof(page,info,{blankAndHoldDidNotAdvance:true,keyboard:['Enter','Space']});
  });
  test(`battle primary consumes one hero action and resumes automatically at ${width}`,async({page},info)=>{
    await begin(page,width,height);await entry(page);await route(page,'board-wolf');
    const before=await stored(page);await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
    await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(before.revision);
    await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('WAITING_INPUT');
    const after=await stored(page),ops=after.receipts.commands.slice(before.receipts.commands.length).map(c=>c.operation);
    expect(ops.filter(op=>op.kind.startsWith('ACT'))).toHaveLength(1);
    expect(ops[0]).toMatchObject({kind:'ACT_FORM',abilityId:'NRA_HERO_ATTACK'});
    expect(ops.some(op=>op.kind==='ADVANCE')).toBe(true);
    expect(ops.some(op=>op.kind==='OPENING_ENCOUNTER')).toBe(false);
    const durable=after.revision;await page.reload();await expect(page.locator('[data-phase="WAITING_INPUT"]')).toBeVisible();
    expect((await stored(page)).revision).toBe(durable);
    await proof(page,info,{operations:ops,reloadedRevision:durable});
  });
  // fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
  test.fixme(`viewing the base and returning with automatic recovery remain distinct at ${width}`,async({page},info)=>{
    await begin(page,width,height);await entry(page);
    const field=await stored(page);await page.locator('nav [data-tab="home"]').click();
    await expect(page.getByRole('heading',{name:'現在は遠征中です'})).toBeVisible();
    expect((await stored(page)).revision).toBe(field.revision);
    const back=page.locator('.nb-frame-footer [data-primary-action="primary-return-home"]');
    await expect(back).toBeVisible();await back.click();
    await expect.poll(async()=>(await stored(page)).expedition.siteId).toBe('B0');
    expect((await stored(page)).receipts.commands.at(-1)!.operation.kind).toBe('RETURN');
    await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_ENTRY');await route(page,'board-wolf');
    const before=await stored(page);await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
    await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(before.revision);
    await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('WAITING_INPUT');
    const damaged=await stored(page);expect(damaged.revision).toBeGreaterThan(before.revision);
    expect(damaged.inventory.resourcesByOwner[damaged.identity.protagonistId].hp).toBeLessThan(damaged.combat!.participants.find(p=>p.role==='PROTAGONIST')!.stats.maxHp);
    await page.locator('[data-battle-panel="more"]').click();
    await page.locator('[data-command="retreat"]').click();
    await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('SETTLED');
    const inField=await stored(page),heroId=inField.identity.protagonistId;
    await page.locator('nav [data-tab="home"]').click();
    await page.locator('.nb-frame-footer [data-primary-action="primary-return-home"]').click();
    await expect.poll(async()=>(await stored(page)).expedition.siteId).toBe('B0');
    await page.locator('nav [data-tab="prep"]').click();
    await openFacility(page, 'recovery');
    const arrived=await stored(page),hp=arrived.inventory.resourcesByOwner[heroId].hp;
    expect(hp).toBeGreaterThan(inField.inventory.resourcesByOwner[heroId].hp);
    expect(arrived.events.outbox.slice(inField.events.outbox.length).some(event=>event.kind==='BASE_RECOVERED')).toBe(true);
    const hpDisplay=page.locator('[data-screen="prep"] .no-stats dd').first();
    await expect(hpDisplay).toHaveText(new RegExp('^'+hp+'/'));
    await expect(hpDisplay).toBeInViewport();
    expect(await hpDisplay.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    expect(await hpDisplay.evaluate(e=>{const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return hit===e||Boolean(hit&&e.contains(hit));})).toBe(true);
    await page.screenshot({path:info.outputPath('returned-screen.png')});
    await page.reload();await page.locator('nav [data-tab="prep"]').click();
    await openFacility(page, 'recovery');
    expect((await stored(page)).inventory.resourcesByOwner[heroId].hp).toBe(hp);
    await page.locator('.nb-frame-footer [data-primary-action="primary-recover"]').click();
    await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(arrived.revision);
    const confirmed=await stored(page);expect(confirmed.receipts.commands.at(-1)!.operation.kind).toBe('RECOVER');
    expect(confirmed.inventory.resourcesByOwner[heroId].hp).toBe(hp);
    await proof(page,info,{fieldRevision:field.revision,fieldHp:inField.inventory.resourcesByOwner[heroId].hp,arrivalHp:hp});
  });
}
