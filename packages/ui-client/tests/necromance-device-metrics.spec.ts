import {test,expect} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {startLegacyOpening,first,finish,route,raw,state,tab,category,commit,recover,evidence} from './cycle-test-driver.js';
type Sample={index:number;operationKind:string;inputAcceptedMs:number;saveCommittedMs:number;presentationStartedMs:number;controlRestoredMs:number;hadPlayback:boolean;revision:number};
type Metrics={samples:Sample[];hiddenPauses:number;resumes:number;clear():void;summary():Record<string,number|null>};
test.use({actionTimeout:15000});
test('separated measured latencies and explicit interruption reloads preserve a normal visible journey',async({page},info)=>{
 test.setTimeout(180000);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:390,height:844});await startLegacyOpening(page);await first(page);await finish(page);
 let s=await state(page);await route(page,s.ownership.opportunities.find(o=>o.choice===null)!.opportunityId+'_ACQUIRE');await route(page,'return');await recover(page);
 const read=()=>page.evaluate(()=>{const m=(window as unknown as {__nbOpeningMetrics:Metrics}).__nbOpeningMetrics;return {summary:m.summary(),samples:m.samples,hidden:m.hiddenPauses,resumes:m.resumes};});
 await page.evaluate(()=>(window as unknown as {__nbOpeningMetrics:Metrics}).__nbOpeningMetrics.clear());
 for(let round=0;round<3;round++){
  await tab(page,'explore').click();await route(page,'D1_ENTRY');await route(page,'NBO_ENCOUNTER_WOLF_REVISIT');await finish(page);s=await state(page);
  await route(page,s.ownership.opportunities.find(o=>o.choice===null)!.opportunityId+'_MATERIAL');await route(page,'return');await recover(page);
 }
 await tab(page,'explore').click();await route(page,'D1_ENTRY');await route(page,'D1_SAFE');await route(page,'D1_STREET');await route(page,'SURVEY_STREET');await route(page,'return');
 const measured=await read();expect(measured.samples.length).toBeGreaterThanOrEqual(30);
 for(const x of measured.samples){expect(x.inputAcceptedMs).toBeGreaterThanOrEqual(0);expect(x.saveCommittedMs).toBeGreaterThanOrEqual(x.inputAcceptedMs);expect(x.presentationStartedMs).toBeGreaterThanOrEqual(x.saveCommittedMs);expect(x.controlRestoredMs).toBeGreaterThanOrEqual(x.presentationStartedMs);}
 expect(measured.summary.inputAcceptedP95Ms).not.toBeNull();expect(measured.summary.inputAcceptedP95Ms!).toBeLessThanOrEqual(100);
 for(const kind of ['ACT_FORM','ADVANCE','RECOVER','OPENING_MOVE'])expect(measured.samples.some(s=>s.operationKind===kind)).toBe(true);
 const saved=await raw(page);await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));});
 expect((await read()).hidden).toBe(measured.hidden+1);expect(await raw(page)).toBe(saved);await page.waitForTimeout(350);expect(await raw(page)).toBe(saved);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:false});document.dispatchEvent(new Event('visibilitychange'));});expect((await read()).resumes).toBe(measured.resumes+1);expect(await raw(page)).toBe(saved);
 const cycles=[];for(let i=0;i<3;i++){const before=await raw(page);await page.reload();await expect(tab(page,'home')).toBeVisible();expect(await raw(page)).toBe(before);const nodes=await page.locator('*').count();expect(nodes).toBeLessThan(500);cycles.push({revision:(await state(page)).revision,nodes});await category(page,'world');await commit(page,'[data-run="world-wait"]');}
 expect(Math.max(...cycles.map(c=>c.nodes))-Math.min(...cycles.map(c=>c.nodes))).toBeLessThanOrEqual(16);expect(errors).toEqual([]);
 await writeFile(info.outputPath('samples.json'),JSON.stringify(measured,null,2)+'\n');await evidence(page,info,'VISIBLE_NORMAL_START_LOCAL_CHROME_LATENCY_AND_SIMULATED_HIDDEN_NOT_PHYSICAL_ENDURANCE',{summary:measured.summary,cycles,errors,interruptionUsesDocumentHiddenOverride:true});
});
