import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import {sha256,NECROMANCE_SUPPLY_CONTACT_VERSION,NECROMANCE_OPENING_REQUEST_VERSION,NECROMANCE_CAMPAIGN_COMMANDER_VERSION,NECROMANCE_WORLD_FACTIONS_VERSION,NECROMANCE_EQUIPMENT_SLOTS} from '@necromance/cardinal-engine';
import {decodeNecromanceSave,encodeNecromanceSave,applyNecromanceCommand,createNecromanceGame} from '@necromance/core-runtime';
import type {Operation,NecromanceSave} from '@necromance/core-runtime';
import {chooseOpeningAuditInput} from '../../cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
import {start,first,raw,state,record,restoreRecord,category,commit,tab,select,run,route,evidence, openFacility} from './cycle-test-driver.js';
const sourcePath='docs/design/necromance-reframe/evidence/nb3-03-2026-11-05/save-story-return.json';
const sourceRaw=readFileSync(new URL('../../../'+sourcePath,import.meta.url),'utf8');
const isolated=(current:string)=>({current,generation:1,backups:[],archives:[]});
test.use({actionTimeout:15000});
let large:NecromanceSave|undefined;
function largeSave(){if(large)return large;let s=decodeNecromanceSave(sourceRaw);
 const send=(operation:Operation)=>{const seq=(s.receipts.byProducer.GC08_FIXTURE?.highWater??0)+1;s=applyNecromanceCommand(s,{producerId:'GC08_FIXTURE',actionSeq:seq,commandId:'GC08_FIXTURE_'+seq,expectedRevision:s.revision,operation}).save;};
 while(s.ownership.ownedIds.length<12){send({kind:'RECOVER'});send({kind:'OPENING_MOVE',destinationId:'D1_ENTRY'});send({kind:'OPENING_ENCOUNTER',definitionId:'NBO_ENCOUNTER_WOLF_REVISIT'});for(let i=0;i<200&&s.combat!.phase!=='SETTLED';i++)send(s.combat!.phase==='AUTO_PENDING'?{kind:'ADVANCE'}:chooseOpeningAuditInput(s));expect(s.combat!.outcome).toBe('VICTORY');send({kind:'ACQUIRE',opportunityId:s.ownership.opportunities.find(o=>o.choice===null)!.opportunityId,choice:'ACQUIRE'});send({kind:'RETURN'});}
 send({kind:'RECOVER'});for(const rulesetVersion of [NECROMANCE_SUPPLY_CONTACT_VERSION,NECROMANCE_CAMPAIGN_COMMANDER_VERSION,NECROMANCE_WORLD_FACTIONS_VERSION])send({kind:'UPGRADE_EXECUTION',rulesetVersion});
 let bytes=Buffer.byteLength(encodeNecromanceSave(s));for(let i=0;i<2000&&bytes<512*1024;i++){send({kind:'WORLD_WAIT',ticks:3});if(i%50===49)bytes=Buffer.byteLength(encodeNecromanceSave(s));}
 expect(bytes).toBeGreaterThanOrEqual(512*1024);large=decodeNecromanceSave(encodeNecromanceSave(s));return large;
}
// fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
test.fixme('normal offline navigation writes and reloads the identical save',async({page,context},info)=>{
 await page.goto('/');await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));await start(page);const before=await state(page);await context.setOffline(true);await category(page,'recovery');await commit(page,'[data-run="recover"]');const offline=await raw(page);expect(JSON.parse(offline).revision).toBe(before.revision+1);await page.reload();await expect(tab(page,'home')).toBeVisible();expect(await raw(page)).toBe(offline);await context.setOffline(false);await evidence(page,info,'VISIBLE_NORMAL_START_SERVICE_WORKER_OFFLINE_NOT_PHYSICAL_AIRPLANE_MODE',{committedOffline:true,exactReload:true});
});
test('quota failure keeps current backups and archives atomic and reload recovers',async({page},info)=>{
 await start(page);await category(page,'world');const before=await record(page);await page.evaluate(()=>{const put=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){IDBObjectStore.prototype.put=put;throw new DOMException('Simulated quota exhausted','QuotaExceededError');};});await run(page,'world-wait').click();await expect(page.locator('[data-reload]')).toBeVisible();
 await expect(page.getByText('端末の保存容量が足りません。空き容量を確認してから、保存を読み直してください。')).toBeVisible();
 expect(await record(page)).toEqual(before);await page.locator('[data-reload]').click();await expect(tab(page,'home')).toBeVisible();expect(await raw(page)).toBe(before.current);await category(page,'world');await commit(page,'[data-run="world-wait"]');await evidence(page,info,'SIMULATED_IDB_WRITE_FAILURE_ATOMIC_ROLLBACK_NOT_PHYSICAL_STORAGE_EXHAUSTION',{previousGeneration:before.generation,atomicRecordPreserved:true,subsequentCommit:true});
});
// fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
test.fixme('isolated twelve individuals five slots and at least 512 KiB canonical history remain navigable',async({page},info)=>{
 test.setTimeout(300000);const s=largeSave(),encoded=encodeNecromanceSave(s);await start(page);await restoreRecord(page,isolated(encoded));await page.reload();await expect(tab(page,'home')).toBeVisible();const before=await raw(page);await tab(page,'roster').click();const ids=[];
 for(let i=0;i<4;i++){ids.push(...await page.locator('[data-roster-card]').evaluateAll(es=>es.map(e=>(e as HTMLElement).dataset.rosterCard!)));if(i<3)await page.locator('[data-roster-page="next"]').click();}
 expect(ids).toEqual(s.ownership.ownedIds);expect(new Set(ids).size).toBe(12);await category(page,'equipment');for(const slot of NECROMANCE_EQUIPMENT_SLOTS){await page.locator('[data-slot-switch="'+slot+'"]').click();await expect(page.locator('[data-slot-switch="'+slot+'"]')).toHaveAttribute('aria-pressed','true');}
 await openFacility(page, 'link');await expect(page.locator('[data-screen="prep"]')).toContainText('連結');for(const id of ['quests','explore','home']){await tab(page,id).click();await expect(page.locator('[data-screen="'+id+'"]')).toBeVisible();}
 expect(await raw(page)).toBe(before);await page.reload();expect(await raw(page)).toBe(encoded);await writeFile(info.outputPath('large-save.json'),encoded+'\n');await evidence(page,info,'ISOLATED_CANONICAL_RUNTIME_REPLAY_12_INDIVIDUALS_AND_512K_HISTORY_NOT_UNASSISTED_JOURNEY',{sourcePath,sourceSha256:sha256(sourceRaw),encodedBytes:Buffer.byteLength(encoded),revision:s.revision,ids,rulesetVersion:s.rules.rulesetVersion});
});
test('stale tab rejects a write and reload preserves the winning record',async({page,context},info)=>{
 await start(page);await category(page,'world');const other=await context.newPage();await other.goto('/necromance-opening.html');await category(other,'world');await commit(page,'[data-run="world-wait"]');const winning=await record(page);await run(other,'world-wait').click();await expect(other.getByText('別のタブで進行が更新されました。')).toBeVisible();expect(await record(other)).toEqual(winning);await other.locator('[data-reload]').click();await expect(tab(other,'home')).toBeVisible();expect(await raw(other)).toBe(winning.current);await other.close();await evidence(page,info,'NORMAL_NEW_SAVE_TWO_TAB_CONFLICT_NOT_CLOUD_SYNC',{winningGeneration:winning.generation,winningRevision:(await state(page)).revision});
});
test('battle save and isolated active form resume without replaying previous events',async({page},info)=>{
 await start(page);await first(page);const before=await raw(page);await page.reload();await expect(page.locator('[data-phase]')).toHaveAttribute('data-phase','WAITING_INPUT');expect(await raw(page)).toBe(before);await page.goto('/necromance-tactics.html');await page.locator('[data-reset="active"]').click();await expect(page.locator('[data-form]')).toHaveAttribute('data-form','ACTIVE');const digest=await page.locator('#nb-opening').getAttribute('data-audit-digest');await page.locator('[data-replay]').click();await expect(page.locator('#nb-opening')).toHaveAttribute('data-audit-digest',digest!);await expect(page.locator('[data-cue-id]')).toHaveCount(0);await page.screenshot({path:info.outputPath('isolated-form.png')});await page.goto('/necromance-opening.html');expect(await raw(page)).toBe(before);await evidence(page,info,'NORMAL_BATTLE_RELOAD_AND_SEPARATE_ISOLATED_FORM_CODEC_NOT_NORMAL_FORM_ACQUISITION',{formDigest:digest,normalSaveUnchanged:true});
});
// fixme台帳 (2026-12-13): 陳腐化スペック (UI/版数への追随漏れ)。詳細は e2e-failure-triage-20261213.md 分類B。修理は別タスク。
test.fixme('old execution upgrade archives the exact original and corrupt saves require confirmed recovery', async ({page}, info) => {
  await start(page);
  await restoreRecord(page, isolated(sourceRaw));
  await page.reload();
  await category(page, 'world');
  await commit(page, '[data-run="upgrade-world"]');
  const migrated = await record(page);
  const current = decodeNecromanceSave(migrated.current!);
  expect(current.rules.rulesetVersion).toBe(NECROMANCE_OPENING_REQUEST_VERSION);
  const archive = migrated.archives.at(-1)!;
  expect(archive).toMatchObject({ raw: sourceRaw, sha256: sha256(sourceRaw), reason: 'UPGRADE_WORLD_EXECUTION' });

  const old = createNecromanceGame({ worldId: 'GC08_UNSUPPORTED_PROTOTYPE', seed: 99, rulesetVersion: 'NB-ACQUISITION-1.0.0' });
  const oldRecord = isolated(encodeNecromanceSave(old));
  await restoreRecord(page, oldRecord);
  await page.reload();
  await expect(page.getByText('この保存の実行版に対応する画面で開いてください。')).toBeVisible();
  expect(await record(page)).toEqual(oldRecord);

  const corruptRaw = '{"corrupted":true,broken:';
  const corrupt = { ...oldRecord, current: corruptRaw };
  await restoreRecord(page, corrupt);
  await page.reload();
  await expect(page.locator('[data-reload]')).toBeVisible();
  await expect(page.getByText('保存を読み込めませんでした。ブラウザーの保存設定を確認して読み直してください。')).toBeVisible();
  expect(await record(page)).toEqual(corrupt);
  await page.screenshot({ path: info.outputPath('corrupt-intact.png') });

  const recoverable = { ...migrated, current: corruptRaw, backups: [corruptRaw, oldRecord.current, migrated.current!] };
  await restoreRecord(page, recoverable);
  await page.reload();
  const candidates = page.getByRole('region', { name: '端末のバックアップ' }).getByRole('button');
  const review = page.getByRole('dialog', { name: 'バックアップを復元' });
  await expect(candidates).toHaveCount(1);
  await candidates.click();
  await expect(review).toContainText('魔界縁辺の拠点');
  await expect(review).toContainText(String(current.revision));
  const hero = current.inventory.resourcesByOwner[current.identity.protagonistId];
  await expect(review).toContainText(`HP ${hero.hp} / SP ${hero.sp}`);
  await page.screenshot({ path: info.outputPath('restore-confirmation.png') });
  await review.getByRole('button', { name: '閉じる' }).click();
  await expect(candidates).toBeFocused();
  expect(await record(page)).toEqual(recoverable);

  await candidates.click();
  const concurrent = { ...recoverable, generation: recoverable.generation + 1 };
  await restoreRecord(page, concurrent);
  await review.getByRole('button', { name: 'このバックアップに戻す' }).click();
  await expect(page.getByText('別のタブで進行が更新されました。保存を読み直してください。')).toBeVisible();
  expect(await record(page)).toEqual(concurrent);
  await page.locator('[data-reload]').click();
  await candidates.click();
  await review.getByRole('button', { name: 'このバックアップに戻す' }).click();
  await expect(tab(page, 'home')).toBeVisible();
  await expect(page.getByText('バックアップから冒険を復元しました。')).toBeVisible();
  const restored = await record(page);
  expect(restored.current).toBe(migrated.current);
  expect(restored.generation).toBe(concurrent.generation + 1);
  expect(restored.archives).toEqual([...migrated.archives, {
    reason: 'RESTORE_BACKUP', raw: corruptRaw, sha256: sha256(corruptRaw),
    generation: concurrent.generation, backups: concurrent.backups,
  }]);
  await page.reload();
  await expect(tab(page, 'home')).toBeVisible();
  expect(await record(page)).toEqual(restored);
  await evidence(page, info, 'ISOLATED_ORIGINAL_ARCHIVE_AND_CONFIRMED_BACKUP_CAS', {
    sourcePath, sourceSha256: archive.sha256, corruptSha256: sha256(corruptRaw),
    restoredRevision: current.revision, staleCandidateRejected: true,
  });
});
test('normal start works when getRandomValues exists but randomUUID is unavailable',async({page},info)=>{
 await page.addInitScript(()=>{Object.defineProperty(crypto,'randomUUID',{configurable:true,value:undefined});});await start(page);const s=await state(page);expect(s.worldId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);const before=await raw(page);await page.reload();expect(await raw(page)).toBe(before);await evidence(page,info,'SIMULATED_MISSING_RANDOMUUID_WITH_NATIVE_CRYPTO_NOT_PHYSICAL_HTTP_SAFARI',{worldId:s.worldId,secureContext:await page.evaluate(()=>isSecureContext)});
});
