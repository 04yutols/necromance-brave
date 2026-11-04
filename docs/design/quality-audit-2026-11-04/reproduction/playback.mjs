import {fileURLToPath} from 'node:url';
if(!process.env.QUALITY_AUDIT_DIR)throw new Error('Set QUALITY_AUDIT_DIR to a new evidence directory');
import {createRequire} from 'node:module';
import {writeFile,mkdir} from 'node:fs/promises';
const base=fileURLToPath(new URL('../../../../',import.meta.url)).slice(0,-1),root=process.env.QUALITY_AUDIT_DIR;
const {chromium}=createRequire(base+'/package.json')('@playwright/test');
const browser=await chromium.launch({channel:'chrome',headless:true}),records=[];
await mkdir(root+'/playback',{recursive:true});
for(const response of ['FLOW','PARRY','BREAK']){
 const context=await browser.newContext({viewport:{width:390,height:645},reducedMotion:'no-preference'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4173/battle-flow-lab.html?enemy=SKEL_DRAKE&response='+response+'&sceneFloor=3&sceneSpot=SPOT_04_SUB_DUNGEON');await page.locator('[data-battle-scene][data-ready="true"]').waitFor();
 await page.locator('#flow-play').click();await page.waitForTimeout(600);await page.locator('#app-viewport').screenshot({path:root+'/playback/'+response+'-during.png'});
 await page.waitForFunction(()=>document.querySelector('#zone-stage').getAttribute('aria-busy')==='false',null,{timeout:60000});await page.locator('#app-viewport').screenshot({path:root+'/playback/'+response+'-after.png'});
 const result=await page.evaluate(()=>({text:document.querySelector('#flow-status').textContent,presentationError:document.querySelector('[data-battle-scene]').dataset.presentationError??null}));
 const downloading=page.waitForEvent('download');await page.locator('#flow-export').click();await(await downloading).saveAs(root+'/playback/'+response+'-recipe.json');
 records.push({response,errors,finished:result.text.includes('再生完了'),presentationError:result.presentationError,recipe:response+'-recipe.json'});console.log(response,records.at(-1).finished,errors);await context.close();
}
await writeFile(root+'/playback/results.json',JSON.stringify({scope:'DESKTOP_CHROME_FULL_SPEED_RECORDED_FIXTURE_NO_FPS_CLAIM',records},null,2)+'\n');await browser.close();
