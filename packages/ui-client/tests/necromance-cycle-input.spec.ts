import { openFacility, skipObservedFilms } from './cycle-test-driver.js';
import {test,expect} from '@playwright/test';
import type {Page,TestInfo} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import { openingCommand } from '../src/necromance/OpeningChoices.js';
import {applyNecromanceCommand,decodeNecromanceSave,NECROMANCE_DATABASE} from '@necromance/core-runtime';

async function stored(page:Page){
  const raw=await page.evaluate(database=>new Promise<string>((resolve,reject)=>{
    const r=indexedDB.open(database,1);
    r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');
      tx.oncomplete=()=>{db.close();resolve(q.result.current);};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
  }),NECROMANCE_DATABASE);
  return decodeNecromanceSave(raw);
}
async function expectCheckpointedReturn(page:Page, before:Awaited<ReturnType<typeof stored>>){
  // RETURN and CHECKPOINT are separate durable writes. Wait for the second one.
  const epoch=(before.receipts.base?.epoch ?? 0)+1;
  await expect.poll(async()=>(await stored(page)).receipts.base?.epoch).toBe(epoch);
  const saved=await stored(page);
  expect(saved.revision).toBe(before.revision+2);
  expect(saved.receipts.base).toMatchObject({
    epoch, revision:saved.revision, command:{operation:{kind:'CHECKPOINT'},expectedRevision:before.revision+1}
  });
  expect(saved.receipts.commands).toEqual([]);
  expect(saved.events.outbox).toEqual([]);
  expect(saved.expedition).toMatchObject({siteId:'B0',location:'SAFE'});

  // Replay the precise action and recovery that are no longer in the saved history.
  const returned=applyNecromanceCommand(before,openingCommand(before,{kind:'RETURN'})).save;
  expect(returned.events.outbox.slice(before.events.outbox.length).filter(e=>e.kind==='BASE_RECOVERED')).toHaveLength(1);
  expect(saved).toEqual(applyNecromanceCommand(returned,saved.receipts.base!.command).save);
  return saved;
}
async function begin(page:Page,width:number,height:number){
  await page.setViewportSize({width,height});
  await skipObservedFilms(page);
  await page.addInitScript(()=>{const random=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function<T extends ArrayBufferView>(a:T):T{
    if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return random(a);
  };});
  await page.goto('/necromance-opening.html');await page.locator('[data-start]').click();
  const introSkip=page.locator('[data-intro-skip]');
  await expect(introSkip.or(page.locator('nav [data-tab="explore"]'))).toBeVisible();
  if(await introSkip.isVisible())await introSkip.click();
  await expect(page.locator('nav [data-tab="explore"]')).toBeVisible();
  await page.locator('nav [data-tab="explore"]').click();
}
async function route(page:Page,id:string,key?:'Enter'|'Space'){
  const before=await stored(page);
  const activate = async (target: ReturnType<Page['locator']>) => key ? target.press(key) : target.click();
  const regions = page.locator('[data-map-level="world"] [data-map-region]');
  if (await regions.count()) await activate(regions.first());
  if (await page.locator('[data-map-areas]').count()) await activate(page.locator('[data-map-areas]'));
  const target=page.locator(id === 'return' ? '[data-route-detail="return"]' : `[data-route-choice="${id}"]`).first();
  await expect(target).toHaveJSProperty('tagName','BUTTON');
  const fromMap = await target.getAttribute('data-map-destination');
  if(key){await target.focus();await page.keyboard.press(key);}else await target.click();
  if (await target.getAttribute('data-district-tile')) {
    expect(await stored(page)).toEqual(before);
    await activate(page.locator(`[data-district-confirm="${id}"]`));
  }
  if (fromMap) {
    await activate(page.locator('[data-map-confirm]'));
    await activate(page.getByRole('button', { name: '出発する', exact: true }));
  }
  if(id === 'return'){
    expect(await stored(page)).toEqual(before);
    await activate(page.locator('[data-confirm-route="return"]'));
    return expectCheckpointedReturn(page,before);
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
    await page.locator('.nc-s4-heading h1').click();
    const title=await page.locator('.nc-s4-heading h1').boundingBox();
    await page.mouse.move(title!.x+8,title!.y+8);await page.mouse.down();await page.waitForTimeout(750);await page.mouse.up();
    expect((await stored(page)).revision).toBe(before.revision);
    await page.locator('[data-map-region]').first().press('Enter');
    expect((await stored(page)).revision).toBe(before.revision);
    await route(page,'D1_ENTRY','Space');
    await expect(page.getByRole('button',{name:'拠点へ帰還する',exact:true})).toHaveCount(1);
    const returned=await route(page,'return');
    expect(returned.combat).toBeNull();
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
  test(`viewing the base and returning with automatic recovery remain distinct at ${width}`,async({page},info)=>{
    await begin(page,width,height);await entry(page);
    const field=await stored(page);await page.locator('nav [data-tab="home"]').click();
    await expect(page.getByRole('heading',{name:'探索中 · 未帰還'})).toBeVisible();
    await expect(page.locator('[data-home-away-notice]')).toContainText('未帰還');
    await expect(page.locator('[data-home-resume]')).toBeVisible();
    expect((await stored(page)).revision).toBe(field.revision);
    const back=page.locator('.nb-frame-footer [data-primary-action="primary-return-home"]');
    await expect(back).toBeVisible();await back.click();
    await expectCheckpointedReturn(page,field);
    await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_ENTRY');await route(page,'board-wolf');
    const before=await stored(page);await page.locator('[data-command="NRA_HERO_ATTACK"]').click();
    await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(before.revision);
    await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('WAITING_INPUT');
    const warned=await stored(page);
    expect(warned.combat!.control!.enemyIntent).toBeTruthy();
    const id=warned.identity.protagonistId;
    expect(warned.inventory.resourcesByOwner[id].hp).toBe(before.inventory.resourcesByOwner[id].hp);
    // Ignore the first omen so the enemy lands its attack before retreat.
    const attack=page.locator('[data-command="NRA_HERO_ATTACK"]');
    await expect(page.locator('#nb-opening')).not.toHaveAttribute('aria-busy','true');
    await expect(attack).toBeEnabled();
    await attack.focus();
    await page.keyboard.press('Enter');
    await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(warned.revision);
    await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('WAITING_INPUT');
    const damaged=await stored(page);
    expect(damaged.inventory.resourcesByOwner[id].hp).toBeLessThan(warned.inventory.resourcesByOwner[id].hp);
    expect(damaged.inventory.resourcesByOwner[damaged.identity.protagonistId].hp).toBeLessThan(damaged.combat!.participants.find(p=>p.role==='PROTAGONIST')!.stats.maxHp);
    await page.locator('[data-battle-panel="more"]').click();
    await page.locator('[data-command="retreat"]').click();
    await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('SETTLED');
    const inField=await stored(page),heroId=inField.identity.protagonistId;
    await page.locator('nav [data-tab="home"]').click();
    await page.locator('.nb-frame-footer [data-primary-action="primary-return-home"]').click();
    const arrived=await expectCheckpointedReturn(page,inField);
    await openFacility(page, 'recovery');
    const hp=arrived.inventory.resourcesByOwner[heroId].hp;
    expect(hp).toBeGreaterThan(inField.inventory.resourcesByOwner[heroId].hp);
    const hpDisplay=page.locator('[data-screen="prep"] [data-recovery-actor="hero"] .nc-recovery-vitals');
    await expect(hpDisplay).toHaveText(new RegExp('^HP '+hp+' / '));
    await expect(hpDisplay).toBeInViewport();
    expect(await hpDisplay.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    expect(await hpDisplay.evaluate(e=>{const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return hit===e||Boolean(hit&&e.contains(hit));})).toBe(true);
    await page.screenshot({path:info.outputPath('returned-screen.png')});
    await page.reload();
    await openFacility(page, 'recovery');
    expect((await stored(page)).inventory.resourcesByOwner[heroId].hp).toBe(hp);
    await page.locator('.nb-frame-footer [data-primary-action="primary-recover"]').click();
    await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(arrived.revision);
    const confirmed=await stored(page);
    expect(confirmed.revision).toBe(arrived.revision+1);
    expect(confirmed.receipts.base?.digest).toBe(arrived.receipts.base!.digest);
    expect(confirmed.receipts.commands).toMatchObject([{operation:{kind:'RECOVER'}}]);
    expect(confirmed.inventory.resourcesByOwner[heroId].hp).toBe(hp);
    await proof(page,info,{fieldRevision:field.revision,fieldHp:inField.inventory.resourcesByOwner[heroId].hp,arrivalHp:hp});
  });
}
