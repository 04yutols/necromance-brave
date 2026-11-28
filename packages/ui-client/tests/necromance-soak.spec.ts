import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {decodeNecromanceSave} from '@necromance/core-runtime';
import {startLegacyOpening,first,finish,route,state,raw,tab,category,commit,recover,evidence} from './cycle-test-driver.js';
const duration=Number(process.env.NECROMANCE_SOAK_MS??1800000);
if(!Number.isInteger(duration)||duration<10000||duration>5400000)throw new Error('Explicit soak duration must be 10 seconds to 90 minutes');
test.use({actionTimeout:20000});
test('actual wall clock repeated normal gameplay preserves identity receipts and reloads',async({page,context},info)=>{
 test.setTimeout(duration+240000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await startLegacyOpening(page);await first(page);await finish(page);let s=await state(page);await route(page,s.ownership.opportunities.find(o=>o.choice===null)!.opportunityId+'_ACQUIRE');await route(page,'D1_SAFE');await recover(page);await category(page,'training');await commit(page,'[data-run="train-hero"]');await commit(page,'[data-run="equip-hero"]');
 await tab(page,'explore').click();for(const id of ['D1_STREET','SURVEY_STREET','D1_GATE','NBO_ENCOUNTER_GUARDIAN'])await route(page,id);await finish(page);for(const id of ['OBSERVE_REMAINS','LOOK_AROUND','CONFIRM_PASSAGE','return'])await route(page,id);await recover(page);
 s=await state(page);const individualId=s.ownership.ownedIds[0],coreId=s.actors.undeadById[individualId].coreId,worldId=s.worldId;await tab(page,'roster').click();await commit(page,'[data-roster-action="add"][data-actor-id="'+individualId+'"]');
 const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');const rows=[];let round=0;const began=performance.now(),until=began+duration;
 while(performance.now()<until){
  await tab(page,'explore').click();await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await finish(page);s=await state(page);await route(page,s.ownership.opportunities.find(o=>o.choice===null)!.opportunityId+'_MATERIAL');await route(page,'return');await recover(page);
  await tab(page,'roster').click();await page.locator('[data-roster-card="'+individualId+'"] [data-roster-inspect]').click();const policy=page.getByRole('combobox',{name:'個体の方針',exact:true});await policy.selectOption(round%2?'GUARD':'DISRUPT');await commit(page,'[data-run="policy"]');await tab(page,'home').click();
  const before=await raw(page);s=JSON.parse(before);expect(s.worldId).toBe(worldId);expect(s.ownership.ownedIds).toEqual([individualId]);expect(s.actors.undeadById[individualId].coreId).toBe(coreId);expect(s.ownership.deployedIds).toEqual([individualId]);expect(s.story!.results.NBO_RETURN).toBeTruthy();
  if(round%5===0){decodeNecromanceSave(before);await page.reload();await expect(tab(page,'home')).toBeVisible();expect(await raw(page)).toBe(before);}
  await cdp.send('HeapProfiler.collectGarbage');const counters=await cdp.send('Memory.getDOMCounters'),performanceMetrics=await cdp.send('Performance.getMetrics');const heap=performanceMetrics.metrics.find(m=>m.name==='JSHeapUsedSize')!.value;
  rows.push({round:++round,elapsedMs:Math.round(performance.now()-began),revision:s.revision,saveBytes:Buffer.byteLength(before),visibleNodes:await page.locator('*').count(),heapAfterGc:heap,...counters});await writeFile(info.outputPath('progress.json'),JSON.stringify({scope:'AUTOMATED_WALL_CLOCK_NOT_PHYSICAL_OR_HUMAN',targetMs:duration,rows,errors},null,2)+'\n');
  const idleUntil=Math.min(until,performance.now()+(duration>=1800000?20000:1000));while(performance.now()<idleUntil){await page.waitForTimeout(Math.min(5000,Math.max(1,idleUntil-performance.now())));expect(await raw(page)).toBe(before);}
 }
 const elapsedMs=Math.round(performance.now()-began);expect(elapsedMs).toBeGreaterThanOrEqual(duration);expect(errors).toEqual([]);if(duration>=1800000)expect(round).toBeGreaterThanOrEqual(15);
 const owned=await state(page);expect(new Set(owned.receipts.commands.map(c=>c.commandId)).size).toBe(owned.receipts.commands.length);expect(Object.keys(owned.progression.rewards).length).toBe(Object.values(owned.story!.encounters).filter(e=>e.outcome==='VICTORY').length);
 const heapGrowth=rows.at(-1)!.heapAfterGc-rows[0].heapAfterGc;expect(heapGrowth).toBeLessThanOrEqual(30*1024*1024);const current=await raw(page);await page.reload();await expect(tab(page,'home')).toBeVisible();expect(await raw(page)).toBe(current);
 await evidence(page,info,duration>=1800000?'ACTUAL_30_MINUTE_AUTOMATED_CHROME_LEGACY_GAMEPLAY_NOT_PHONE_HEAT_OR_HUMAN_PLAY':'SHORT_SOAK_HARNESS_CHECK_NOT_30_MINUTE_EVIDENCE',{durationMs:duration,elapsedMs,rounds:round,rows,heapGrowthAfterGc:heapGrowth,identityPreserved:true,errors});
});
