import {test,expect} from '@playwright/test';
import { startLegacyOpening, battleCommandSelector, routeCommitSelector, openFacility, facilityView} from './cycle-test-driver.js';
import type {Page,TestInfo} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {NecromanceRules,canonicalJson,sha256} from '@necromance/cardinal-engine';
import {actorStats,decodeNecromanceSave,NECROMANCE_DATABASE} from '@necromance/core-runtime';
import {chooseOpeningAuditInput} from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

async function stored(page:Page){
  return decodeNecromanceSave(await page.evaluate(database=>new Promise<string>((resolve,reject)=>{
    const r=indexedDB.open(database,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');
      tx.oncomplete=()=>{db.close();resolve(q.result.current);};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
  }),NECROMANCE_DATABASE));
}
const cmd=(page:Page,id:string)=>page.locator('[data-command="'+id+'"]');
const panel=(page:Page,id:string)=>page.locator('[data-battle-panel="'+id+'"]');
const select=(page:Page,name:string)=>page.getByRole('combobox',{name,exact:true});
async function dispatch(page:Page,selector:string){const b=await stored(page);await page.locator(selector).click();
  await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(b.revision);return stored(page);}
const route=async(page:Page,id:string)=>dispatch(page,await routeCommitSelector(page,id));
async function hero(page:Page){await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('WAITING_INPUT');}
async function start(page:Page,width=390,height=844,worldId?:string){
  await page.setViewportSize({width,height});await page.addInitScript(()=>{const get=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return get(a);};});
  await startLegacyOpening(page,42,worldId);
  await page.locator('nav [data-tab="explore"]').click();await route(page,'begin');await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_FIRST');await hero(page);
}
async function win(page:Page){
  for(let i=0;i<60;i++){
    await expect.poll(async()=>(await stored(page)).combat!.phase).not.toBe('AUTO_PENDING');
    const s=await stored(page);if(s.combat!.phase==='SETTLED'){expect(s.combat!.outcome).toBe('VICTORY');return;}
    const op=chooseOpeningAuditInput(s);if(op.kind!=='ACT_TACTICAL')throw new Error('Expected tactical input');
    await dispatch(page,await battleCommandSelector(page,op.abilityId,op.targetId));
  }throw new Error('No battle settlement');
}
async function proof(page:Page,info:TestInfo,data:unknown){
  await page.screenshot({path:info.outputPath('screen.png')});
  await writeFile(info.outputPath('proof.json'),JSON.stringify({data,save:await stored(page)},null,2)+'\n');
}
for(const [width,height] of [[320,568],[390,844]]){
  test(`visible threat target cost and automatic interruption at ${width}`,async({page},info)=>{
    test.setTimeout(60_000);
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,width,height);
    await expect(cmd(page,'auto')).toHaveCount(0);await expect(cmd(page,'speed')).toHaveCount(0);await expect(cmd(page,'advance')).toHaveCount(0);
    await expect(page.locator('.nb-tableau')).toHaveCount(1);
    await expect(page.locator('.nb-order li')).toHaveCount(6);
    await expect(page.locator('.nb-order li[data-repeat]').first()).toBeVisible();
    await expect(page.locator('[data-party-hud] [data-status-role="PROTAGONIST"]')).toBeVisible();
    const heroId=(await stored(page)).identity.protagonistId;
    for(let i=0;i<4&&!(await stored(page)).combat!.control!.enemyIntent;i++){
      await dispatch(page,await battleCommandSelector(page,'NRA_HERO_DEFEND',heroId));await hero(page);
    }
    const before=await stored(page),intent=before.combat!.control!.enemyIntent!;expect(intent).toBeTruthy();
    const enemyId=before.combat!.participants.find(a=>a.role==='ENEMY')!.id;
    await expect(page.locator('[data-intent-target]')).toHaveAttribute('data-intent-target',intent.targetId);
    await expect(page.locator('[data-target="true"][data-art-actor]')).toHaveAttribute('data-art-actor',intent.targetId);
    await expect(page.locator('.nb-order [data-enemy-target="true"]')).toHaveAttribute('data-actor-id',intent.targetId);
    await expect(page.locator('[data-intent]')).not.toContainText('CTB');
    const enemyTurn = page.locator('.nb-order li[data-role="ENEMY"]:not([data-repeat])');
    await expect(enemyTurn).toHaveAttribute('data-next-at', String(intent.resolveAt));
    await expect(enemyTurn.locator('.nc-intent-icon')).toBeVisible();
    await expect(page.locator('[data-intent-response]')).toContainText('構えを崩せます');
    const digest=sha256(canonicalJson(before));
    const battlefield=page.locator('.nc-battle-art');
    await battlefield.evaluate(el=>{(el as HTMLElement).dataset.testArena='original';});
    expect(before.progression.formLearning).toBeNull();
    await expect(panel(page,'form')).toHaveCount(0);
    for(const id of ['skills','status','directive','more','actions']){
      await panel(page,id).click();await expect(page.locator('[data-intent]')).toBeVisible();
      await expect(battlefield).toHaveAttribute('data-test-arena','original');
      expect(sha256(canonicalJson(await stored(page)))).toBe(digest);
    }
    await panel(page,'skills').click();
    await expect(page.locator('[data-battle-select-skill="NRA_BIND"]')).toContainText('SP 12');
    await page.screenshot({path:info.outputPath('skill-details.png')});
    await expect(battlefield).toBeInViewport({ratio:1});
    await expect(page.locator('.nc-battle-sheet')).toBeInViewport({ratio:1});
    await page.keyboard.press('Escape');
    await expect(panel(page,'skills')).toBeFocused();
    expect(sha256(canonicalJson(await stored(page)))).toBe(digest);
    await page.screenshot({path:info.outputPath('visible-threat.png')});await page.reload();await hero(page);
    expect(sha256(canonicalJson(await stored(page)))).toBe(digest);
    await expect(page.getByText('保存した行動順で再開。',{exact:true})).toBeVisible();
    await dispatch(page,await battleCommandSelector(page,'NRA_BIND',enemyId));await hero(page);
    const after=await stored(page),ops=after.receipts.commands.slice(before.receipts.commands.length).map(c=>c.operation);
    expect(ops.filter(op=>op.kind.startsWith('ACT'))).toHaveLength(1);
    expect(ops[0]).toMatchObject({abilityId:'NRA_BIND',targetId:before.combat!.participants.find(a=>a.role==='ENEMY')!.id});
    expect(after.combat!.control!.metrics.interrupts).toBeGreaterThan(before.combat!.control!.metrics.interrupts);
    expect(after.inventory.resourcesByOwner[after.identity.protagonistId].sp).toBe(before.inventory.resourcesByOwner[before.identity.protagonistId].sp-NecromanceRules.ability('NRA_BIND').spCost);
    expect(ops.some(op=>op.kind==='ADVANCE')).toBe(true);expect(errors).toEqual([]);
    expect(await page.locator('.nc-battle').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    await proof(page,info,{operations:ops,unchangedInspectionDigest:digest,errors});
  });
}
test('the normal field reports the confirmed target and amount of a guarded hit', async ({page}, info) => {
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(() => {
    const seen: {eventId: string; target: string; popup: string; notice: string}[] = [];
    Object.defineProperty(window, '__guardedHits', {value:seen});
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (!(node instanceof HTMLElement) || !node.classList.contains('nb-pop-blocked')) continue;
        const eventId = node.dataset.reactionEvent!;
        const target = node.closest<HTMLElement>('[data-art-actor]')!.dataset.artActor!;
        const notice = document.querySelector(`[data-cue-id="${eventId}"]`)?.textContent ?? '';
        seen.push({eventId, target, popup:node.textContent ?? '', notice});
      }
    }).observe(document, {childList:true, subtree:true});
  });
  await start(page, 320, 568);
  const before = await stored(page);
  let after = before;
  const heroId = before.identity.protagonistId;
  for (let i = 0; i < 8 && after.combat!.control!.metrics.prevented === before.combat!.control!.metrics.prevented; i++) {
    await dispatch(page, await battleCommandSelector(page, 'NRA_HERO_DEFEND', heroId));
    await hero(page);
    after = await stored(page);
  }
  const prevented = after.combat!.control!.metrics.prevented - before.combat!.control!.metrics.prevented;
  expect(prevented).toBeGreaterThan(0);
  const reactions = await page.evaluate(() => (window as unknown as {
    __guardedHits: {eventId: string; target: string; popup: string; notice: string}[]
  }).__guardedHits);
  expect(reactions).toHaveLength(1);
  const [reaction] = reactions;
  const hit = after.events.outbox.find(event => event.eventId === reaction.eventId)!;
  expect(hit.kind).toBe('ACTION_RESOLVED');
  expect(reaction.target).toBe(hit.payload.targetId);
  expect(reaction.popup).toBe(`−${hit.payload.damage} / 防護 ${prevented}`);
  expect(reaction.notice).toContain(`防護で ${prevented} 軽減`);
  await writeFile(info.outputPath('guarded-contact.json'), JSON.stringify({reaction, prevented, hit:hit.payload}, null, 2) + '\n');
});
test('normal battle keeps explicit ally targeting and an optional order on the same field',async({page},info)=>{
  test.setTimeout(120000);
  await start(page,320,568);await win(page);
  const body=(await stored(page)).ownership.opportunities.find(o=>o.choice===null)!;
  await route(page,body.opportunityId+'_ACQUIRE');await route(page,'D1_SAFE');
  await page.locator('nav [data-tab="roster"]').click();await dispatch(page,'[data-roster-action="add"]');
  await openFacility(page, 'training');await dispatch(page,'[data-run="train-hero"]');await dispatch(page,'[data-run="equip-hero"]');
  await openFacility(page, 'recovery');
  await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
  await page.locator('nav [data-tab="explore"]').click();
  await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await hero(page);
  const before=await stored(page),ally=before.ownership.deployedIds[0];
  const enemy=before.combat!.participants.find(a=>a.role==='ENEMY')!.id;
  const vitals=page.locator(`[data-status-actor="${ally}"] [data-companion-vitals]`);
  await expect(vitals).toContainText(new RegExp('HP\\s*'+before.inventory.resourcesByOwner[ally].hp+'\\s*/'));
  await expect(vitals).toContainText(new RegExp('SP\\s*'+before.inventory.resourcesByOwner[ally].sp+'\\s*/'));
  const opener=panel(page,'skills');
  await opener.click();
  await page.locator('[data-battle-select-skill="NRA_HERO_GUARD"]').click();
  await expect(page.locator('[data-battle-target-sheet="true"]')).toBeVisible();
  await expect(page.locator(`[data-battle-choose-target="${enemy}"]`)).toHaveCount(0);
  await expect(page.locator('[data-art-role="ENEMY"] button[data-arena-target]')).toBeHidden();
  expect(await stored(page)).toEqual(before);
  const targetCard=page.locator(`[data-battle-choose-target="${ally}"]`);
  await expect(targetCard).toBeInViewport({ratio:1});
  await targetCard.click();
  await expect(targetCard).toHaveAttribute('aria-pressed','true');
  expect(await stored(page)).toEqual(before);
  await expect(page.locator('[data-battle-targeted]')).toHaveAttribute('data-art-actor',ally);
  await page.locator('[data-battle-skill-back]').click();
  await page.locator('[data-battle-close]').click();
  await expect(opener).toBeFocused();
  await panel(page,'directive').click();
  await select(page,'任意指示').selectOption(ally);
  await select(page,'指示する技').selectOption('NRA_UNDEAD_GUARD');
  await select(page,'指示の対象').selectOption(ally);
  await expect(page.locator('[data-directive-draft]').first()).toContainText('SPは死霊が実行時に支払う');
  await page.locator('[data-battle-close]').click();
  await expect(page.locator('[data-directive-draft]').first()).toContainText('SPは死霊が実行時に支払う');
  expect(await stored(page)).toEqual(before);
  await panel(page,'directive').click();
  await expect(select(page,'任意指示')).toHaveValue(ally);
  await expect(select(page,'指示する技')).toHaveValue('NRA_UNDEAD_GUARD');
  await expect(select(page,'指示の対象')).toHaveValue(ally);
  await panel(page,'status').click();
  await page.locator(`.nc-unit-chip[data-battle-inspect-actor="${ally}"]`).click();
  await expect(page.locator(`[data-unit-detail-actor="${ally}"]`)).toBeVisible();
  await page.locator('[data-battle-close]').click();
  await opener.click();
  await page.locator('[data-battle-select-skill="NRA_HERO_GUARD"]').click();
  await targetCard.click();
  await expect(targetCard).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('[data-battle-targeted]')).toHaveAttribute('data-art-actor',ally);
  await expect(page.locator('.nc-battle-skill-cost')).toContainText('指示あり');
  expect(await stored(page)).toEqual(before);
  await page.screenshot({path:info.outputPath('target-and-order.png')});
  await cmd(page,'NRA_HERO_GUARD').scrollIntoViewIfNeeded();
  await expect(cmd(page,'NRA_HERO_GUARD')).toBeInViewport({ratio:1});
  await page.evaluate(()=>{document.documentElement.style.fontSize='32px';});
  await cmd(page,'NRA_HERO_GUARD').click({trial:true});
  expect(await page.locator('.nc-battle').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('target-text-200.png')});
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await dispatch(page,'[data-command="NRA_HERO_GUARD"]');await hero(page);
  const after=await stored(page),ops=after.receipts.commands.slice(before.receipts.commands.length).map(command=>command.operation);
  expect(ops.filter(op=>op.kind.startsWith('ACT'))).toHaveLength(1);
  expect(ops[0]).toMatchObject({abilityId:'NRA_HERO_GUARD',targetId:ally,directive:{actorId:ally,abilityId:'NRA_UNDEAD_GUARD',targetId:ally}});
  expect(ops.some(op=>op.kind==='ADVANCE')).toBe(true);
  await page.reload();await hero(page);expect(await stored(page)).toEqual(after);
  await proof(page,info,{operations:ops,ally,beforeRevision:before.revision,afterRevision:after.revision});
});
test('defeat returns to base with recovery and permits a new attempt without granting rewards',async({page},info)=>{
  await start(page);
  for(let i=0;i<20&&(await stored(page)).combat!.phase!=='SETTLED';i++){
    await dispatch(page,'[data-command="NRA_HERO_ATTACK"]');await expect.poll(async()=>(await stored(page)).combat!.phase).not.toBe('AUTO_PENDING');
  }
  const down=await stored(page);expect(down.combat!.outcome).toBe('DEFEAT');
  expect(down.expedition.siteId).toBe('B0');
  expect(down.inventory.resourcesByOwner[down.identity.protagonistId].hp).toBe(actorStats(down, down.identity.protagonistId).maxHp);
  expect(down.events.outbox.filter(event=>event.kind==='BASE_RECOVERED')).toHaveLength(1);
  await expect(page.getByRole('region',{name:'再挑戦の準備'})).toContainText('敗北後の立て直し');
  const revision=down.revision;await page.reload();expect((await stored(page)).revision).toBe(revision);
  await page.locator('[data-recovery-go="recovery"]').click();await expect(facilityView(page)).toHaveAttribute('data-prep-view', 'recovery');
  expect((await stored(page)).revision).toBe(revision);
  expect(down.inventory.wallet.col).toBe(0);
  expect(down.ownership.opportunities).toEqual([]);
  await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_FIRST');await hero(page);
  expect((await stored(page)).combat!.encounterId).not.toBe(down.combat!.encounterId);
  await proof(page,info,{defeatedRevision:revision,healedRevision:down.revision,noRewardGranted:true});
});
test('the portrait field keeps all three acquired undead visible with the live commands', async ({page}, info) => {
  test.setTimeout(150000);
  await start(page,320,568);
  for (let slot = 0; slot < 3; slot++) {
    await win(page);
    const body = (await stored(page)).ownership.opportunities.find(o => o.choice === null)!;
    const acquired = await route(page, body.opportunityId+'_ACQUIRE');
    const id = acquired.ownership.ownedIds.at(-1)!;
    await route(page,'D1_SAFE');
    await page.locator('nav [data-tab="roster"]').click();
    await dispatch(page,`[data-roster-action="add"][data-actor-id="${id}"]`);
    await openFacility(page, 'recovery');
    await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
    await page.locator('nav [data-tab="explore"]').click();
    await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await hero(page);
  }
  const before = await stored(page);
  expect(before.ownership.deployedIds).toHaveLength(3);
  const arena = page.locator('.nc-battle-art');
  await expect(arena).toBeInViewport({ratio:1});
  await expect(page.locator('.nb-order [data-role="ENEMY"]:not([data-repeat])')).toBeInViewport({ratio:1});
  for (const id of before.ownership.deployedIds) {
    const unit = arena.locator(`[data-art-actor="${id}"]`);
    const res = before.inventory.resourcesByOwner[id];
    await expect(unit).toBeInViewport({ratio:1});
    const status = page.locator(`[data-status-actor="${id}"]`);
    await expect(status).toBeInViewport({ratio:1});
    const stats = before.combat!.participants.find(p => p.id === id)!.stats;
    await expect(status.locator('[data-companion-vitals]')).toContainText(new RegExp(`HP\\s*${res.hp}\\s*/\\s*${stats.maxHp}`));
    await expect(status.locator('[data-companion-vitals]')).toContainText(new RegExp(`SP\\s*${res.sp}\\s*/\\s*${stats.maxSp}`));
    await expect(status.getByRole('meter')).toHaveCount(2);
  }
  await expect(cmd(page,'NRA_HERO_ATTACK')).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('three-320.png')});
  await page.setViewportSize({width:390,height:844});
  await expect(cmd(page,'NRA_HERO_ATTACK')).toBeInViewport({ratio:1});
  expect(await stored(page)).toEqual(before);
  await page.screenshot({path:info.outputPath('three-390.png')});
  await dispatch(page,'[data-command="NRA_HERO_ATTACK"]');
  await expect.poll(async()=>(await stored(page)).combat!.phase).not.toBe('AUTO_PENDING');
  const after = await stored(page);
  expect(after.receipts.commands.slice(before.receipts.commands.length).filter(c => c.operation.kind.startsWith('ACT'))).toHaveLength(1);
  await proof(page,info,{deployedIds:before.ownership.deployedIds,beforeRevision:before.revision,afterRevision:after.revision});
});
test('normal city rescue protects the marked evacuee and resumes one saved order', async ({page}, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    crypto.randomUUID = () => 'e05376de-6e9d-4a02-9d0a-4326fbe5a914';
    const nativeHidden = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')?.get;
    Object.defineProperty(document, 'hidden', {get: () => sessionStorage.getItem('rescuePaused') === 'yes' || nativeHidden?.call(document) === true});
    new MutationObserver(() => {
      const revision = sessionStorage.getItem('rescuePauseRevision');
      const live = document.querySelector<HTMLElement>('[data-live-battle][data-phase="AUTO_PENDING"]');
      if (!revision || revision !== live?.dataset.revision) return;
      sessionStorage.removeItem('rescuePauseRevision');
      sessionStorage.setItem('rescuePaused', 'yes');
      document.dispatchEvent(new Event('visibilitychange'));
    }).observe(document, {childList:true, subtree:true});
  });
  await start(page,320,568,'e05376de-6e9d-4a02-9d0a-4326fbe5a914');
  const tab = (id: string) => page.locator(`nav [data-tab="${id}"]`);
  const run = (id: string) => dispatch(page,`[data-run="${id}"]`);
  const recover = async () => {
    await openFacility(page, 'recovery');
    await dispatch(page,'[data-primary-action="primary-recover"]');
    await tab('explore').click();
  };
  for (let i = 0; i < 2; i++) {
    await win(page);
    const body = (await stored(page)).ownership.opportunities.find(item => item.choice === null)!;
    const acquired = await route(page,body.opportunityId+'_ACQUIRE');
    await route(page,'D1_SAFE');
    await tab('roster').click();
    await dispatch(page,`[data-roster-action="add"][data-actor-id="${acquired.ownership.ownedIds.at(-1)}"]`);
    if (i === 0) {
      await openFacility(page, 'training');
      await run('train-hero');
      await run('equip-hero');
    }
    await recover();
    if (i === 0) {
      await route(page,'D1_ENTRY');
      await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');
    }
  }
  await route(page,'D1_STREET');await route(page,'SURVEY_STREET');await route(page,'D1_GATE');await route(page,'NBO_ENCOUNTER_GUARDIAN');
  await win(page);
  for (const id of ['OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE','return']) await route(page,id);
  await recover();
  await route(page,'campaign-enable');await route(page,'campaign-enter');await run('campaign-descend');
  for (const depth of [2,5,8]) {
    expect((await stored(page)).campaign!.depth).toBe(depth);
    await run('campaign-survey');await run('campaign-descend');
  }
  expect((await stored(page)).campaign!.depth).toBe(9);
  await run('campaign-contact');
  const atCity = await stored(page);
  const [first, second] = atCity.ownership.deployedIds;
  await tab('roster').click();
  for (const id of [first,second]) {
    await page.locator(`[data-roster-inspect="${id}"]`).click();
    await page.getByText('種・個体育成・連結の内訳',{exact:true}).click();
    await run('catch-up');
    await page.locator('[data-roster-back]').click();
  }
  await recover();
  await run('campaign-descend');
  await expect(page.locator('[data-run="campaign-hunt"]')).toContainText('避難者を救援する');
  await run('campaign-hunt');await hero(page);
  const before = await stored(page), encounter = before.combat!;
  expect(encounter.control!.objective).toBe('RESCUE');
  const rescue = encounter.participants.find(actor => actor.role === 'RESCUE')!.id;
  const enemy = encounter.participants.find(actor => actor.role === 'ENEMY')!.id;
  const ally = page.locator(`[data-art-actor="${rescue}"]`);
  const partyBelowArena = () => page.locator('[data-live-battle]').evaluate(root => {
    const arena = root.querySelector('[data-rescue-battle]');
    const party = root.querySelector('[data-party-hud]');
    const controls = root.querySelector('[data-battle-controls]');
    return Boolean(arena && party && controls &&
      arena.getBoundingClientRect().bottom <= party.getBoundingClientRect().top + 2 &&
      party.getBoundingClientRect().bottom <= controls.getBoundingClientRect().top + 2);
  });
  await expect(page.locator('[data-rescue-objective]')).toBeInViewport({ratio:1});
  await expect(page.locator(`[data-status-actor="${rescue}"] [data-companion-vitals]`))
    .toContainText(new RegExp('HP\\s*'+before.inventory.resourcesByOwner[rescue].hp+'\\s*/'));
  await expect(page.locator(`.nb-order [data-actor-id="${rescue}"]`)).toHaveCount(0);
  expect(before.actors.undeadById[first].name).toBe(before.actors.undeadById[second].name);
  await expect(page.locator(`[data-status-actor="${first}"] strong`)).toHaveText('#01 '+before.actors.undeadById[first].name);
  await expect(page.locator(`[data-status-actor="${second}"] strong`)).toHaveText('#02 '+before.actors.undeadById[second].name);
  for (const [id, number] of [[first,'#01'],[second,'#02']]) {
    const badge = page.locator(`.nb-order [data-actor-id="${id}"]:not([data-repeat]) b`);
    await expect(badge).toHaveText(number);
    expect(await badge.evaluate(label => label.clientWidth >= label.scrollWidth)).toBe(true);
  }
  await panel(page,'directive').click();
  await expect(select(page,'任意指示').locator(`option[value="${rescue}"]`)).toHaveCount(0);
  await expect(select(page,'任意指示').locator(`option[value="${first}"]`)).toContainText('#01');
  await expect(select(page,'任意指示').locator(`option[value="${second}"]`)).toContainText('#02');
  await select(page,'任意指示').selectOption(first);
  await select(page,'指示する技').selectOption('NRA_PURSUIT');
  await expect(page.locator('[data-directive-draft]').first()).toContainText('#01 '+before.actors.undeadById[first].name);
  await select(page,'任意指示').selectOption(second);
  await select(page,'指示する技').selectOption('NRA_PURSUIT');
  await expect(page.locator('[data-directive-draft]').first()).toContainText('#02 '+before.actors.undeadById[second].name);
  expect(await stored(page)).toEqual(before);

  await panel(page,'actions').click();
  await panel(page,'skills').click();
  await page.locator('[data-battle-select-skill="NRA_HERO_GUARD"]').click();
  await page.locator(`[data-battle-choose-target="${rescue}"]`).click();
  await cmd(page,'NRA_HERO_GUARD').scrollIntoViewIfNeeded();
  await expect(cmd(page,'NRA_HERO_GUARD')).toBeInViewport({ratio:1});
  expect(await partyBelowArena()).toBe(true);
  await page.screenshot({path:info.outputPath('rescue-target-320.png')});
  await page.evaluate(revision => sessionStorage.setItem('rescuePauseRevision', String(revision)), before.revision+1);
  await cmd(page,'NRA_HERO_GUARD').click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('rescuePaused'))).toBe('yes');
  const reserved = await stored(page);
  const receipt = reserved.receipts.commands.at(-1)!;
  const order = {actorId:second, abilityId:'NRA_PURSUIT', targetId:enemy};
  expect(reserved.revision).toBe(before.revision+1);
  expect(reserved.combat!.control!.pendingDirective).toEqual({...order,sourceCommandId:receipt.commandId});
  expect(receipt.operation).toMatchObject({kind:'ACT_FORM',abilityId:'NRA_HERO_GUARD',targetId:rescue,directive:order});
  expect(reserved.inventory.resourcesByOwner[second].sp).toBe(before.inventory.resourcesByOwner[second].sp);
  await page.reload();
  await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  await expect(page.locator('[data-confirmed-directive]')).toContainText('#02 '+before.actors.undeadById[second].name);
  expect(await stored(page)).toEqual(reserved);
  await page.evaluate(() => {
    sessionStorage.removeItem('rescuePaused');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await hero(page);
  const resumed = await stored(page);
  expect(resumed.combat!.control!.pendingDirective).toBeNull();
  const executed = resumed.events.outbox.filter(event => event.seq >= reserved.events.nextSeq &&
    event.kind === 'ACTION_RESOLVED' && event.payload.reason === 'RESERVATION');
  expect(executed).toHaveLength(1);
  expect(executed[0].payload).toMatchObject({...order,spCost:NecromanceRules.ability(order.abilityId).spCost});
  expect(resumed.combat!.control!.metrics.prevented).toBeGreaterThan(0);
  await expect(page.locator('[data-intent-target]')).toHaveAttribute('data-intent-target',rescue);
  await expect(ally).toHaveAttribute('data-target','true');
  await page.screenshot({path:info.outputPath('rescue-warning-320.png')});
  await panel(page,'skills').click();
  await page.locator('[data-battle-select-skill="NRA_HERO_GUARD"]').click();
  await page.locator(`[data-battle-choose-target="${rescue}"]`).click();
  await cmd(page,'NRA_HERO_GUARD').scrollIntoViewIfNeeded();
  await expect(cmd(page,'NRA_HERO_GUARD')).toBeInViewport({ratio:1});
  expect(await partyBelowArena()).toBe(true);
  await page.screenshot({path:info.outputPath('rescue-target-with-warning-320.png')});
  await page.locator('[data-battle-skill-back]').click();
  await page.locator('[data-battle-close]').click();
  expect(await stored(page)).toEqual(resumed);
  await page.setViewportSize({width:390,height:844});
  await expect(cmd(page,'NRA_HERO_ATTACK')).toBeInViewport({ratio:1});
  await expect(panel(page,'skills')).toBeInViewport({ratio:1});
  await page.screenshot({path:info.outputPath('rescue-warning-390.png')});

  await win(page);
  const won = await stored(page);
  expect(won.inventory.resourcesByOwner[rescue].hp).toBeGreaterThan(0);
  expect(won.ownership.opportunities).toEqual(before.ownership.opportunities);
  expect(won.campaign!.huntVictories.filter(depth => depth === 12)).toEqual([12]);
  await expect(page.getByText('避難者は退避しました。先へ進めます。',{exact:true})).toBeVisible();
  await page.reload();
  expect(await stored(page)).toEqual(won);
  const continued = await run('campaign-descend');
  expect(continued.campaign!.depth).toBe(16);
  expect(continued.receipts.commands.every(command => command.producerId === 'OPENING_UI' && !command.operation.kind.startsWith('AUDIT_'))).toBe(true);
  expect(errors).toEqual([]);
  await proof(page,info,{seed:before.identity.seed,rescue,order,executed,guardPrevented:resumed.combat!.control!.metrics.prevented,
    initialHp:before.inventory.resourcesByOwner[rescue].hp,rescuedHp:won.inventory.resourcesByOwner[rescue].hp,reservedRevision:reserved.revision,settledRevision:won.revision,errors});
});
test('retreat preserves the acquired individual and recovers on arrival at base',async({page},info)=>{
  test.setTimeout(120000);await start(page,320,568);await win(page);
  const body=(await stored(page)).ownership.opportunities.find(o=>o.choice===null)!;await route(page,body.opportunityId+'_ACQUIRE');await route(page,'D1_SAFE');
  await page.locator('nav [data-tab="roster"]').click();await dispatch(page,'[data-roster-action="add"]');
  await openFacility(page, 'recovery');
  await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');await page.locator('nav [data-tab="explore"]').click();
  await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await hero(page);
  const heroId=(await stored(page)).identity.protagonistId;
  await dispatch(page,await battleCommandSelector(page,'NRA_HERO_DEFEND',heroId));await hero(page);
  const owned=(await stored(page)).ownership.deployedIds[0];
  await panel(page,'directive').click();await select(page,'指示画面の項目').selectOption('policy');
  await select(page,'方針を変える死霊').selectOption(owned);await select(page,'この戦闘の自律方針').selectOption('GUARD');
  const policyDraft=(await stored(page)).revision;await expect(page.locator('[data-directive-draft]').first()).toContainText('方針を防護へ変更');
  await panel(page,'actions').click();expect((await stored(page)).revision).toBe(policyDraft);
  for(let i=0;i<24&&(await stored(page)).actors.undeadById[owned].dispersedExpeditionId===null;i++){
    await dispatch(page,await battleCommandSelector(page,'NRA_HERO_DEFEND',heroId));await hero(page);
  }
  const fighting=await stored(page);expect(fighting.actors.undeadById[owned].dispersedExpeditionId).not.toBeNull();
  const dispersed=page.locator(`[data-status-actor="${owned}"] [data-companion-vitals]`);
  await expect(dispersed).toContainText(/HP\s*0\s*\//);
  await expect(dispersed).toContainText('離散');
  await expect(page.locator(`.nb-order [data-actor-id="${owned}"]`)).toHaveCount(0);
  await page.screenshot({path:info.outputPath('dispersed.png')});
  await panel(page,'more').click();
  expect(await stored(page)).toEqual(fighting);
  await dispatch(page,'[data-command="retreat"]');const retreated=await stored(page);
  expect(retreated.combat!.outcome).toBe('RETREAT');expect(retreated.expedition.location).toBe('FIELD');
  expect(retreated.inventory.resourcesByOwner).toEqual(fighting.inventory.resourcesByOwner);
  expect(retreated.actors.undeadById).toEqual(fighting.actors.undeadById);expect(retreated.ownership.ownedIds).toEqual(fighting.ownership.ownedIds);
  await expect(page.getByRole('region',{name:'再挑戦の準備'})).toContainText('まだ遠征中');
  await page.screenshot({path:info.outputPath('retreated.png')});await page.reload();expect((await stored(page)).revision).toBe(retreated.revision);
  await dispatch(page,'[data-run="recovery-return"]');const returned=await stored(page);expect(returned.expedition.location).toBe('SAFE');
  expect(returned.inventory.resourcesByOwner[returned.identity.protagonistId].hp).toBe(actorStats(returned,returned.identity.protagonistId).maxHp);
  await openFacility(page, 'recovery');
  const recovered=await stored(page);expect(recovered).toEqual(returned);expect(recovered.ownership.ownedIds).toEqual(fighting.ownership.ownedIds);
  for(const id of fighting.ownership.ownedIds)expect(recovered.actors.undeadById[id].coreId).toBe(fighting.actors.undeadById[id].coreId);
  expect(recovered.inventory.resourcesByOwner[owned].hp).toBe(0);
  await dispatch(page,'[data-run="recovery-reconstruct-'+owned+'"]');const reconstructed=await stored(page);
  expect(reconstructed.actors.undeadById[owned].dispersedExpeditionId).toBeNull();
  expect(reconstructed.actors.undeadById[owned].coreId).toBe(fighting.actors.undeadById[owned].coreId);
  expect(reconstructed.actors.undeadById[owned].growth).toEqual(fighting.actors.undeadById[owned].growth);
  expect(reconstructed.inventory.resourcesByOwner[owned].hp).toBeGreaterThan(0);
  const revision=reconstructed.revision;await page.reload();expect((await stored(page)).revision).toBe(revision);
  await proof(page,info,{ownedIds:fighting.ownership.ownedIds,retreatedRevision:retreated.revision,returnedRevision:returned.revision,reconstructedRevision:revision});
});
async function studyHero(page:Page){
  for(let i=0;i<30;i++){
    const phase=await page.locator('[data-phase]').getAttribute('data-phase');if(phase==='WAITING_INPUT')return;
    expect(phase).toBe('AUTO_PENDING');await cmd(page,'advance').click();
  }throw new Error('No study input');
}
async function studyProof(page:Page,info:TestInfo,data:unknown){
  expect(await page.evaluate(()=>indexedDB.databases())).toEqual([]);await page.screenshot({path:info.outputPath('screen.png')});
  await writeFile(info.outputPath('proof.json'),JSON.stringify({scope:'ISOLATED_EXISTING_AUDIT_REPLAY_NOT_NORMAL_PROGRESS',data,digest:await page.locator('#nb-opening').getAttribute('data-audit-digest')},null,2)+'\n');
}
test('a directive is a draft until a hero action and survives identical codec resume',async({page},info)=>{
  await page.goto('/necromance-tactics.html');await studyHero(page);const root=page.locator('#nb-opening'),before=await root.getAttribute('data-audit-digest');
  await panel(page,'directive').click();const receivers=await select(page,'任意指示').locator('option').evaluateAll(os=>os.map(o=>(o as HTMLOptionElement).value).filter(v=>!['keep','cancel'].includes(v)));
  let receiver='';for(const id of receivers){await select(page,'任意指示').selectOption(id);if(await select(page,'指示する技').locator('option[value="NRA_CARAPACE"]').count()){receiver=id;break;}}
  expect(receiver).toBeTruthy();await select(page,'指示する技').selectOption('NRA_CARAPACE');
  await expect(select(page,'指示の対象').locator('option')).toHaveCount(4);
  await expect(page.locator('[data-directive-draft]').first()).toContainText('SPは死霊が実行時に支払う');
  await expect(page.locator('[data-confirmed-directive]')).toContainText('なし');expect(await root.getAttribute('data-audit-digest')).toBe(before);
  await select(page,'指示画面の項目').selectOption('policy');await select(page,'方針を変える死霊').selectOption(receiver);
  const nextPolicy=(await select(page,'この戦闘の自律方針').inputValue())==='GUARD'?'ASSAULT':'GUARD';
  await select(page,'この戦闘の自律方針').selectOption(nextPolicy);
  await expect(page.locator('[data-directive-draft]')).toContainText('方針を'+(nextPolicy==='GUARD'?'防護':'攻勢')+'へ変更');
  const frames=[];for(const [width,height] of [[320,568],[390,645],[390,844],[430,932]]){
    await page.setViewportSize({width,height});for(const id of ['directive','status','form','actions']){
      await panel(page,id).click();await expect(page.locator('[data-intent]')).toBeVisible();
      const fits=await page.locator('.nc-battle').evaluate(e=>e.scrollWidth<=e.clientWidth);expect(fits).toBe(true);
      frames.push({width,height,panel:id,noHorizontalOverflow:fits});
    }
  }
  expect(await root.getAttribute('data-audit-digest')).toBe(before);await cmd(page,'NRA_HERO_DEFEND').click();
  await expect(page.locator('[data-confirmed-directive]')).not.toContainText('なし');
  const reserved=await root.getAttribute('data-audit-digest');await page.locator('[data-replay]').click();expect(await root.getAttribute('data-audit-digest')).toBe(reserved);
  await expect(page.locator('[data-confirmed-directive]')).not.toContainText('なし');
  for(let i=0;i<15&&(await page.locator('[data-confirmed-directive]').innerText()).includes('なし')===false;i++){
    if(await cmd(page,'advance').count())await cmd(page,'advance').click();else await cmd(page,'NRA_HERO_DEFEND').click();
  }
  await expect(page.locator('[data-confirmed-directive]')).toContainText('なし');await studyProof(page,info,{before,reserved,receiver,frames});
});
test('form costs and insufficient SP stay visible through isolated activation dismissal and resume',async({page},info)=>{
  await page.goto('/necromance-tactics.html');await studyHero(page);await panel(page,'form').click();
  await select(page,'行動に添える形態操作').selectOption('ACTIVATE');await panel(page,'actions').click();
  await expect(cmd(page,'NRA_DEMON_GUARD')).toContainText('40 SP');await cmd(page,'NRA_DEMON_GUARD').click();
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-form','ACTIVE');await studyHero(page);
  await cmd(page,'NRA_DEMON_GUARD').click();await studyHero(page);
  const active=await page.locator('#nb-opening').getAttribute('data-audit-digest');await page.locator('[data-replay]').click();expect(await page.locator('#nb-opening').getAttribute('data-audit-digest')).toBe(active);
  await panel(page,'form').click();await select(page,'行動に添える形態操作').selectOption('DISMISS');await panel(page,'actions').click();await cmd(page,'NRA_BIND').click();
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-form','RECOVERING');
  for(let i=0;i<2;i++){await studyHero(page);await cmd(page,'NRA_BIND').click();}
  await studyHero(page);await expect(cmd(page,'NRA_BIND')).toBeDisabled();await expect(cmd(page,'NRA_BIND')).toContainText('SP不足');
  await studyProof(page,info,{active,insufficientSpVisible:true,dismissalObserved:true});
});
