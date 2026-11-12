import { chromium } from '/Users/yuto/workspace/necromance-brave/node_modules/playwright-core/index.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import {chooseOpeningAuditInput} from '/Users/yuto/workspace/necromance-brave/packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js';
const strategy=process.env.NB_CYCLE_STRATEGY??'TACTICAL';
const out=process.env.NB_CYCLE_OUTPUT;
if(!out)throw new Error('NB_CYCLE_OUTPUT must name a fresh directory');
await mkdir(out,{recursive:false});
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
const page=await context.newPage();
await page.addInitScript(()=>{const get=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return get(a);};});
const notes=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
async function saved(){return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('necromance-brave-necromance-v1',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');tx.oncomplete=()=>{db.close();resolve(q.result?JSON.parse(q.result.current):null);};tx.onerror=()=>reject(tx.error);};}));}
async function flush(){await writeFile(out+'/journey.json',JSON.stringify({scope:'VISIBLE_NORMAL_UI_NOT_COMPLETE_CAMPAIGN',seed:42,strategy,errors,notes},null,2));}
async function shot(name){await page.screenshot({path:out+'/'+name+'.png'});const s=await saved();const view=await page.evaluate(()=>({text:document.body.innerText,selectedTab:document.querySelector('nav [aria-current="page"]')?.textContent,routeCards:[...document.querySelectorAll('[data-route-choice]')].map(e=>({id:e.dataset.routeChoice,text:e.innerText})),controls:[...document.querySelectorAll('button,select,[role="button"]')].map(e=>{const b=e.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {tag:e.tagName,text:e.innerText,run:e.dataset.run,command:e.dataset.command,primary:e.dataset.primaryAction,route:e.dataset.routeChoice,disabled:!!e.disabled,centerHit:!!hit&&(e===hit||e.contains(hit)),x:b.x,y:b.y,w:b.width,h:b.height};})}));notes.push({name,revision:s?.revision,site:s?.expedition.siteId,location:s?.expedition.location,phase:s?.combat?.phase,hero:s?.inventory.resourcesByOwner[s?.identity.protagonistId],wallet:s?.inventory.wallet,growth:s?.progression.hero,owned:s?.ownership.ownedIds,deployed:s?.ownership.deployedIds,pending:s?.ownership.opportunities.filter(o=>o.choice===null),lastOperation:s?.receipts.commands.at(-1)?.operation,view});await flush();console.log(name);}
async function click(selector,label){try{await page.locator(selector).click({timeout:2500});await page.waitForTimeout(250);notes.push({action:label,status:'CLICKED'});}catch(e){notes.push({action:label,status:'BLOCKED',error:e.message.slice(0,1400)});}await flush();}
await page.goto('http://127.0.0.1:4187/necromance-opening.html');await click('[data-start]','冒険を始める');await shot('01-home');
await click('[data-hub-action="descent"]','拠点の出撃');await shot('02-depart-opens-explore');
await click('.nb-frame-footer [data-primary-action]','旅の目的');await shot('03-purpose');
await click('.nb-frame-footer [data-primary-action]','入口へ');await shot('04-entry');
await click('.nb-frame-footer [data-primary-action]','遭遇開始');await shot('05-battle');
for(let i=0;i<15;i++){
 let s=await saved();if(s.combat?.phase==='SETTLED')break;
 if(s.combat.phase==='AUTO_PENDING'){await page.waitForTimeout(450);continue;}
 const ability=strategy==='ATTACK_ONLY'?'NRA_HERO_ATTACK':chooseOpeningAuditInput(s).abilityId;
 await click('[data-command="'+ability+'"]',ability);
 await page.waitForTimeout(500);
}
await shot('06-battle-settled');await writeFile(out+'/settled-save.json',JSON.stringify(await saved(),null,2));
await click('.nb-frame-footer [data-primary-action]','戦闘後の既定操作');await shot('07-post-battle-choice');
await click('.nb-frame-footer [data-primary-action]','冒険再開の既定操作');await shot('08-resume');
if((await saved()).combat?.phase==='SETTLED'){
 await click('nav [data-tab="roster"]','死霊庫');await shot('09-roster');
 await click('[data-roster-action="add"]','獲得死霊を配備');await shot('10-deployment');
 await click('nav [data-tab="home"]','拠点タブ');await shot('11-home-tab-in-field');
 await click('[data-hub-action="descent"]','再出撃');await shot('12-redepart');
 await page.setViewportSize({width:320,height:568});await shot('13-resume-320');
}
await browser.close();
