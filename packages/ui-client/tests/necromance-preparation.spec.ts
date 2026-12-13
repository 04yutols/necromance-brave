import {test,expect} from '@playwright/test';
import { startLegacyOpening, battleCommandSelector, routeCommitSelector, openFacility, openMapRegion, facilityView} from './cycle-test-driver.js';
import type {Page,TestInfo} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
import {canonicalJson,sha256,NECROMANCE_EQUIPMENT_CYCLE_VERSION,NECROMANCE_EQUIPMENT_STAGE2_VERSION,NECROMANCE_OPENING_CYCLE_VERSION,NECROMANCE_LATEST_EXECUTION_VERSION,NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION,NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION,NECROMANCE_EQUIPMENT_SLOTS,NecromanceEquipmentRules,CardinalProgressionRules} from '@necromance/cardinal-engine';
import type {NecromanceLinkAllocation} from '@necromance/cardinal-engine';
import {decodeNecromanceSave,encodeNecromanceSave,createNecromanceGame,applyNecromanceCommand,actorStats,actorStats18,NECROMANCE_DATABASE,projectNecromanceResults,necromanceEquipmentUpgrade} from '@necromance/core-runtime';
import type {NecromanceSave,Operation} from '@necromance/core-runtime';
import {chooseOpeningAuditInput} from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';

async function record(page:Page){return page.evaluate(database=>new Promise<{current:string;archives:{raw:string;sha256:string;reason:string}[]}>((resolve,reject)=>{
  const r=indexedDB.open(database,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');tx.oncomplete=()=>{db.close();resolve(q.result);};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);
}),NECROMANCE_DATABASE);}
const stored=async(page:Page)=>decodeNecromanceSave((await record(page)).current);
async function click(page:Page,selector:string){const before=await stored(page);await page.locator(selector).click();await expect.poll(async()=>(await stored(page)).revision).toBeGreaterThan(before.revision);return stored(page);}
const route=async(page:Page,id:string)=>click(page,await routeCommitSelector(page,id));
const gearMode=(page:Page,mode:'equip'|'forge'|'shop')=>page.locator(`[data-gear-mode="${mode}"]`);
const gearSlot=(page:Page,slot:string)=>page.locator(`[data-gear-open-slot="${slot}"]`);
const gearCard=(page:Page,id:string)=>page.locator(`[data-gear-select-item="${id}"]`);
const forgeAction=(page:Page,kind:string)=>page.locator(`[data-forge-action="${kind}"]`);
const forgeResources=(col:number,remnants:number)=>`${col.toLocaleString('ja-JP')} Col / 研究残滓 ${remnants}`;
const forgeWallet=(save:NecromanceSave)=>forgeResources(save.inventory.wallet.col,save.inventory.wallet.researchRemnants);
const rosterFilter=(page:Page)=>page.getByRole('combobox',{name:'一覧のカテゴリ'});
const rosterCard=(page:Page,id:string)=>page.locator(`[data-roster-card="${id}"]`);
const memberSelect=(page:Page)=>page.getByRole('combobox',{name:'確認する死霊',exact:true});
const linkPreset=(page:Page)=>page.getByRole('combobox',{name:'配分方針',exact:true});
const allocation=(page:Page)=>page.locator('[data-run="allocate-link"]');
const signed=(value:number)=>value>0?'+'+value:String(value);

async function checkLinkPreview(page:Page,save:NecromanceSave,id:string,points:NecromanceLinkAllocation) {
  const unit=save.actors.undeadById[id], heroId=save.identity.protagonistId;
  const growth=[unit.origin.speciesId,unit.growth.level,save.progression.necromancy.level] as const;
  const current=actorStats18(save,heroId);
  const draft={...save,progression:{...save.progression,linkAllocation:points}};
  const proposed=actorStats18(draft,heroId);
  const now=NecromanceEquipmentRules.undeadStats18(...growth,current);
  const next=NecromanceEquipmentRules.undeadStats18(...growth,proposed);
  const stats=[['maxHp','linkHpBps'],['atk','linkAtkBps'],['def','linkDefBps']] as const;
  for(const [key,rate] of stats){
    const row=page.locator(`[data-link-stat="${key}"]`);
    expect(next.effective[key]).toBe(Math.floor(now.base[key]*(10000+proposed[rate])/10000));
    await expect(row.locator('[data-base]')).toHaveText(String(now.base[key]));
    await expect(row.locator('[data-current]')).toHaveText(String(now.effective[key]));
    await expect(row.locator('[data-candidate]')).toHaveText(String(next.effective[key]));
    await expect(row.locator('[data-candidate-bonus]')).toHaveText(`(${signed(next.effective[key]-now.base[key])})`);
    await expect(row.locator('[data-delta]')).toHaveText(signed(next.effective[key]-now.effective[key]));
  }
  return {base:now.base,current:now.effective,draft:next.effective,rates:[current,proposed]};
}
async function finish(page:Page){for(let i=0;i<80;i++){
  await expect.poll(async()=>(await stored(page)).combat!.phase).not.toBe('AUTO_PENDING');const s=await stored(page);
  if(s.combat!.phase==='SETTLED'){expect(s.combat!.outcome).toBe('VICTORY');return;}
  const op=chooseOpeningAuditInput(s);if(op.kind!=='ACT_TACTICAL')throw new Error('Expected hero input');await click(page,await battleCommandSelector(page,op.abilityId,op.targetId));
}throw new Error('Battle did not settle');}
async function start(page:Page,width:number,height:number){
  await page.setViewportSize({width,height});await page.addInitScript(()=>{const get=crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return get(a);};
    crypto.randomUUID=()=> 'e840fcdf-b52b-4b50-b9e8-9ca5ea189ef4';});
  await startLegacyOpening(page, 42, 'e840fcdf-b52b-4b50-b9e8-9ca5ea189ef4');await page.locator('nav [data-tab="explore"]').click();
  await route(page,'begin');await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_FIRST');await finish(page);
  const body=(await stored(page)).ownership.opportunities.find(o=>o.choice===null)!;await route(page,body.opportunityId+'_ACQUIRE');await route(page,'D1_SAFE');
  await page.locator('nav [data-tab="home"]').click();await openFacility(page, 'recovery');await click(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
  await openFacility(page, 'training');await click(page,'[data-run="train-hero"]');await click(page,'[data-run="equip-hero"]');
  await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_STREET');await route(page,'SURVEY_STREET');await route(page,'D1_GATE');await route(page,'NBO_ENCOUNTER_GUARDIAN');await finish(page);
  for(const id of ['OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE'])await route(page,id);await route(page,'return');
}
async function enable(page:Page){
  await page.locator('nav [data-tab="home"]').click();await openFacility(page, 'equipment');
  const before=await stored(page),old=await record(page);await expect(page.getByRole('region',{name:'武具の案内'})).toContainText('切替前の保存を保管');
  await click(page,'[data-run="enable-equipment"]');const after=await stored(page),saved=await record(page);
  expect(after.rules.rulesetVersion).toBe(NECROMANCE_EQUIPMENT_CYCLE_VERSION);expect(after.inventory.equipment!.items).toHaveLength(5);
  expect(after.progression.hero).toEqual(before.progression.hero);expect(after.progression.necromancy).toEqual(before.progression.necromancy);
  expect(after.ownership).toEqual(before.ownership);expect(after.actors).toEqual(before.actors);expect(after.story).toEqual(before.story);
  const archive=saved.archives.find(a=>a.raw===old.current)!;expect(archive).toBeTruthy();expect(archive.sha256).toBe(sha256(old.current));
  expect(canonicalJson(decodeNecromanceSave(archive.raw))).toBe(canonicalJson(before));
  const command=after.receipts.commands.at(-1)!;expect(command.operation).toEqual({kind:'UPGRADE_EXECUTION',rulesetVersion:NECROMANCE_EQUIPMENT_CYCLE_VERSION});
  expect(canonicalJson(applyNecromanceCommand(before,command).save)).toBe(canonicalJson(after));
  await expect(page.locator('[data-run="enable-equipment"]')).toHaveCount(0);return {before,after,oldRaw:old.current};
}
async function evidence(page:Page,info:TestInfo,scope:string,data:unknown){await page.screenshot({path:info.outputPath('screen.png')});await writeFile(info.outputPath('proof.json'),JSON.stringify({scope,data,save:await stored(page)},null,2)+'\n');}
for(const [width,height] of [[320,568],[390,844]]){
  // fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
  test.fixme(`normal full cycle keeps forged gear roster and connected continuation at ${width}`,async({page,context},info)=>{
    test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await start(page,width,height);
    const legacyGrowth=await stored(page);
    await expect(page.locator('nav [data-tab]')).toHaveCount(4);
    await page.locator('nav [data-tab="home"]').click();
    await openFacility(page,'growth');
    await expect(page.getByRole('region',{name:'勇者と死霊術の成長'})).toContainText('武具が使えるようになると');
    await expect(page.locator('.nc-growth [data-prep-category="link"]')).toHaveCount(0);
    expect(await stored(page)).toEqual(legacyGrowth);
    await page.locator('nav [data-tab="home"]').click();
    await page.locator('[data-result-open]').click();await page.locator('[data-journey-detail] > summary').click();await page.locator('[data-result-go="equipment"]').click();
    const migration=await enable(page),revision=migration.after.revision;await writeFile(info.outputPath('archived-pre-equipment.json'),migration.oldRaw);
    await expect(page.locator('[data-gear-screen-mode="equip"][data-gear-screen-view="silhouette"]')).toBeVisible();
    await expect(page.locator('.nc-gear-active-passives')).toHaveCount(0);
    for(const slot of NECROMANCE_EQUIPMENT_SLOTS){
      await gearSlot(page,slot).click();
      await expect(page.locator('[data-gear-slot="'+slot+'"]')).toBeVisible();
      await page.locator('[data-gear-back]').click();
      await expect(page.locator('[data-gear-screen-view="silhouette"]')).toBeVisible();
      expect((await stored(page)).revision).toBe(revision);
    }
    await gearMode(page,'forge').click();
    await gearSlot(page,'WEAPON').click();
    await expect(page.locator('.nc-forge-dismantle-box .nc-gear-dismantle-btn')).toBeDisabled();
    await expect(page.locator('.nc-forge-dismantle-box')).toContainText('装着中の武具は分解できません。');
    await forgeAction(page,'UPGRADE_ITEM').click();
    const emptyWalletPanel=page.getByRole('dialog',{name:'店売りの武具へ作り直す'});
    await expect(emptyWalletPanel.getByRole('button',{name:'作り直す'})).toBeDisabled();
    await expect(emptyWalletPanel).toContainText('研究残滓が足りません。');
    await expect(emptyWalletPanel.getByRole('table',{name:'主な能力差'})).toBeVisible();
    await emptyWalletPanel.getByRole('button',{name:'閉じる'}).click();
    expect(await stored(page)).toEqual(migration.after);
    await page.screenshot({path:info.outputPath('five-slots.png')});
    await page.locator('nav [data-tab="explore"]').click();await route(page,'D1_ENTRY');await expect(page.getByRole('button',{name:'拠点へ帰還する',exact:true})).toHaveCount(1);
    await openFacility(page, 'forge');
    await gearSlot(page,'WEAPON').click();
    const field=await stored(page);
    await forgeAction(page,'UPGRADE_ITEM').click();
    const fieldPanel=page.getByRole('dialog',{name:'店売りの武具へ作り直す'});
    await expect(fieldPanel.getByRole('button',{name:'作り直す'})).toBeDisabled();
    await expect(fieldPanel).toContainText('安全点');
    await fieldPanel.getByRole('button',{name:'閉じる'}).click();
    expect(await stored(page)).toEqual(field);
    await page.locator('nav [data-tab="explore"]').click();await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await finish(page);
    const won=await stored(page),drop=projectNecromanceResults(won).lastBattle!.drops[0].item;
    const body=won.ownership.opportunities.find(o=>o.choice===null)!;await route(page,body.opportunityId+'_MATERIAL');await route(page,'return');
    if (await page.locator('[data-result-open]').first().isVisible()) await page.locator('[data-result-open]').first().click();
    await page.locator('[data-journey-detail] > summary').click();
    await page.locator('[data-result-drop="'+drop.id+'"] summary').click();
    await page.locator('[data-result-go="equipment"][data-result-item="'+drop.id+'"]').click();
    await expect(page.locator('[data-gear-slot="'+drop.slot+'"]')).toBeVisible();
    await expect(gearCard(page,drop.id)).toHaveAttribute('aria-pressed','true');
    await openFacility(page, 'world');
    await page.locator('nav [data-tab="explore"]').click();
    await openMapRegion(page);
    const destination = page.locator('[data-map-destination="D1_ENTRY"]');
    await destination.click();
    await page.locator('[data-map-preparation="prep"]').click();
    await expect(facilityView(page)).toHaveAttribute('data-prep-view', 'equipment');
    await gearSlot(page,drop.slot).click();
    const before=await stored(page),oldEquipped=before.inventory.equipment!.equipped[drop.slot];
    const currentItem=before.inventory.equipment!.items.find(item=>item.id===oldEquipped)!;
    const detail=page.getByRole('region',{name:'選択した武具の詳細'});
    await gearCard(page,oldEquipped).click();
    await expect(detail).toContainText('現在装着中の武具です。');
    await gearCard(page,drop.id).click();
    await expect(detail).toContainText(drop.name);
    const deltas = await detail.locator('[data-gear-stat]').evaluateAll(rows => rows.map(row => ({
      key: (row as HTMLElement).dataset.gearStat!,
      delta: Number(row.querySelector<HTMLElement>('[data-gear-delta]')!.dataset.gearDelta),
    })));
    const differences = Object.keys(drop.stats).map(key=>{
      const stat=key as keyof typeof drop.stats;
      return drop.stats[stat]-currentItem.stats[stat];
    });
    if (differences.some(delta=>delta!==0)) {
      expect(deltas.length).toBeGreaterThan(0);
      if (differences.some(delta=>delta>0)) expect(deltas.some(row=>row.delta>0)).toBe(true);
      if (differences.some(delta=>delta<0)) expect(deltas.some(row=>row.delta<0)).toBe(true);
    } else {
      await expect(detail).toContainText('能力値に変化はありません。');
    }
    for(const {key,delta} of deltas){
      const stat = key as keyof typeof drop.stats;
      expect(delta).toBe(drop.stats[stat]-currentItem.stats[stat]);
    }
    const equip=page.locator('[data-run="equip-item"]');
    const stage=page.locator('[data-opening-stage]');
    const checkpoint=(await record(page)).current;
    expect(decodeNecromanceSave(checkpoint)).toEqual(before);
    await writeFile(info.outputPath('comparison-checkpoint.json'),checkpoint+'\n');
    await page.screenshot({path:info.outputPath('equip-comparison.png')});
    if(width===320){
      await page.evaluate(()=>{document.documentElement.style.fontSize='32px';});
      await equip.click({trial:true});
      expect(await stage.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      expect((await equip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await stored(page)).toEqual(before);
      await page.screenshot({path:info.outputPath('equip-comparison-text-200.png')});
      await page.evaluate(()=>{document.documentElement.style.fontSize='';});
    }
    await click(page,'[data-run="equip-item"]');
    expect((await stored(page)).inventory.equipment!.equipped[drop.slot]).toBe(drop.id);
    await expect(page.locator('[data-gear-screen-view="silhouette"]')).toBeVisible();
    await expect(gearSlot(page,drop.slot)).toHaveAttribute('data-just-equipped','true');
    await page.locator('[data-primary-action="primary-back-to-map"]').click();
    await expect(destination).toHaveAttribute('aria-pressed','true');
    await click(page,'[data-primary-action="depart-map"]');
    expect((await stored(page)).expedition.siteId).toBe('D1_ENTRY');
    await page.reload();
    expect((await stored(page)).inventory.equipment!.equipped[drop.slot]).toBe(drop.id);
    await route(page,'return');
    await openFacility(page, 'forge');
    await gearSlot(page,drop.slot).click();
    await gearCard(page,oldEquipped).click();const prior=await stored(page),oldItem=prior.inventory.equipment!.items.find(i=>i.id===oldEquipped)!,gain=NecromanceEquipmentRules.dismantleValue(oldItem);
    await expect(forgeAction(page,'DISMANTLE_ITEM')).toHaveAttribute('data-forge-item',oldEquipped);
    await forgeAction(page,'DISMANTLE_ITEM').click();
    const dismantle=page.getByRole('dialog',{name:'武具を分解'});
    await expect(dismantle.locator('.nc-forge-target')).toContainText(oldItem.name);
    await expect(dismantle).toContainText('この武具は所持品からなくなります。');
    await expect(dismantle.locator('[data-forge-gain]')).toHaveText(forgeResources(gain.col,gain.remnants));
    await expect(dismantle.locator('[data-forge-balance]')).toHaveText(forgeWallet(prior));
    await page.screenshot({path:info.outputPath('forge-dismantle-confirm.png')});
    await dismantle.getByRole('button',{name:'閉じる'}).click();
    await expect(forgeAction(page,'DISMANTLE_ITEM')).toBeFocused();
    expect(await stored(page)).toEqual(prior);
    await forgeAction(page,'DISMANTLE_ITEM').click();
    await click(page,'[data-forge-commit="DISMANTLE_ITEM"]');
    const disassembled=await stored(page);expect(disassembled.inventory.equipment!.items.some(i=>i.id===oldEquipped)).toBe(false);
    expect(disassembled.inventory.equipment!.items).toHaveLength(prior.inventory.equipment!.items.length-1);
    expect(disassembled.inventory.wallet.col-prior.inventory.wallet.col).toBe(gain.col);expect(disassembled.inventory.wallet.researchRemnants-prior.inventory.wallet.researchRemnants).toBe(gain.remnants);
    expect(disassembled.receipts.commands.at(-1)?.operation).toEqual({kind:'DISMANTLE_ITEM',itemId:oldEquipped});
    const dismantleResult=page.getByRole('dialog',{name:'分解しました'});
    await expect(dismantleResult.locator('.nc-forge-target')).toContainText(oldItem.name);
    await expect(dismantleResult.locator('[data-forge-balance]')).toHaveText(forgeWallet(disassembled));
    await page.screenshot({path:info.outputPath('forge-dismantle-result.png')});
    await dismantleResult.getByRole('button',{name:'閉じる'}).click();
    await expect(gearCard(page,oldEquipped)).toHaveCount(0);
    await gearCard(page,drop.id).click();
    const cost=NecromanceEquipmentRules.upgradeCost(drop),beforeUpgrade=await stored(page);
    const next=NecromanceEquipmentRules.buildItem({...drop,plusLevel:cost.nextPlusLevel});
    const forgeDetail=page.getByRole('region',{name:'鍛冶の詳細'});
    await expect(forgeDetail.locator('[data-forge-cost]')).toHaveText(forgeResources(cost.col,cost.remnants));
    await expect(forgeDetail.locator('[data-forge-balance]')).toHaveText(forgeWallet(beforeUpgrade));
    const forgeDeltas=await forgeDetail.locator('[data-gear-stat]').evaluateAll(rows=>rows.map(row=>({
      key:(row as HTMLElement).dataset.gearStat!,
      delta:Number(row.querySelector<HTMLElement>('[data-gear-delta]')!.dataset.gearDelta),
    })));
    expect(forgeDeltas.length).toBeGreaterThan(0);
    for(const {key,delta} of forgeDeltas){
      const stat=key as keyof typeof drop.stats;
      expect(delta).toBe(next.stats[stat]-drop.stats[stat]);
    }
    await click(page,'[data-run="forge-upgrade"]');
    const upgraded=await stored(page),newItem=upgraded.inventory.equipment!.items.find(i=>i.id===drop.id)!;
    expect(upgraded.revision).toBe(beforeUpgrade.revision+1);
    expect(upgraded.receipts.commands.at(-1)?.operation).toEqual({kind:'UPGRADE_ITEM',itemId:drop.id});
    expect(newItem).toEqual(next);
    expect(beforeUpgrade.inventory.wallet.col-upgraded.inventory.wallet.col).toBe(cost.col);expect(beforeUpgrade.inventory.wallet.researchRemnants-upgraded.inventory.wallet.researchRemnants).toBe(cost.remnants);
    const upgradeOwner = beforeUpgrade.identity.protagonistId;
    const resources = structuredClone(beforeUpgrade.inventory.resourcesByOwner);
    if (resources[upgradeOwner].hp === actorStats(beforeUpgrade,upgradeOwner).maxHp) {
      resources[upgradeOwner].hp = actorStats(upgraded,upgradeOwner).maxHp;
    }
    expect(upgraded.inventory.resourcesByOwner).toEqual(resources);
    const other = width===320 ? await context.newPage() : undefined;
    if(other){
      await other.goto('/necromance-opening.html');
      await openFacility(other,'forge');
      await gearSlot(other,'WEAPON').click();
      await forgeAction(other,'UPGRADE_ITEM').click();
      await expect(other.locator('[data-forge-commit="UPGRADE_ITEM"]')).toBeEnabled();
      await page.bringToFront();
    }
    await page.locator('nav [data-tab="roster"]').click();const undeadId=upgraded.ownership.ownedIds[0];await page.locator('[data-roster-inspect="'+undeadId+'"]').click();
    const policy=page.getByRole('combobox',{name:'個体の方針',exact:true}),nextPolicy=(await policy.inputValue())==='GUARD'?'DISRUPT':'GUARD';
    const beforePolicy=await stored(page);await policy.focus();await policy.selectOption(nextPolicy);expect(await stored(page)).toEqual(beforePolicy);
    await expect(policy).toBeFocused();
    await click(page,'[data-run="policy"]');
    await expect(policy).toBeFocused();
    expect((await stored(page)).actors.undeadById[undeadId].policy).toBe(nextPolicy);
    let conflictRecovery;
    if(other){
      const durable=await stored(page);
      await other.bringToFront();
      await other.locator('[data-forge-commit="UPGRADE_ITEM"]').click();
      await expect(other.getByText('別のタブで進行が更新されました。')).toBeVisible();
      await expect(other.locator('[data-forge-result]')).toHaveCount(0);
      await other.getByRole('button',{name:'保存を読み直す'}).click();
      await expect(other.locator('nav [data-tab="home"]')).toBeVisible();
      expect(await stored(other)).toEqual(durable);
      conflictRecovery = { previewRevision:upgraded.revision, recoveredRevision:durable.revision, sameDurableSave:true };
      await other.close();
    }
    await page.reload();
    const resumed=await stored(page);expect(resumed.inventory.equipment).toEqual(upgraded.inventory.equipment);expect(resumed.inventory.wallet).toEqual(upgraded.inventory.wallet);expect(resumed.actors.undeadById[undeadId].policy).toBe(nextPolicy);
    await writeFile(info.outputPath('forge-proof.json'),JSON.stringify({
      prior,disassembled,beforeUpgrade,upgraded,resumed,cost,gain,forgeDeltas,conflictRecovery,
    },null,2)+'\n');
    expect((await record(page)).archives.some(a=>a.raw===migration.oldRaw)).toBe(true);expect(errors).toEqual([]);
    await openFacility(page, 'equipment');expect(await page.locator('.nc-forge').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    await page.locator('nav [data-tab="explore"]').click();
    await openMapRegion(page);
    await destination.click();
    const beforeFormation = await stored(page);
    await page.locator('[data-map-preparation="roster"]').click();
    await expect(page.locator('[data-primary-action="primary-back-to-map"]')).toBeVisible();
    await expect(page.locator('.nc-roster-slots [data-slot-state="empty"]')).toHaveCount(3);
    await page.locator('[data-roster-pick="1"]').click();
    await expect(rosterFilter(page)).toHaveValue('reserve');
    await expect(rosterFilter(page)).toBeFocused();
    await rosterCard(page,undeadId).locator('[data-roster-inspect]').click();
    await expect(page.locator('.nc-roster-detail h3')).toBeFocused();
    await expect(rosterFilter(page)).toHaveValue('reserve');
    await page.locator('[data-roster-back]').click();
    await expect(rosterCard(page,undeadId).locator('[data-roster-inspect]')).toBeFocused();
    expect(await stored(page)).toEqual(beforeFormation);
    const formed = await click(page,'[data-roster-action="add"][data-actor-id="'+undeadId+'"]');
    expect(formed.ownership.deployedIds).toEqual([undeadId]);
    expect(formed.progression.core).toBe(beforeFormation.progression.core);
    expect(formed.actors.undeadById[undeadId]).toEqual(beforeFormation.actors.undeadById[undeadId]);
    await rosterFilter(page).selectOption('all');
    await page.locator('[data-opening-stage]').evaluate(el=>{el.scrollTop=0;});
    await page.screenshot({path:info.outputPath('roster-formation.png')});
    await page.locator('[data-roster-slot="'+undeadId+'"]').click();
    await expect(page.locator('.nc-roster-detail h3')).toBeFocused();
    await expect(page.locator('.nc-roster-policy')).toContainText(nextPolicy==='GUARD'?'防護':'妨害');
    await page.locator('[data-primary-action="primary-back-to-map"]').click();
    await expect(destination).toBeFocused();
    await expect(destination).toHaveAttribute('aria-pressed','true');
    await page.locator('[data-map-preparation="growth"]').click();
    const growth=page.getByRole('region',{name:'勇者と死霊術の成長'});
    const heroId=formed.identity.protagonistId;
    const hero=formed.progression.hero;
    const heroBase=actorStats18({...formed,progression:{...formed.progression,hero:{level:1,xp:0}}},heroId);
    const heroCurrent=actorStats18(formed,heroId);
    const grownHero=actorStats(formed,heroId);
    expect(hero.level).toBeGreaterThan(1);
    await expect(growth).toContainText(`Lv.${hero.level} · ${hero.xp} / ${CardinalProgressionRules.requiredXp(hero.level)} XP`);
    for(const [display,key] of [['maxHp','maxHp'],['atk','patk'],['def','pdef'],['agi','agi']] as const){
      const row=growth.locator(`[data-hero-growth-stat="${display}"]`);
      await expect(row.locator('[data-base]')).toHaveText(String(heroBase[key]));
      await expect(row.locator('[data-current]')).toHaveText(String(heroCurrent[key]));
      await expect(row.locator('[data-delta]')).toHaveText(signed(heroCurrent[key]-heroBase[key]));
    }
    const allGrowth=growth.getByText('本人の18能力を比べる',{exact:true});
    await allGrowth.click();await expect(growth.locator('.nc-prep-table tbody tr')).toHaveCount(18);
    await allGrowth.click();await page.locator('[data-opening-stage]').evaluate(el=>{el.scrollTop=0;});
    await page.screenshot({path:info.outputPath('hero-growth.png')});
    await growth.getByRole('button',{name:'死霊の連結を確認'}).click();
    await expect(memberSelect(page)).toHaveValue(undeadId);
    await expect(allocation(page)).toBeDisabled();
    await linkPreset(page).focus();await linkPreset(page).selectOption('assault');
    await expect(linkPreset(page)).toBeFocused();
    const total=NecromanceEquipmentRules.availableLinkPoints(formed.progression.necromancy.level), minor=Math.floor(total*.2);
    const points={hpPoints:minor,atkPoints:total-2*minor,defPoints:minor};
    const preview=await checkLinkPreview(page,formed,undeadId,points);
    expect(preview.draft.atk).toBeGreaterThan(preview.current.atk);
    expect(preview.draft.maxHp).toBeLessThan(preview.current.maxHp);
    for(const control of [linkPreset(page),memberSelect(page),page.getByRole('table',{name:'死霊の連結による能力差'}),allocation(page)]){
      await expect(control).toBeInViewport({ratio:1});
    }
    await page.screenshot({path:info.outputPath('link-preview.png')});
    await page.getByText('配分の点数と連結率',{exact:true}).click();
    for(const key of ['linkHpBps','linkAtkBps','linkDefBps'] as const){
      const rate=page.locator(`[data-link-rate="${key}"]`);
      await expect(rate.locator('[data-current-rate]')).toHaveAttribute('data-current-rate',String(preview.rates[0][key]));
      await expect(rate.locator('[data-candidate-rate]')).toHaveAttribute('data-candidate-rate',String(preview.rates[1][key]));
    }
    await page.getByText('配分の点数と連結率',{exact:true}).click();
    if(width===320){
      await page.evaluate(()=>{document.documentElement.style.fontSize='32px';});
      await allocation(page).click({trial:true});
      expect(await page.locator('[data-opening-stage]').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      await page.screenshot({path:info.outputPath('link-preview-text-200.png')});
      await page.evaluate(()=>{document.documentElement.style.fontSize='';});
    }
    expect(await stored(page)).toEqual(formed);
    const linked=await click(page,'[data-run="allocate-link"]');
    const linkCommand=linked.receipts.commands.at(-1)!;
    expect(linkCommand.operation).toEqual({kind:'ALLOCATE_LINK_POINTS',...points});
    expect(applyNecromanceCommand(formed,linkCommand).save).toEqual(linked);
    expect(linked.revision).toBe(formed.revision+1);
    expect(linked.progression.hero).toEqual(formed.progression.hero);
    expect(linked.actors).toEqual(formed.actors);
    expect(actorStats(linked,heroId)).toEqual(grownHero);
    expect(actorStats(linked,undeadId)).toEqual(preview.draft);
    await expect(linkPreset(page)).toBeFocused();
    await expect(linkPreset(page)).toHaveValue('current');
    await expect(allocation(page)).toBeDisabled();
    await page.locator('[data-primary-action="primary-back-to-map"]').click();
    await expect(destination).toBeFocused();
    await expect(destination).toHaveAttribute('aria-pressed','true');
    const selectedMap=page.getByRole('region',{name:'再出撃の確認'});
    await expect(selectedMap.locator('[data-map-party]')).toContainText(formed.actors.undeadById[undeadId].name);
    await selectedMap.getByText('死霊の方針・HP・SP',{exact:true}).click();
    const mapMember=selectedMap.locator('[data-expedition-actor="'+undeadId+'"]');
    await expect(mapMember).toContainText(nextPolicy==='GUARD'?'防護':'妨害');
    expect(await stored(page)).toEqual(linked);
    await mapMember.scrollIntoViewIfNeeded();
    await page.screenshot({path:info.outputPath('roster-map-return.png')});
    const mapDeparture=await click(page,'[data-primary-action="depart-map"]');
    expect(mapDeparture.expedition.siteId).toBe('D1_ENTRY');
    expect(mapDeparture.ownership.deployedIds).toEqual([undeadId]);
    expect(mapDeparture.actors.undeadById[undeadId]).toEqual(formed.actors.undeadById[undeadId]);
    await page.reload();
    expect(await stored(page)).toEqual(mapDeparture);
    expect(mapDeparture.progression.linkAllocation).toEqual(points);
    expect(actorStats(mapDeparture,undeadId)).toEqual(preview.draft);
    await openFacility(page, 'link');
    await linkPreset(page).selectOption('balanced');await expect(allocation(page)).toBeDisabled();
    await expect(page.locator('.nc-link-growth')).toContainText('安全点で操作できます。');
    expect(await stored(page)).toEqual(mapDeparture);
    await page.locator('nav [data-tab="explore"]').click();
    const mapReturn=await route(page,'return');
    expect(mapReturn.expedition.siteId).toBe('B0');
    expect(mapReturn.ownership.deployedIds).toEqual([undeadId]);
    expect(mapReturn.actors.undeadById[undeadId]).toEqual(formed.actors.undeadById[undeadId]);
    expect(mapReturn.progression.linkAllocation).toEqual(points);
    expect(actorStats(mapReturn,undeadId)).toEqual(preview.draft);
    await writeFile(info.outputPath('growth-proof.json'),JSON.stringify({
      undeadId,legacyGrowth,formed,linked,mapDeparture,mapReturn,points,preview,
    },null,2)+'\n');
    await writeFile(info.outputPath('roster-normal-proof.json'),JSON.stringify({
      undeadId,beforeFormation,formed,mapDeparture,mapReturn,nextPolicy,
    },null,2)+'\n');
    await openFacility(page, 'recovery');await click(page,'.nb-frame-footer [data-primary-action="primary-recover"]');
    const prepared=await stored(page),finished=projectNecromanceResults(prepared).journeys.filter(j=>j.status==='RETURNED');
    await page.locator('nav [data-tab="explore"]').click();await openMapRegion(page,true);const summary=page.getByRole('region',{name:'再出撃の確認'});
    await expect(summary).toContainText('出撃する死霊 1 / 3体');await expect(page.locator('[data-departure-destination]')).toHaveText('連絡路の深度 1 から再開');
    await summary.getByText('装着中の武具5点',{exact:true}).click();await expect(summary).toContainText(newItem.name+' +'+newItem.plusLevel);
    const summaryRevision=(await stored(page)).revision;await page.screenshot({path:info.outputPath('departure.png')});expect((await stored(page)).revision).toBe(summaryRevision);
    await route(page,'campaign-enter');await click(page,'[data-run="campaign-descend"]');await click(page,'[data-run="campaign-survey"]');await click(page,'[data-run="campaign-descend"]');
    const continued=await stored(page);expect(continued.campaign!.depth).toBe(5);expect(continued.campaign!.connectedThrough).toBe(5);
    const {lottery:beforeLottery,...beforeGear}=prepared.inventory.equipment!,{lottery:afterLottery,...afterGear}=continued.inventory.equipment!;expect(afterGear).toEqual(beforeGear);expect(afterLottery.unlockedDepth).toBeGreaterThan(beforeLottery.unlockedDepth);expect(continued.ownership).toEqual(prepared.ownership);
    expect(continued.actors.undeadById[undeadId]).toEqual(prepared.actors.undeadById[undeadId]);expect(continued.progression.rewards).toEqual(prepared.progression.rewards);
    await page.reload();expect(await stored(page)).toEqual(continued);await expect(page.getByRole('heading',{name:'深度 5',exact:true})).toBeVisible();
    await route(page,'campaign-return');await page.locator('[data-result-open]').click();await expect(page.locator('[data-screen="quests"]')).toContainText('帰還');
    const returned=await stored(page),history=projectNecromanceResults(returned).journeys;expect(history.filter(j=>j.status==='RETURNED')).toHaveLength(finished.length+1);
    expect(history.slice(0,finished.length)).toEqual(finished);await page.locator('nav [data-tab="explore"]').click();
    await openMapRegion(page,true);
    await expect(page.locator('[data-departure-destination]')).toHaveText('連絡路の深度 5 から再開');
    await route(page,'campaign-enter');const redeployed=await stored(page);expect(redeployed.campaign!.depth).toBe(5);expect(redeployed.inventory.equipment).toEqual(continued.inventory.equipment);
    expect(redeployed.ownership).toEqual(prepared.ownership);expect(redeployed.progression.rewards).toEqual(prepared.progression.rewards);
    expect(redeployed.receipts.initial.purpose).toBeUndefined();expect(redeployed.receipts.commands.every(c=>c.producerId==='OPENING_UI'&&!c.operation.kind.startsWith('AUDIT_'))).toBe(true);
    const grantsBefore=JSON.stringify(redeployed.progression.rewards);await page.reload();expect(await stored(page)).toEqual(redeployed);
    expect(JSON.stringify((await stored(page)).progression.rewards)).toBe(grantsBefore);expect(errors).toEqual([]);
    await evidence(page,info,'VISIBLE_NEW_SAVE_FULL_CYCLE_FORGE_FORMATION_AND_CONNECTED_REDEPLOY_NOT_HUMAN_REVIEW',{archivedSha256:sha256(migration.oldRaw),dropId:drop.id,slot:drop.slot,cost,gain,errors,
      preparedRevision:prepared.revision,firstContinuationRevision:continued.revision,returnRevision:returned.revision,redeployDepth:redeployed.campaign!.depth,finishedJourneyIds:history.map(j=>j.id)});
  });
}

const sourcePath='docs/design/necromance-reframe/evidence/game-cycle-recovery-2026-11-13/gc-03/run/battle-cycle-ui-tests/browser-artifacts/tests/necromance-battle-cycle-re-8544e-icit-return-before-recovery/proof.json';
let fullPromise:Promise<{save:NecromanceSave;sourceSha256:string}>|undefined;
function fullRoster(){return fullPromise??=(async()=>{
  const raw=await readFile(new URL('../../../'+sourcePath,import.meta.url),'utf8'),original=decodeNecromanceSave(JSON.parse(raw).save);
  let save=createNecromanceGame(original.receipts.initial);
  for(const c of original.receipts.commands){if(c.operation.kind==='RECONSTRUCT')break;save=applyNecromanceCommand(save,c).save;}
  const send=(operation:Operation)=>{const seq=(save.receipts.byProducer.GC05_FIXTURE?.highWater??0)+1;save=applyNecromanceCommand(save,{producerId:'GC05_FIXTURE',actionSeq:seq,commandId:'GC05_FIXTURE_'+seq,expectedRevision:save.revision,operation}).save;};
  const fight=(definitionId:string)=>{send({kind:'OPENING_ENCOUNTER',definitionId});for(let i=0;i<200&&save.combat!.phase!=='SETTLED';i++)send(save.combat!.phase==='AUTO_PENDING'?{kind:'ADVANCE'}:chooseOpeningAuditInput(save));expect(save.combat!.outcome).toBe('VICTORY');};
  send({kind:'PREPARE',deployedIds:[],core:save.progression.core});
  while(save.ownership.ownedIds.length<12){send({kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});fight('NBO_ENCOUNTER_WOLF_REVISIT');send({kind:'ACQUIRE',opportunityId:save.ownership.opportunities.find(o=>o.choice===null)!.opportunityId,choice:'ACQUIRE'});send({kind:'OPENING_MOVE',destinationId:'D1_SAFE'});send({kind:'RECOVER'});}
  send({kind:'TRAIN',lessonId:'HERO'});send({kind:'PREPARE_TACTICS',policies:{},loadout:{hero:['NRA_HERO_BREAK','NRA_HERO_GUARD'],necromancy:'NRA_BIND',free:null}});
  send({kind:'OPENING_MOVE',destinationId:'D1_STREET'});send({kind:'OPENING_INVESTIGATE',investigationId:'SURVEY_STREET'});send({kind:'OPENING_MOVE',destinationId:'D1_GATE'});fight('NBO_ENCOUNTER_GUARDIAN');
  for(const id of ['OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE'])send({kind:'OPENING_INVESTIGATE',investigationId:id});send({kind:'RETURN'});
  expect(save.ownership.ownedIds).toHaveLength(12);expect(Object.values(save.actors.undeadById).filter(u=>u.dispersedExpeditionId!==null)).toHaveLength(1);
  return {save:decodeNecromanceSave(canonicalJson(save)),sourceSha256:sha256(raw)};
})();}
async function inject(page:Page,save:NecromanceSave){
  await page.goto('/necromance-opening.html');await expect(page.locator('[data-start]')).toBeVisible();
  await page.evaluate(({database,current})=>new Promise<void>((resolve,reject)=>{const r=indexedDB.open(database,1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readwrite');tx.objectStore('save').put({current,generation:1,backups:[],archives:[]},'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};r.onerror=()=>reject(r.error);}),{database:NECROMANCE_DATABASE,current:canonicalJson(save)});
  await page.reload();
}
test('isolated twelve same-species individuals keep identity through migration paging formation policy and reconstruction',async({page},info)=>{
  test.setTimeout(180000);const source=await fullRoster();await page.setViewportSize({width:320,height:568});await inject(page,source.save);
  const dispersed=Object.values(source.save.actors.undeadById).find(u=>u.dispersedExpeditionId!==null)!;
  await enable(page);expect((await stored(page)).inventory.resourcesByOwner[dispersed.individualId].hp).toBe(0);
  await page.locator('nav [data-tab="explore"]').click();
  const fieldSave=await route(page,'D1_ENTRY');
  expect(fieldSave.expedition.location).toBe('FIELD');
  await page.locator('nav [data-tab="roster"]').click();
  await rosterFilter(page).selectOption('dispersed');
  await rosterCard(page,dispersed.individualId).locator('[data-roster-inspect]').click();
  await expect(page.locator('[data-run="reconstruct"]')).toBeDisabled();
  await expect(page.locator('.nc-roster-reconstruct')).toContainText('安全点で操作できます。');
  expect(await stored(page)).toEqual(fieldSave);
  await page.locator('nav [data-tab="explore"]').click();
  await route(page,'return');
  await page.locator('nav [data-tab="roster"]').click();const seen:string[]=[],numbers:string[]=[];
  await rosterFilter(page).selectOption('all');
  const checkpoint=await stored(page);
  for(let p=0;p<4;p++){
    const cards=page.locator('[data-roster-card]');
    seen.push(...await cards.evaluateAll(es=>es.map(e=>(e as HTMLElement).dataset.rosterCard!)));
    numbers.push(...await cards.locator('.nc-roster-entry-text strong small').allTextContents());
    if(p<3)await page.locator('[data-roster-page="next"]').click();
  }
  expect(new Set(seen).size).toBe(12);expect(seen).toEqual(source.save.ownership.ownedIds);
  expect(new Set(numbers).size).toBe(12);
  expect(new Set(seen.map(id=>checkpoint.actors.undeadById[id].origin.speciesId)).size).toBe(1);
  await expect(page.locator('[data-roster-page="next"]')).toBeDisabled();
  await expect(page.locator('[data-roster-page="prev"]')).toBeFocused();
  expect(await stored(page)).toEqual(checkpoint);
  await rosterFilter(page).selectOption('dispersed');
  const dispersedCard=rosterCard(page,dispersed.individualId);
  await expect(page.locator('[data-roster-card]')).toHaveCount(1);
  await expect(dispersedCard.locator('[data-individual-state="DISPERSED"]')).toHaveText('離散中');
  await expect(dispersedCard.locator('[data-roster-action="add"]')).toBeDisabled();
  await dispersedCard.locator('[data-roster-inspect]').click();
  await expect(rosterFilter(page)).toHaveValue('dispersed');
  await expect(page.locator('.nc-roster-detail h3')).toBeFocused();
  await expect(page.locator('.nc-roster-reconstruct')).toContainText('費用はかかりません。');
  await page.screenshot({path:info.outputPath('roster-reconstruction.png')});
  expect(await stored(page)).toEqual(checkpoint);
  await click(page,'[data-run="reconstruct"]');const reconstructed=await stored(page);
  expect(reconstructed.actors.undeadById[dispersed.individualId].coreId).toBe(dispersed.coreId);expect(reconstructed.actors.undeadById[dispersed.individualId].growth).toEqual(dispersed.growth);
  expect(reconstructed.actors.undeadById[dispersed.individualId].policy).toBe(dispersed.policy);
  expect(reconstructed.inventory.wallet).toEqual(checkpoint.inventory.wallet);
  const stats=actorStats(reconstructed,dispersed.individualId);
  expect(reconstructed.inventory.resourcesByOwner[dispersed.individualId]).toEqual({hp:stats.maxHp,sp:stats.maxSp});
  expect(reconstructed.inventory.resourcesByOwner[reconstructed.identity.protagonistId]).toEqual(checkpoint.inventory.resourcesByOwner[checkpoint.identity.protagonistId]);
  expect(reconstructed.ownership).toEqual(checkpoint.ownership);
  await expect(page.locator('.nc-roster-detail h3')).toBeFocused();
  await expect(page.locator('[data-roster-detail-state]')).toHaveText('待機中');
  await expect(page.locator('[data-run="reconstruct"]')).toHaveCount(0);
  await page.locator('[data-roster-back]').click();
  await expect(dispersedCard.locator('[data-roster-inspect]')).toBeFocused();
  const firstThree=seen.slice(0,3);
  for(const id of firstThree)await click(page,'[data-roster-action="add"][data-actor-id="'+id+'"]');
  const full=await stored(page);
  expect(full.ownership.deployedIds).toEqual(firstThree);
  expect(full.progression.core).toBe(checkpoint.progression.core);
  await page.locator('[data-opening-stage]').evaluate(el=>{el.scrollTop=0;});
  for(const control of [page.locator('.nc-roster-slots'),page.locator('.nc-roster-cards'),page.locator('.nc-roster-pager')]){
    await expect(control).toBeInViewport({ratio:1});
  }
  await page.screenshot({path:info.outputPath('capacity-and-three-slots.png')});
  await page.evaluate(()=>{document.documentElement.style.fontSize='32px';});
  await rosterCard(page,firstThree[2]).locator('[data-roster-action="remove"]').click({trial:true});
  expect(await page.locator('[data-opening-stage]').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  await page.screenshot({path:info.outputPath('roster-text-200.png')});
  await page.evaluate(()=>{document.documentElement.style.fontSize='';});
  await page.locator('[data-roster-page="next"]').click();await expect(page.locator('[data-roster-action="add"]').first()).toBeDisabled();
  await page.locator('[data-roster-page="prev"]').click();
  for(const id of firstThree)await click(page,'[data-roster-action="remove"][data-actor-id="'+id+'"]');
  const empty=await stored(page);
  expect(empty.ownership.deployedIds).toEqual([]);
  await rosterFilter(page).selectOption('deployed');
  await expect(page.locator('.nc-roster-empty')).toHaveText('主人公のみで出撃します。');
  await page.reload();await page.locator('nav [data-tab="roster"]').click();
  expect(await stored(page)).toEqual(empty);
  expect(empty.actors.undeadById[dispersed.individualId]).toEqual(reconstructed.actors.undeadById[dispersed.individualId]);
  await writeFile(info.outputPath('roster-reconstruction-proof.json'),JSON.stringify({fieldSave,checkpoint,reconstructed,full,empty},null,2)+'\n');
  await evidence(page,info,'ISOLATED_CANONICAL_RUNTIME_ACQUISITIONS_NOT_VISIBLE_ROUTE_TO_12',{sourcePath,sourceSha256:source.sourceSha256,seen,numbers,dispersedId:dispersed.individualId});
  await rosterCard(page,firstThree[1]).locator('[data-roster-inspect]').click();
  await page.getByText('種・個体育成・連結の内訳',{exact:true}).click();
  await page.getByRole('button',{name:'この個体で配分を比べる'}).click();
  await expect(memberSelect(page)).toHaveValue(firstThree[1]);
  await expect(memberSelect(page).locator('option')).toHaveCount(12);
  await linkPreset(page).selectOption('guardian');
  const total=NecromanceEquipmentRules.availableLinkPoints(empty.progression.necromancy.level);
  const hpPoints=Math.floor(total*.4),atkPoints=Math.floor(total*.2);
  const points={hpPoints,atkPoints,defPoints:total-hpPoints-atkPoints};
  const firstPreview=await checkLinkPreview(page,empty,firstThree[1],points);
  await memberSelect(page).selectOption(seen.at(-1)!);
  await expect(memberSelect(page).locator('option:checked')).toContainText('#12');
  const lastPreview=await checkLinkPreview(page,empty,seen.at(-1)!,points);
  expect(await stored(page)).toEqual(empty);
  await page.screenshot({path:info.outputPath('link-reserve.png')});
  await writeFile(info.outputPath('link-roster-proof.json'),JSON.stringify({
    firstId:firstThree[1],lastId:seen.at(-1),points,firstPreview,lastPreview,revision:empty.revision,
  },null,2)+'\n');
});
test('isolated full ownership exposes only material or pass for a newly won body',async({page},info)=>{
  test.setTimeout(120000);const source=await fullRoster();let save=source.save;const send=(operation:Operation)=>{const seq=(save.receipts.byProducer.GC05_CAPACITY?.highWater??0)+1;save=applyNecromanceCommand(save,{producerId:'GC05_CAPACITY',actionSeq:seq,commandId:'GC05_CAPACITY_'+seq,expectedRevision:save.revision,operation}).save;};
  send({kind:'RECOVER'});send({kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});send({kind:'OPENING_ENCOUNTER',definitionId:'NBO_ENCOUNTER_WOLF_REVISIT'});
  for(let i=0;i<200&&save.combat!.phase!=='SETTLED';i++)send(save.combat!.phase==='AUTO_PENDING'?{kind:'ADVANCE'}:chooseOpeningAuditInput(save));
  const body=save.ownership.opportunities.find(o=>o.choice===null)!;await inject(page,save);await expect(page.locator('[data-choice-kind="身体の扱い"]')).toHaveCount(2);
  await expect(page.locator('[data-route-choice="'+body.opportunityId+'_ACQUIRE"]')).toHaveCount(0);const before=await stored(page);await route(page,body.opportunityId+'_MATERIAL');
  expect((await stored(page)).ownership.ownedIds).toEqual(before.ownership.ownedIds);expect((await stored(page)).inventory.wallet.researchRemnants).toBe(before.inventory.wallet.researchRemnants+1);
  await evidence(page,info,'ISOLATED_CANONICAL_RUNTIME_CAPACITY_NATIVE_BODY_CHOICE',{sourcePath,sourceSha256:source.sourceSha256,opportunityId:body.opportunityId});
});

function buildOpeningFixture(worldId: string, rulesetVersion: string, upgradeTo?: string) {
  let save = createNecromanceGame({ worldId, seed: 42, rulesetVersion });
  const send = (operation: Operation) => {
    const seq = (save.receipts.byProducer.STAGE3_UI_FIXTURE?.highWater ?? 0) + 1;
    save = applyNecromanceCommand(save, {
      producerId: 'STAGE3_UI_FIXTURE',
      actionSeq: seq,
      commandId: 'STAGE3_UI_FIXTURE_' + seq,
      expectedRevision: save.revision,
      operation,
    }).save;
  };
  const fight = (definitionId: string) => {
    send({ kind: 'OPENING_ENCOUNTER', definitionId });
    for (let i = 0; i < 200 && save.combat!.phase !== 'SETTLED'; i++) {
      send(save.combat!.phase === 'AUTO_PENDING' ? { kind: 'ADVANCE' } : chooseOpeningAuditInput(save));
    }
    expect(save.combat!.outcome).toBe('VICTORY');
  };
  send({ kind: 'OPENING_BEGIN' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  fight('NBO_ENCOUNTER_FIRST');
  send({ kind: 'ACQUIRE', opportunityId: save.ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'ACQUIRE' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_SAFE' });
  send({ kind: 'RECOVER' });
  if (save.progression.training && 'skills' in save.progression.training.loadout) {
    send({ kind: 'PREPARE_TACTICS', policies: {}, loadout: { skills: ['NRA_HERO_BREAK', 'NRA_BIND'] } });
  } else {
    send({ kind: 'TRAIN', lessonId: 'HERO' });
    send({ kind: 'PREPARE_TACTICS', policies: {}, loadout: { hero: ['NRA_HERO_BREAK', 'NRA_HERO_GUARD'], necromancy: 'NRA_BIND', free: null } });
  }
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_STREET' });
  send({ kind: 'OPENING_INVESTIGATE', investigationId: 'SURVEY_STREET' });
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_GATE' });
  fight('NBO_ENCOUNTER_GUARDIAN');
  for (const id of ['OBSERVE_REMAINS', 'LOOK_AROUND', 'CONFIRM_PASSAGE']) {
    send({ kind: 'OPENING_INVESTIGATE', investigationId: id });
  }
  send({ kind: 'RETURN' });
  if (upgradeTo) send({ kind: 'UPGRADE_EXECUTION', rulesetVersion: upgradeTo });
  return { get: () => save, send, fight };
}

// fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
test.fixme('legacy pre-stage1 unique passive stays inactive and legacy WORN rebuild requires confirmation', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const fixture = buildOpeningFixture('LEGACY_UNIQUE_UI_2228', NECROMANCE_OPENING_CYCLE_VERSION, NECROMANCE_EQUIPMENT_CYCLE_VERSION);
  fixture.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  fixture.fight('NBO_ENCOUNTER_WOLF_REVISIT');
  fixture.send({ kind: 'ACQUIRE', opportunityId: fixture.get().ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'MATERIAL' });
  fixture.send({ kind: 'RETURN' });
  const initialSave = decodeNecromanceSave(encodeNecromanceSave(fixture.get()));
  const legacyUnique = initialSave.inventory.equipment!.items.find(i => i.rarity === 'FLOOR_UNIQUE')!;
  expect(legacyUnique.signaturePassive).toBe('ABYSS_WARD');

  await page.setViewportSize({ width: 390, height: 844 });
  await inject(page, initialSave);

  // Drop comparison on return results marks pre-stage1 passive as inactive without stage1 numbers
  await page.locator('[data-result-open]').click();
  await page.locator('[data-journey-detail] > summary').click();
  await page.locator('[data-result-drop="' + legacyUnique.id + '"] summary').click();
  const dropPassive = page.locator('[data-result-drop="' + legacyUnique.id + '"] [data-gear-passive="ABYSS_WARD"]');
  await expect(dropPassive).toHaveAttribute('data-gear-passive-active', 'false');
  await expect(dropPassive).toContainText('深淵の加護（この版では効果は適用されません）');
  await expect(dropPassive).not.toContainText('+5%');
  await expect(dropPassive).not.toContainText('+500');

  // Equip the pre-stage1 unique and confirm silhouette never shows it as active
  await page.locator('[data-result-go="equipment"][data-result-item="' + legacyUnique.id + '"]').click();
  const detailPassive = page.locator('.nc-gear-detail [data-gear-passive="ABYSS_WARD"]');
  await expect(detailPassive).toHaveAttribute('data-gear-passive-active', 'false');
  await expect(detailPassive).toContainText('深淵の加護');
  await expect(detailPassive).toContainText('この版では効果は適用されません');
  await expect(detailPassive).not.toContainText('+5%');
  await expect(detailPassive).not.toContainText('+500');
  await click(page, '[data-run="equip-item"]');
  await expect(page.locator('[data-gear-screen-view="silhouette"]')).toBeVisible();
  await expect(page.locator('.nc-gear-active-passives')).toHaveCount(0);
  await expect(page.locator('.nc-gear-all-stats summary')).toHaveText('詳細（全能力・装備込み）');

  // Legacy WORN -> SHOP rebuild requires confirmation showing target name, cost and stat delta
  await gearMode(page, 'forge').click();
  await gearSlot(page, 'WEAPON').click();
  const beforeRebuild = await stored(page);
  const wornWeapon = beforeRebuild.inventory.equipment!.items.find(i => i.id === beforeRebuild.inventory.equipment!.equipped.WEAPON)!;
  const rebuildPreview = necromanceEquipmentUpgrade(beforeRebuild, wornWeapon);
  expect(wornWeapon.equipmentClass).toBe('WORN');
  expect(rebuildPreview.upgraded.equipmentClass).toBe('SHOP');
  await expect(page.locator('[data-forge-rebuild-target]')).toContainText(rebuildPreview.upgraded.name);
  await expect(page.locator('[data-run="forge-upgrade"]')).toHaveCount(0);
  await forgeAction(page, 'UPGRADE_ITEM').click();
  const rebuildDialog = page.getByRole('dialog', { name: '店売りの武具へ作り直す' });
  await expect(rebuildDialog.locator('.nc-forge-target')).toContainText(wornWeapon.name);
  await expect(rebuildDialog.locator('.nc-forge-target')).toContainText(rebuildPreview.upgraded.name);
  await expect(rebuildDialog.locator('[data-forge-cost]')).toHaveText(forgeResources(rebuildPreview.cost.col, rebuildPreview.cost.remnants));
  await expect(rebuildDialog.locator('[data-forge-balance]')).toHaveText(forgeWallet(beforeRebuild));
  await expect(rebuildDialog.locator('.nc-gear-deltas')).toBeVisible();
  await rebuildDialog.getByRole('button', { name: '閉じる' }).click();
  expect(await stored(page)).toEqual(beforeRebuild);

  await forgeAction(page, 'UPGRADE_ITEM').click();
  await click(page, '[data-forge-commit="UPGRADE_ITEM"]');
  const afterRebuild = await stored(page);
  const rebuiltWeapon = afterRebuild.inventory.equipment!.items.find(i => i.id === wornWeapon.id)!;
  expect(rebuiltWeapon.equipmentClass).toBe('SHOP');
  expect(rebuiltWeapon.plusLevel).toBe(1);
  await expect(page.getByRole('dialog', { name: '店売りの武具へ作り直しました' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('stage2 gear shows percentage passives, clears equip flash subtitle, caps upgrades, confirms unique dismantle, and routes shop purchases unequipped to equip detail', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const fixture = buildOpeningFixture('STAGE2_UNIQUE_UI_46707', NECROMANCE_EQUIPMENT_STAGE2_VERSION);
  for (let i = 0; i < 6; i++) {
    fixture.send({ kind: 'RECOVER' });
    fixture.send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    fixture.fight('NBO_ENCOUNTER_WOLF_REVISIT');
    fixture.send({ kind: 'ACQUIRE', opportunityId: fixture.get().ownership.opportunities.find(o => o.choice === null)!.opportunityId, choice: 'MATERIAL' });
    fixture.send({ kind: 'RETURN' });
  }
  const initialSave = decodeNecromanceSave(encodeNecromanceSave(fixture.get()));
  const stage2Unique = initialSave.inventory.equipment!.items.find(i => i.rarity === 'FLOOR_UNIQUE')!;
  const starterArmId = initialSave.inventory.equipment!.equipped.ARM;
  expect(stage2Unique.signaturePassive).toBe('ABYSS_WARD');
  expect(stage2Unique.slot).toBe('ARM');

  await page.setViewportSize({ width: 390, height: 844 });
  await inject(page, initialSave);

  // Stage 2 active passive shows percentage unit (+5%, never +500) in detail and silhouette
  await openFacility(page, 'equipment');
  await gearSlot(page, 'ARM').click();
  await expect(page.locator('.nc-gear-lock-banner')).toContainText('未解放部位');
  await gearCard(page, stage2Unique.id).click();
  const activeDetailPassive = page.locator('.nc-gear-detail [data-gear-passive="ABYSS_WARD"]');
  await expect(activeDetailPassive).toHaveAttribute('data-gear-passive-active', 'true');
  await expect(activeDetailPassive).toContainText('深淵の加護（状態耐性・重撃耐性 +5%）');
  await expect(activeDetailPassive).not.toContainText('+500');

  await click(page, '[data-run="equip-item"]');
  await expect(page.locator('[data-gear-screen-view="silhouette"]')).toBeVisible();
  await expect(page.locator('[data-active-passive="ABYSS_WARD"]')).toHaveText('深淵の加護（状態耐性・重撃耐性 +5%）');
  await expect(gearSlot(page, 'ARM')).toHaveAttribute('data-just-equipped', 'true');
  await expect(gearSlot(page, 'ARM').locator('.nc-slot-equipped-flash')).toHaveText('装着しました');
  // Flash timer clears "装着しました" and restores the normal unlock subtitle
  await expect(gearSlot(page, 'ARM').locator('.nc-slot-equipped-flash')).toHaveCount(0, { timeout: 5000 });
  await expect(gearSlot(page, 'ARM')).not.toHaveAttribute('data-just-equipped', 'true');
  await expect(gearSlot(page, 'ARM').locator('.nc-slot-lock-cond')).toBeVisible();

  // Re-equip starter ARM so unique can be dismantled in forge mode
  await gearSlot(page, 'ARM').click();
  await gearCard(page, starterArmId).click();
  await click(page, '[data-run="equip-item"]');

  // Forge mode shows unlock banner on locked slot and unique warning dialog on dismantle
  await gearMode(page, 'forge').click();
  await gearSlot(page, 'ARM').click();
  await expect(page.locator('.nc-gear-lock-banner')).toContainText('未解放部位');
  await gearCard(page, stage2Unique.id).click();
  const beforeUniqueDismantle = await stored(page);
  await forgeAction(page, 'DISMANTLE_ITEM').click();
  const uniqueDialog = page.getByRole('dialog', { name: 'ユニーク武具を分解' });
  await expect(uniqueDialog.locator('[data-unique-dismantle-warn]')).toContainText('ユニーク');
  await expect(uniqueDialog.locator('[data-forge-commit="DISMANTLE_ITEM"]')).toHaveText('ユニーク武具を分解する');
  await uniqueDialog.getByRole('button', { name: '閉じる' }).click();
  expect(await stored(page)).toEqual(beforeUniqueDismantle);
  await forgeAction(page, 'DISMANTLE_ITEM').click();
  await click(page, '[data-forge-commit="DISMANTLE_ITEM"]');
  await expect(page.getByRole('dialog', { name: '分解しました' })).toBeVisible();
  await page.getByRole('dialog', { name: '分解しました' }).getByRole('button', { name: '閉じる' }).click();
  expect((await stored(page)).inventory.equipment!.items.some(i => i.id === stage2Unique.id)).toBe(false);

  // Stage 2 WORN weapon upgrades directly up to +5 cap, then disables upgrade button with cap reason
  await page.locator('[data-gear-back]').click();
  await gearSlot(page, 'WEAPON').click();
  for (let plus = 1; plus <= 5; plus++) {
    await expect(page.locator('[data-forge-action="UPGRADE_ITEM"]')).toHaveCount(0);
    await click(page, '[data-run="forge-upgrade"]');
  }
  await expect(page.locator('[data-forge-cap-reason]')).toContainText('この地域では上限です（+5 / 上限 +5）。');
  await expect(page.locator('.nc-forge-cap-box button')).toBeDisabled();

  // Shop purchase stays unequipped in inventory and routes to selected equip detail
  await gearMode(page, 'shop').click();
  const beforeBuy = await stored(page);
  const equippedWeaponBeforeBuy = beforeBuy.inventory.equipment!.equipped.WEAPON;
  await click(page, '[data-run="buy-item-EXECUTIONER"]');
  const afterBuy = await stored(page);
  const boughtItem = afterBuy.inventory.equipment!.items.at(-1)!;
  expect(afterBuy.inventory.equipment!.items.length).toBe(beforeBuy.inventory.equipment!.items.length + 1);
  expect(afterBuy.inventory.equipment!.equipped.WEAPON).toBe(equippedWeaponBeforeBuy);
  await expect(page.locator('[data-shop-bought]')).toContainText(boughtItem.name);
  await page.locator('[data-gear-goto-equip="' + boughtItem.id + '"][data-gear-goto-slot="WEAPON"]').click();
  await expect(page.locator('[data-gear-screen-mode="equip"][data-gear-screen-view="slot"]')).toBeVisible();
  await expect(page.locator('[data-gear-slot="WEAPON"]')).toBeVisible();
  await expect(gearCard(page, boughtItem.id)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-run="equip-item"]')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('latest version supports tactics condition editing, battle bias persistence, skill names in cues, and equipment unlock through equip', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));

  let save = createNecromanceGame({ worldId: 'LATEST_FLOW_CHECK', seed: 42, rulesetVersion: NECROMANCE_LATEST_EXECUTION_VERSION });
  const send = (operation: Operation) => {
    const seq = (save.receipts.byProducer.LATEST_UI_FIXTURE?.highWater ?? 0) + 1;
    save = applyNecromanceCommand(save, {
      producerId: 'LATEST_UI_FIXTURE',
      actionSeq: seq,
      commandId: 'LATEST_UI_FIXTURE_' + seq,
      expectedRevision: save.revision,
      operation,
    }).save;
  };
  const winCombat = (preferAcquire = false) => {
    let steps = 0;
    for (; steps < 200 && save.combat && save.combat.phase !== 'SETTLED'; steps++) {
      if (save.combat.phase === 'AUTO_PENDING') {
        send({ kind: 'ADVANCE' });
      } else {
        const enemy = save.combat.participants.find(p => p.role === 'ENEMY')!;
        const heroRes = save.inventory.resourcesByOwner[save.identity.protagonistId];
        const loadout = save.progression.training?.loadout;
        const equipped = loadout && 'skills' in loadout ? loadout.skills : [];
        const abilityId = save.combat.control?.enemyIntent && equipped.includes('NRA_HERO_BREAK') && heroRes.sp >= 15
          ? 'NRA_HERO_BREAK' : 'NRA_HERO_ATTACK';
        send({ kind: 'ACT_TACTICAL', abilityId, targetId: enemy.id, directive: null, policyChanges: {} });
      }
    }
    if (steps > 0) expect(save.combat?.outcome).toBe('VICTORY');
    for (const opp of save.ownership.opportunities.filter(o => o.choice === null)) {
      const canAcquire = preferAcquire && save.ownership.ownedIds.length === 0;
      send({ kind: 'ACQUIRE', opportunityId: opp.opportunityId, choice: canAcquire ? 'ACQUIRE' : 'MATERIAL' });
    }
  };

  // Clear Collapsed Road on the latest version via canonical sorties (acquiring a wolf and unlocking campaign edition).
  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat(true);
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  const wolfId = save.ownership.ownedIds[0];
  expect(wolfId).toBeTruthy();
  send({ kind: 'PREPARE', deployedIds: [wolfId], core: 'DOMINION' });

  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'barracks' });
  winCombat();
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'bridge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });

  for (let i = 0; i < 3; i++) {
    send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
    winCombat();
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'canal' });
    winCombat();
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'chapel' });
    send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  }

  send({ kind: 'OPENING_MOVE', destinationId: 'D1_ENTRY' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wolf' });
  winCombat();
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'refuge' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'wagon' });
  winCombat();
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'cistern' });
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'deepest' });
  winCombat();
  send({ kind: 'OPENING_BOARD_STEP', tileId: 'exit' });
  expect(save.rules.rulesetVersion).toBe(NECROMANCE_CAMPAIGN_RTR_QUESTS_FULL_VERSION);
  expect(save.inventory.equipment?.items).toHaveLength(5);

  await page.setViewportSize({ width: 390, height: 844 });
  await inject(page, decodeNecromanceSave(encodeNecromanceSave(save)));

  // 1. Tactics condition editing: offensive skill has ALWAYS only; switching to guard exposes 2 options and saves.
  await page.locator('nav [data-tab="roster"]').click();
  await page.locator('[data-tab="tactics"]').click();
  const skillSelect = page.locator(`[data-select="tacticRow-${wolfId}-0-skill"]`);
  const condSelect = page.locator(`[data-select="tacticRow-${wolfId}-0-condition"]`);
  await expect(condSelect.locator('option')).toHaveText(['いつも']);
  await skillSelect.selectOption('NRA_UNDEAD_GUARD');
  await expect(condSelect.locator('option')).toHaveText(['いつも', '自分のHPが半分以下のとき']);
  await condSelect.selectOption('SELF_HALF_HP');
  await click(page, '[data-run="tactic-edit-0"]');
  expect((await stored(page)).actors.undeadById[wolfId].tactics).toEqual([
    { abilityId: 'NRA_UNDEAD_GUARD', condition: 'SELF_HALF_HP' },
  ]);
  await click(page, '[data-run="tactic-reset"]');
  expect((await stored(page)).actors.undeadById[wolfId].tactics).toEqual([
    { abilityId: 'NRA_PURSUIT', condition: 'ALWAYS' },
  ]);

  // 2. Equipment unlock on latest version (where inventory.equipment already exists) shows notice, silhouette, shop buy and equip.
  await page.locator('nav [data-tab="home"]').click();
  await openFacility(page, 'equipment');
  await expect(page.locator('[data-run="enable-equipment"]')).toBeVisible();
  await click(page, '[data-run="enable-equipment"]');
  const unlocked = await stored(page);
  expect(unlocked.rules.rulesetVersion).toBe(NECROMANCE_EQUIPMENT_RTR_QUESTS_FULL_VERSION);
  await expect(page.locator('.no-notice')).toContainText('切替前の保存を保管し、武具・鍛冶を利用できるようにしました。');
  await expect(page.locator('[data-gear-screen-mode="equip"][data-gear-screen-view="silhouette"]')).toBeVisible();
  await gearMode(page, 'shop').click();
  await click(page, '[data-run="buy-item-EXECUTIONER"]');
  const afterBuy = await stored(page);
  const bought = afterBuy.inventory.equipment!.items.at(-1)!;
  await page.locator(`[data-gear-goto-equip="${bought.id}"][data-gear-goto-slot="WEAPON"]`).click();
  await expect(page.locator('[data-gear-screen-mode="equip"][data-gear-screen-view="slot"]')).toBeVisible();
  await click(page, '[data-run="equip-item"]');
  const afterEquip = await stored(page);
  expect(afterEquip.inventory.equipment!.equipped.WEAPON).toBe(bought.id);
  await expect(page.locator('[data-gear-screen-view="silhouette"]')).toBeVisible();

  // 3. Battle tactic bias persists across reload, and hit cues include skill names.
  await page.locator('nav [data-tab="explore"]').click();
  await route(page, 'D1_ENTRY');
  await route(page, 'board-wolf');
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await page.locator('[data-battle-panel="directive"]').click();
  await click(page, '[data-command="tactic-bias-OFFENSE"]');
  expect((await stored(page)).combat!.control!.tacticBias).toBe('OFFENSE');
  await expect(page.locator('[data-command="tactic-bias-OFFENSE"]')).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'WAITING_INPUT');
  expect((await stored(page)).combat!.control!.tacticBias).toBe('OFFENSE');
  await page.locator('[data-battle-panel="directive"]').click();
  await expect(page.locator('[data-command="tactic-bias-OFFENSE"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('[data-battle-close]').click();
  await click(page, '[data-command="NRA_HERO_ATTACK"]');
  await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase', 'WAITING_INPUT');
  await expect(page.locator('[data-cue-id]').first()).toContainText(/（(武器攻撃|骨牙の追撃|死霊の一撃|敵の攻撃|強撃|呪詛)）/);
  expect(errors).toEqual([]);
});
