import {test,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
test.skip(!process.env.DEVICE_SITE_ROOT,'Run with the isolated delivery configuration');
const output=process.env.DEVICE_EVIDENCE_DIR??fileURLToPath(new URL('../../../docs/design/device-quality/delivery/',import.meta.url));
test('the packaged root serves only the measurement entry and its dependencies',async({page,request})=>{
 await page.goto('/');await expect(page.locator('h1')).toHaveText('端末での戦闘計測');await expect(page.locator('#delivery-status')).toContainText('iPhone');
 for(const path of ['/.git/config','/src/main.ts','/package.json','/sync-server/','/pixel-lab.html'])expect((await request.get(path)).status()).toBe(404);
 const build=await(await request.get('/MEASUREMENT_BUILD.json')).json();expect(build.scope).toBe('OWNER_ONLY_ISOLATED_BATTLE_MEASUREMENT');expect(build.files.some((f:any)=>/assets\/game-/.test(f.path))).toBe(false);
});
test('the isolated package runs a real recorded battle and exports its result',async({page})=>{
 test.setTimeout(60000);await mkdir(output,{recursive:true});const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');expect(errors).toEqual([]);
 const data=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));expect(data.status).toBe('COMPLETE');expect(data.trials[0].outcomeMatches).toBe(true);expect(data.trials[0].metrics.count).toBeGreaterThan(0);
 await writeFile(output+'packaged-webkit-normal.json',JSON.stringify(data,null,2)+'\n');await page.screenshot({path:output+'packaged-webkit-normal.png',fullPage:true});
});
test('the packaged cache keeps query URLs and permits offline repeat after preparation',async({page,context})=>{
 test.setTimeout(60000);await page.goto('/iphone');await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await context.setOffline(true);await page.reload();await page.locator('#speed').selectOption('SKIP');await page.locator('#start').click();await expect(page.locator('#status')).toContainText('計測が完了');const data=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('necromance-device-probe-report-v1')!));expect(data.status).toBe('COMPLETE');expect(data.device.online).toBe(false);expect(data.trials[0].metrics.p95Ms).toBeNull();
 await mkdir(output,{recursive:true});await writeFile(output+'packaged-webkit-offline.json',JSON.stringify(data,null,2)+'\n');
});
