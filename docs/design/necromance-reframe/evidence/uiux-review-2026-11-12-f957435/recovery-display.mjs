import {chromium} from '/Users/yuto/workspace/necromance-brave/node_modules/playwright-core/index.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
const base=new URL('./',import.meta.url);
const out=new URL('recovery-display-final/',base);await mkdir(out);
const current=await readFile(new URL('recovery-final/returned-save.json',base),'utf8');
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
await page.goto('http://127.0.0.1:4187/necromance-opening.html');
await page.evaluate(({current,generation})=>new Promise((resolve,reject)=>{
 const r=indexedDB.open('necromance-brave-necromance-v1',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('save');
 r.onsuccess=()=>{const db=r.result,tx=db.transaction('save','readwrite');tx.objectStore('save').put({generation,current,backups:[],archives:[]},'current');tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};
}),{current,generation:JSON.parse(current).revision});
await page.reload();await page.locator('nav [data-tab="prep"]').click();
await page.getByRole('combobox',{name:'準備のカテゴリ',exact:true}).selectOption('recovery');
await page.screenshot({path:new URL('recovery-390.png',out).pathname});
await writeFile(new URL('observation.json',out),JSON.stringify({input:'recovery-final/returned-save.json',actualHero:JSON.parse(current).inventory.resourcesByOwner[JSON.parse(current).identity.protagonistId],visibleText:await page.locator('body').innerText()},null,2));
await browser.close();
