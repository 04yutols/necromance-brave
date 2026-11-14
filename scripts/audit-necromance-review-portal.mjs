import {spawn} from 'node:child_process';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {claimOutput} from './lib/necromance-verification.mjs';
import {sha} from './lib/necromance-provenance.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2),step=process.env.NECROMANCE_VERIFICATION_STEP_OUTPUT;
if(step?args.length!==0:args.length!==2||args[0]!=='--output')throw new Error('Fresh --output required');
const out=await claimOutput(root,step?resolve(step,'transport'):args[1]);
const site=resolve(out,'isolated-server'),origin='http://127.0.0.1:4194';
const server=spawn(process.execPath,['scripts/serve-necromance-review.mjs','--output',site,'--host','127.0.0.1','--port','4194','--mode','automated'],{cwd:root,stdio:['ignore','pipe','pipe']});
let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
let browser;
try{
 const began=Date.now();while(true){try{await readFile(resolve(site,'server.json'));break;}catch{if(server.exitCode!==null||Date.now()-began>30000)throw new Error('Review server failed: '+log);await new Promise(r=>setTimeout(r,100));}}
 const build=await fetch(origin+'/review-build.json').then(r=>r.json());for(const file of build.files)assert.equal(sha(await readFile(resolve(site,'site',file.path))),file.sha256);
 const {chromium}=createRequire(resolve(root,'packages/ui-client/package.json'))('@playwright/test');browser=await chromium.launch({channel:'chrome'});
 const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/review.html');await page.locator('#build').filter({hasText:build.inputDigest.slice(0,12)}).waitFor();
 await page.locator('[name=device]').fill('AUTOMATED TRANSPORT CHECK NOT IPHONE');await page.locator('[name=notes]').fill('Automated fixture only. No physical or first-time evidence.');await page.locator('button[type=submit]').click();assert.equal((await readdir(resolve(site,'reviews'))).length,0);
 await page.locator('[name=physical]').check();await Promise.all([page.waitForResponse(r=>r.url()===origin+'/review-record'&&r.status()===201),page.locator('button[type=submit]').click()]);await page.getByRole('status').filter({hasText:'記録しました'}).waitFor();
 const databases=await page.evaluate(()=>indexedDB.databases());assert.equal(databases.some(d=>d.name==='necromance-brave-necromance-v1'),false,'Reading review metadata must never create an empty game database');
 const popup=page.waitForEvent('popup');await page.locator('#play').click();const game=await popup;await game.waitForLoadState('domcontentloaded');await game.locator('[data-start]').click();await game.locator('nav [data-tab=home]').waitFor();
 await Promise.all([page.waitForResponse(r=>r.url()===origin+'/review-record'&&r.status()===201),page.locator('button[type=submit]').click()]);await page.getByRole('status').filter({hasText:'記録しました'}).waitFor();
 const names=await readdir(resolve(site,'reviews'));assert.equal(names.length,2);const reports=await Promise.all(names.map(n=>readFile(resolve(site,'reviews',n),'utf8').then(JSON.parse)));assert(reports.every(r=>r.scope==='AUTOMATED_REVIEW_PORTAL_TRANSPORT_TEST_NOT_HUMAN'));assert(reports.some(r=>r.report.gameObservation?.worldId));assert(reports.every(r=>!JSON.stringify(r).includes('"receipts"')));
 const sample=reports[0].report;
 assert.equal((await fetch(origin+'/review-record',{method:'POST',headers:{origin:'http://foreign.invalid','content-type':'application/json'},body:JSON.stringify(sample)})).status,403);
 assert.equal((await fetch(origin+'/review-record',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({...sample,buildDigest:'wrong'})})).status,400);
 assert.equal((await fetch(origin+'/reviews/'+names[0])).status,404);assert.equal((await fetch(origin+'/server.json')).status,404);
 assert.equal((await readdir(resolve(site,'reviews'))).length,2);assert.deepEqual(errors,[]);await page.screenshot({path:resolve(out,'review-portal.png'),fullPage:true});
 const result={scope:'AUTOMATED_PORTAL_TRANSPORT_NOT_PHYSICAL_IPHONE_OR_HUMAN_REVIEW',passed:true,tests:1,inputDigest:build.inputDigest,filesVerified:build.files.length,submissions:2,emptyDatabaseNotCreated:true,normalGameStarted:true,sameOriginRequired:true,reportsOutsidePublicSite:true,errors};await writeFile(resolve(out,'proof.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await browser?.close();server.kill('SIGTERM');await writeFile(resolve(out,'server-console.txt'),log);}
