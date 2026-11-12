import { chromium } from '/Users/yuto/workspace/necromance-brave/node_modules/playwright-core/index.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { NECROMANCE_DATABASE } from '/Users/yuto/workspace/necromance-brave/packages/core-runtime/dist/index.js';
const out=process.env.NB_REVIEW_OUTPUT;
if(!out)throw new Error('NB_REVIEW_OUTPUT must name a fresh directory');
await mkdir(out,{recursive:true});
await writeFile(out+'/.claimed','fresh',{flag:'wx'});
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{const random=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=function(a){if(a instanceof Uint32Array&&a.length===1){a[0]=42;return a;}return random(a);};});
const snapshots=[];
async function capture(name){await page.screenshot({path:out+'/'+name+'.png'});const info=await page.evaluate(()=>({text:document.body.innerText,buttons:[...document.querySelectorAll('button')].map(e=>{const r=e.getBoundingClientRect();return {text:e.innerText,command:e.dataset.command,run:e.dataset.run,tab:e.dataset.tab,rect:{x:r.x,y:r.y,w:r.width,h:r.height},display:getComputedStyle(e).display,disabled:e.disabled,hit:!!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})}));snapshots.push({name,...info});await writeFile(out+'/observations.json',JSON.stringify({errors,snapshots},null,2));console.log(name);}
await page.goto('http://127.0.0.1:4187/necromance-opening.html');await page.waitForTimeout(350);await capture('title-390');
await page.locator('[data-start]').click();await page.waitForTimeout(400);await capture('home-390');
for(const tab of ['roster','prep','quests','explore']){await page.locator('nav [data-tab="'+tab+'"]').click();await capture(tab+'-390');}
async function saved(){return page.evaluate(dbName=>new Promise((resolve,reject)=>{const req=indexedDB.open(dbName,1);req.onsuccess=()=>{const db=req.result,tx=db.transaction('save','readonly'),get=tx.objectStore('save').get('current');tx.oncomplete=()=>{db.close();resolve(JSON.parse(get.result.current));};tx.onerror=()=>reject(tx.error);};}),NECROMANCE_DATABASE);}
await page.locator('[data-primary-action]').last().click();await page.waitForTimeout(350);await capture('purpose-390');
await page.locator('[data-primary-action]').last().click();await page.waitForTimeout(350);await capture('entry-390');
console.log('route controls',await page.locator('[data-route-choice]').evaluateAll(es=>es.map(e=>({text:e.innerText,attrs:[...e.attributes].filter(a=>a.name.startsWith('data')).map(a=>[a.name,a.value])}))));
await writeFile(out+'/normal-entry-save.json',JSON.stringify(await saved(),null,2));
const checks=[];
const beforeSide=await saved();
checks.push({name:'displayed-route-choices',choices:await page.locator('[data-route-choice]').evaluateAll(es=>es.map(e=>({id:e.dataset.routeChoice,text:e.innerText})))});
try{await page.locator('[data-route-choice]').last().click({position:{x:40,y:30},timeout:2500});}catch(e){checks.push({name:'side-route-click',error:e.message.slice(0,600)});}
await page.waitForTimeout(400);let state=await saved();checks.push({name:'side-route',beforeSite:beforeSide.expedition.siteId,afterSite:state.expedition.siteId,phase:state.combat?.phase,lastOperation:state.receipts.commands.at(-1)?.operation});await capture('after-side-route-390');
if(!state.combat||state.combat.phase==='SETTLED'){await page.locator('[data-primary-action]').last().click();await page.waitForTimeout(400);}
await capture('battle-390');
await writeFile(out+'/battle-save.json',JSON.stringify(await saved(),null,2));
for(const selector of ['[data-command="auto"]','[data-command="speed"]']){const before=await saved(),label=await page.locator(selector).innerText();await page.locator(selector).click();await page.waitForTimeout(150);const after=await saved();checks.push({name:selector,beforeLabel:label,afterLabel:await page.locator(selector).innerText(),revisionBefore:before.revision,revisionAfter:after.revision});}
const beforeCta=await saved();await page.locator('[data-command="primary-act"]').click();await page.waitForTimeout(400);state=await saved();checks.push({name:'primary-attack',revisionBefore:beforeCta.revision,revisionAfter:state.revision,bodyText:await page.locator('body').innerText()});await capture('battle-primary-error-390');
const beforeSkill=await saved();await page.locator('[data-command="NRA_HERO_DEFEND"]').click();await page.waitForTimeout(900);state=await saved();checks.push({name:'skill-card-defend',revisionBefore:beforeSkill.revision,revisionAfter:state.revision,operations:state.receipts.commands.slice(beforeSkill.receipts.commands.length).map(c=>c.operation)});await capture('battle-after-defend-390');
await page.setViewportSize({width:320,height:568});await capture('battle-320');
await page.locator('[data-battle-panel="directive"]').click();await capture('battle-directive-320');
await page.setViewportSize({width:430,height:932});await page.locator('[data-battle-panel="actions"]').click();await capture('battle-430');
await page.setViewportSize({width:320,height:568});await page.reload();await page.waitForTimeout(400);const reloaded=await saved();checks.push({name:'battle-reload',phase:reloaded.combat.phase,revision:reloaded.revision,heroResources:reloaded.inventory.resourcesByOwner[reloaded.identity.protagonistId]});await capture('battle-resume-320');
await writeFile(out+'/interaction-checks.json',JSON.stringify(checks,null,2));
console.log(JSON.stringify(checks.map(c=>({...c,bodyText:c.bodyText?.slice(-250)}))));
await browser.close();
