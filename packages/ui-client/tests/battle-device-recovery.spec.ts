import {test,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=process.env.DEVICE_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/iphone-active-recovery/local/',import.meta.url));
const key='necromance-device-probe-report-v1';
test('a sampled hidden interruption detaches the old scene before restarting in the same page',async({page,browserName})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>{
  const counter={fired:0};Object.defineProperty(window,'__probeRafCounter',{value:counter});
  const request=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=callback=>request(time=>{counter.fired++;callback(time);});
 });
 await page.goto('/battle-device-lab.html');await page.locator('#enemy').selectOption('SKEL_WYVERN');await page.locator('#repeat').fill('20');await page.locator('#start').click();
 await page.waitForFunction(storageKey=>{
  const r=JSON.parse(sessionStorage.getItem(storageKey)??'null'),f=document.querySelector<HTMLIFrameElement>('#probe-frame'),host=f?.contentDocument?.querySelector<HTMLElement>('[data-battle-scene]');
  return r?.trials.some((t:any)=>t.status==='COMPLETE')&&host?.dataset.playing==='true'&&Number(host.dataset.playbackTime)>200;
 },key,{timeout:45000});
 await page.evaluate(()=>{
  const frame=document.querySelector<HTMLIFrameElement>('#probe-frame')!;
  (window as any).__retiredProbeRafCounter=(frame.contentWindow as any).__probeRafCounter;
  Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));
 });
 await expect(page.locator('#status')).toContainText('計測を中断');await expect(page.locator('#probe-frame')).toHaveAttribute('src','about:blank');await expect(page.locator('#start')).toBeEnabled();
 const interrupted=await page.evaluate(storageKey=>JSON.parse(sessionStorage.getItem(storageKey)!),key),last=interrupted.trials.at(-1);
 expect(interrupted.device.kind).toBe('DESKTOP_PREFLIGHT');expect(interrupted.status).toBe('INTERRUPTED');expect(interrupted.reason).toBe('HIDDEN');expect(last.status).toBe('INTERRUPTED');expect(last.requestToFirstSampleMs).not.toBeNull();expect(last.samples.length).toBeGreaterThan(0);expect(last.outcomeMatches).toBeNull();expect(last.cleanup).toBeNull();
 await page.evaluate(()=>{delete (document as any).hidden;document.dispatchEvent(new Event('visibilitychange'));});
 const retiredCount=await page.evaluate(()=>(window as any).__retiredProbeRafCounter.fired);
 await page.locator('#repeat').fill('3');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了',{timeout:60000});
 const restarted=await page.evaluate(storageKey=>JSON.parse(sessionStorage.getItem(storageKey)!),key);
 expect(restarted.status).toBe('COMPLETE');expect(restarted.trials).toHaveLength(3);expect(restarted.study).toEqual(interrupted.study);expect(restarted.code).toEqual(interrupted.code);expect(restarted.sceneCode).toEqual(restarted.code);
 for(const t of restarted.trials){expect(t.status).toBe('COMPLETE');expect(t.outcomeMatches).toBe(true);expect(t.cleanup).toBe(true);}
 await expect(page.locator('#probe-frame')).toHaveAttribute('src','about:blank');await expect(page.locator('#start')).toBeEnabled();
 expect(await page.evaluate(()=>(window as any).__retiredProbeRafCounter.fired)).toBe(retiredCount);
 await mkdir(root,{recursive:true});await writeFile(root+`${browserName}-hidden-restart.json`,JSON.stringify({version:'local-hidden-restart-1',verification:'DESKTOP_SYNTHETIC_VISIBILITY_WITH_RAF_COUNTER',limits:'Synthetic parent document.hidden; not physical iPhone visibility, CPU, thermal, or performance acceptance.',interrupted,restarted,retiredSceneRafCountAfterDetach:retiredCount,retiredSceneRafCountAfterRestart:retiredCount,retiredSceneCallbacksResumed:false},null,2)+'\n');
});
