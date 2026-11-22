import {test,expect} from '@playwright/test';
import { battleCommandSelector, routeCommitSelector } from './cycle-test-driver.js';
import type {Page,TestInfo} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {NecromanceRules,canonicalJson,sha256} from '@necromance/cardinal-engine';
import {decodeNecromanceSave,NECROMANCE_DATABASE} from '@necromance/core-runtime';
import {chooseOpeningAuditInput} from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

async function stored(page:Page){
  return decodeNecromanceSave(await page.evaluate(database=>new Promise<string>((resolve,reject)=>{
    const r=indexedDB.open(database,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');
      tx.oncomplete=()=>{db.close();resolve(q.result.current);};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
  }),NECROMANCE_DATABASE));
}
const cmd=(page:Page,id:string)=>page.locator('[data-command="'+id+'"]');
const panel=(page:Page,id:string)=>page.locator('.nt-tabs [data-battle-panel="'+id+'"]');
const select=(page:Page,name:string)=>page.getByRole('combobox',{name,exact:true});
async function dispatch(page:Page,selector:string){const b=await stored(page);await page.locator(selector).click();
  await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(b.revision);return stored(page);}
const route=async(page:Page,id:string)=>dispatch(page,await routeCommitSelector(page,id));
async function hero(page:Page){await expect.poll(async()=>(await stored(page)).combat!.phase).toBe('WAITING_INPUT');}
async function start(page:Page,width=390,height=844){
  await page.setViewportSize({width,height});await page.addInitScript(()=>{const get=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return get(a);};});
  await page.goto('/necromance-opening.html');await page.locator('[data-start]').click();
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
    const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,width,height);
    await expect(cmd(page,'auto')).toHaveCount(0);await expect(cmd(page,'speed')).toHaveCount(0);await expect(cmd(page,'advance')).toHaveCount(0);
    await expect(page.locator('.nb-tableau')).toHaveCount(1);
    for(let i=0;i<4&&!(await stored(page)).combat!.control!.enemyIntent;i++){
      await dispatch(page,'[data-command="NRA_HERO_DEFEND"]');await hero(page);
    }
    const before=await stored(page),intent=before.combat!.control!.enemyIntent!;expect(intent).toBeTruthy();
    await expect(page.locator('[data-intent-target]')).toHaveAttribute('data-intent-target',intent.targetId);
    await expect(page.locator('[data-target="true"][data-art-actor]')).toHaveAttribute('data-art-actor',intent.targetId);
    await expect(page.locator('.nb-order [data-enemy-target="true"]')).toHaveAttribute('data-actor-id',intent.targetId);
    await expect(page.locator('[data-intent]')).toContainText('あと '+(intent.resolveAt-before.combat!.count)+' CTB');
    await expect(page.locator('[data-intent-response]')).toContainText('構えを崩せます');
    await expect(cmd(page,'NRA_BIND')).toContainText('12 SP / 敵');
    const digest=sha256(canonicalJson(before));
    const battlefield=page.locator('.nc-battle-art');
    await battlefield.evaluate(el=>{(el as HTMLElement).dataset.testArena='original';});
    for(const id of ['skills','status','directive','more','form','actions']){
      await panel(page,id).click();await expect(page.locator('[data-intent]')).toBeVisible();
      await expect(battlefield).toHaveAttribute('data-test-arena','original');
      expect(sha256(canonicalJson(await stored(page)))).toBe(digest);
    }
    await panel(page,'skills').click();
    await expect(page.locator('.nc-battle-sheet')).toContainText('CTB');
    await page.screenshot({path:info.outputPath('skill-details.png')});
    await expect(battlefield).toBeInViewport({ratio:1});
    await expect(page.locator('.nc-battle-sheet')).toBeInViewport({ratio:1});
    await page.keyboard.press('Escape');
    await expect(panel(page,'skills')).toBeFocused();
    expect(sha256(canonicalJson(await stored(page)))).toBe(digest);
    await page.screenshot({path:info.outputPath('visible-threat.png')});await page.reload();await hero(page);
    expect(sha256(canonicalJson(await stored(page)))).toBe(digest);
    await expect(page.getByText('保存した行動順で再開。',{exact:true})).toBeVisible();
    await dispatch(page,'[data-command="NRA_BIND"]');await hero(page);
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
  for (let i = 0; i < 8 && after.combat!.control!.metrics.prevented === before.combat!.control!.metrics.prevented; i++) {
    await dispatch(page, '[data-command="NRA_HERO_DEFEND"]');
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
  await page.locator('nav [data-tab="prep"]').click();
  await select(page,'準備のカテゴリ').selectOption('training');await dispatch(page,'[data-run="train-hero"]');await dispatch(page,'[data-run="equip-hero"]');
  await select(page,'準備のカテゴリ').selectOption('recovery');
  await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
  await page.locator('nav [data-tab="explore"]').click();
  await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await hero(page);
  const before=await stored(page),ally=before.ownership.deployedIds[0];
  const vitals=page.locator(`[data-art-actor="${ally}"] [data-companion-vitals]`);
  await expect(vitals).toContainText('HP '+before.inventory.resourcesByOwner[ally].hp);
  await expect(vitals).toContainText('SP '+before.inventory.resourcesByOwner[ally].sp);
  const opener=page.locator('[data-battle-target-skill="NRA_HERO_GUARD"]');
  await opener.click();
  await expect(cmd(page,'NRA_HERO_GUARD')).toBeDisabled();
  await expect(select(page,'技の対象')).toHaveValue('');
  await expect(select(page,'技の対象')).toBeInViewport({ratio:1});
  expect(await stored(page)).toEqual(before);
  const unitTarget = page.locator(`button[data-arena-target="${ally}"]`);
  await expect(page.locator('[data-art-role="ENEMY"] button[data-arena-target]')).toBeHidden();
  await expect(unitTarget).toBeInViewport({ratio:1});
  await unitTarget.click();
  await expect(unitTarget).toHaveAttribute('aria-pressed','true');
  await expect(select(page,'技の対象')).toHaveValue(ally);
  expect(await stored(page)).toEqual(before);
  await expect(page.locator('[data-battle-targeted]')).toHaveAttribute('data-art-actor',ally);
  await page.locator('[data-battle-close]').click();
  await expect(opener).toBeFocused();
  await expect(unitTarget).toBeHidden();
  await opener.click();await expect(select(page,'技の対象')).toHaveValue('');
  await select(page,'技の対象').selectOption(ally);
  await panel(page,'directive').click();
  await select(page,'任意指示').selectOption(ally);
  await select(page,'指示する技').selectOption('NRA_UNDEAD_GUARD');
  await select(page,'指示の対象').selectOption(ally);
  await expect(page.locator('[data-directive-draft]')).toContainText('SPは死霊が実行時に支払う');
  await panel(page,'status').click();await select(page,'状態を確認する対象').selectOption(ally);
  await panel(page,'skills').click();await expect(select(page,'技の対象')).toHaveValue(ally);
  await expect(page.locator('[data-battle-targeted]')).toHaveAttribute('data-art-actor',ally);
  await expect(page.locator('.nc-battle-skill-cost')).toContainText('指示あり');
  expect(await stored(page)).toEqual(before);
  await page.screenshot({path:info.outputPath('target-and-order.png')});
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
test('defeat offers actual recovery and a new attempt without granting rewards',async({page},info)=>{
  await start(page);
  for(let i=0;i<20&&(await stored(page)).combat!.phase!=='SETTLED';i++){
    await dispatch(page,'[data-command="NRA_HERO_ATTACK"]');await expect.poll(async()=>(await stored(page)).combat!.phase).not.toBe('AUTO_PENDING');
  }
  const down=await stored(page);expect(down.combat!.outcome).toBe('DEFEAT');expect(down.inventory.resourcesByOwner[down.identity.protagonistId].hp).toBe(0);
  await expect(page.getByRole('region',{name:'再挑戦の準備'})).toContainText('敗北後の立て直し');
  const revision=down.revision;await page.reload();expect((await stored(page)).revision).toBe(revision);
  await page.locator('[data-recovery-go="recovery"]').click();await expect(select(page,'準備のカテゴリ')).toHaveValue('recovery');
  expect((await stored(page)).revision).toBe(revision);
  await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
  const healed=await stored(page);expect(healed.inventory.resourcesByOwner[healed.identity.protagonistId].hp).toBeGreaterThan(0);
  await expect(page.locator('.no-notice')).toContainText('HP +'+healed.inventory.resourcesByOwner[healed.identity.protagonistId].hp);
  expect(healed.inventory.wallet).toEqual(down.inventory.wallet);expect(healed.ownership.opportunities).toEqual(down.ownership.opportunities);
  await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_FIRST');await hero(page);
  expect((await stored(page)).combat!.encounterId).not.toBe(down.combat!.encounterId);
  await proof(page,info,{defeatedRevision:revision,healedRevision:healed.revision,noRewardGranted:true});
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
    await page.locator('nav [data-tab="prep"]').click();
    await select(page,'準備のカテゴリ').selectOption('recovery');
    await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
    await page.locator('nav [data-tab="explore"]').click();
    await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await hero(page);
  }
  const before = await stored(page);
  expect(before.ownership.deployedIds).toHaveLength(3);
  const arena = page.locator('.nc-battle-art');
  await expect(arena).toBeInViewport({ratio:1});
  await expect(page.locator('.nb-order [data-role="ENEMY"]')).toBeInViewport({ratio:1});
  for (const id of before.ownership.deployedIds) {
    const unit = arena.locator(`[data-art-actor="${id}"]`);
    const res = before.inventory.resourcesByOwner[id];
    await expect(unit).toBeInViewport({ratio:1});
    await expect(unit.locator('[data-companion-vitals]')).toHaveText(`HP ${res.hp} SP ${res.sp}`);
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
test('retreat preserves the acquired individual and uses explicit return before recovery',async({page},info)=>{
  test.setTimeout(120000);await start(page,320,568);await win(page);
  const body=(await stored(page)).ownership.opportunities.find(o=>o.choice===null)!;await route(page,body.opportunityId+'_ACQUIRE');await route(page,'D1_SAFE');
  await page.locator('nav [data-tab="roster"]').click();await dispatch(page,'[data-roster-action="add"]');
  await page.locator('nav [data-tab="prep"]').click();await select(page,'準備のカテゴリ').selectOption('recovery');
  await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');await page.locator('nav [data-tab="explore"]').click();
  await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await hero(page);
  await dispatch(page,'[data-command="NRA_HERO_DEFEND"]');await hero(page);
  const owned=(await stored(page)).ownership.deployedIds[0];
  await panel(page,'directive').click();await select(page,'指示画面の項目').selectOption('policy');
  await select(page,'方針を変える死霊').selectOption(owned);await select(page,'この戦闘の自律方針').selectOption('GUARD');
  const policyDraft=(await stored(page)).revision;await expect(page.locator('[data-directive-draft]')).toContainText('方針を防護へ変更');
  await panel(page,'actions').click();expect((await stored(page)).revision).toBe(policyDraft);
  for(let i=0;i<24&&(await stored(page)).actors.undeadById[owned].dispersedExpeditionId===null;i++){
    await dispatch(page,'[data-command="NRA_HERO_DEFEND"]');await hero(page);
  }
  const fighting=await stored(page);expect(fighting.actors.undeadById[owned].dispersedExpeditionId).not.toBeNull();
  const dispersed=page.locator(`[data-art-actor="${owned}"] [data-companion-vitals]`);
  await expect(dispersed).toContainText('HP 0');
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
  expect(returned.inventory.resourcesByOwner).toEqual(retreated.inventory.resourcesByOwner);
  await page.locator('[data-recovery-go="recovery"]').click();await dispatch(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
  const recovered=await stored(page);expect(recovered.ownership.ownedIds).toEqual(fighting.ownership.ownedIds);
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
  await expect(page.locator('[data-directive-draft]')).toContainText('SPは死霊が実行時に支払う');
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
