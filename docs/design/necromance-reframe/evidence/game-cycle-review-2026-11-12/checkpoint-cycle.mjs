import {chromium} from '/Users/yuto/workspace/necromance-brave/node_modules/playwright-core/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const out=process.env.NB_CYCLE_OUTPUT;if(!out)throw new Error('Fresh NB_CYCLE_OUTPUT required');await mkdir(out);
const fixtures=new URL('./preparation-fixtures-02/',import.meta.url);
const browser=await chromium.launch({channel:'chrome',headless:true});
const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
const notes=[];
async function read(page){return page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('necromance-brave-necromance-v1',1);r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readonly'),q=tx.objectStore('save').get('current');tx.oncomplete=()=>{db.close();resolve(JSON.parse(q.result.current));};tx.onerror=()=>reject(tx.error);};}));}
async function load(name){const page=await context.newPage();await page.goto('http://127.0.0.1:4187/necromance-opening.html');const current=await readFile(new URL(name+'.json',fixtures),'utf8');await page.evaluate(({current,generation})=>new Promise((resolve,reject)=>{const r=indexedDB.open('necromance-brave-necromance-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('save');r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readwrite');tx.objectStore('save').put({generation,current,backups:[],archives:[]},'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};}),{current,generation:JSON.parse(current).revision});await page.reload();await page.waitForTimeout(200);notes.push({checkpoint:name,inputScope:'CANONICAL_RUNTIME_REPLAY_NOT_VISIBLE_ROUTE_COMPLETION'});return page;}
async function shot(page,name){await page.screenshot({path:out+'/'+name+'.png'});const s=await read(page);const view=await page.evaluate(()=>({text:document.body.innerText,selectedForgeSlot:document.querySelector('[data-slot-switch][data-selected="true"]')?.getAttribute('data-slot-switch'),upgradeButtonCount:document.querySelectorAll('[data-run="upgrade-item"]').length,controls:[...document.querySelectorAll('button,select')].map(e=>{const r=e.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {text:e.innerText,run:e.dataset.run,slot:e.dataset.slotSwitch,disabled:!!e.disabled,centerHit:!!h&&(h===e||e.contains(h)),y:r.y,height:r.height};})}));notes.push({name,revision:s.revision,version:s.rules.rulesetVersion,site:s.expedition.siteId,location:s.expedition.location,campaignActive:s.campaign?.active,campaignDepth:s.campaign?.depth,hero:s.inventory.resourcesByOwner[s.identity.protagonistId],wallet:s.inventory.wallet,deployed:s.ownership.deployedIds,policies:Object.fromEntries(s.ownership.ownedIds.map(id=>[id,s.actors.undeadById[id].policy])),equipment:s.inventory.equipment,lastOperation:s.receipts.commands.at(-1)?.operation,view});await flush();console.log(name);}
async function flush(){await writeFile(out+'/checkpoint-journey.json',JSON.stringify({scope:'ISOLATED_LEGITIMATE_CHECKPOINT_UI_NOT_UNASSISTED_END_TO_END',notes},null,2));}
async function click(page,selector,label){try{await page.locator(selector).first().click({timeout:2500});await page.waitForTimeout(300);notes.push({action:label,status:'CLICKED'});}catch(e){notes.push({action:label,status:'BLOCKED',error:e.message.slice(0,1400)});}await flush();}
let page=await load('normal-base');await click(page,'nav [data-tab="roster"]','死霊庫');await shot(page,'01-roster-before');
await click(page,'[data-roster-action="add"]','待機個体を配備');await shot(page,'02-roster-added');
await click(page,'[data-roster-action="toggle-policy"]','方針変更');await shot(page,'03-policy-changed');
await click(page,'nav [data-tab="explore"]','探索へ');await shot(page,'04-base-explore');
await click(page,'.nb-frame-footer [data-primary-action]','入口へ出発');await shot(page,'05-field');
await click(page,'nav [data-tab="home"]','遠征中の拠点タブ');await shot(page,'06-home-in-field');await page.close();
page=await load('equipment-loot-pending');await shot(page,'07-loot-checkpoint');
await click(page,'[data-run="campaign-body-MATERIAL"]','身体を素材化');await shot(page,'08-loot-resolved');
await click(page,'[data-run="campaign-return"]','長編から帰還');await shot(page,'09-returned');await page.close();
page=await load('equipment-loot-base');await click(page,'nav [data-tab="prep"]','準備');
await page.getByRole('combobox',{name:'準備のカテゴリ',exact:true}).selectOption('equipment');await shot(page,'10-forge');
await click(page,'[data-slot-switch="helm"]','兜の部位ボタン');await shot(page,'11-forge-after-helm');
await click(page,'[data-equip-item-id]','戦利品を装着');await shot(page,'12-after-equip');
await page.setViewportSize({width:320,height:568});await shot(page,'13-forge-320');
await click(page,'nav [data-tab="home"]','鍛冶後の拠点');await shot(page,'14-hub-before-redepart');
await click(page,'[data-hub-action="descent"]','再出撃');await shot(page,'15-redepart');await page.close();
await browser.close();
