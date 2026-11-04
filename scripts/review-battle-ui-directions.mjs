import {chromium,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
if(!process.argv[2])throw Error('Provide the standalone preview HTML path');
const out=resolve(process.argv[3]??'docs/design/battle-ui-directions');await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL==='chromium'?undefined:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:736,height:1100},deviceScaleFactor:1}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(pathToFileURL(resolve(process.argv[2])).href);const frame=page.frameLocator('iframe'),next=frame.getByRole('button',{name:'次の案',exact:true});await next.waitFor();const report=[];
 for(const look of ['cinema','silver','vermilion']){
  const screen=frame.locator(`.nb-screen.${look}`);await expect(screen).toBeVisible();await screen.locator('.nb-quick svg').first().waitFor();
  if(look==='silver'){await expect(screen.locator('[data-slot="1"]')).toContainText('構え崩し');await screen.locator('[data-open="edit"]').click();await screen.locator('[data-edit-slot="1"]').click();await screen.locator('[data-replace="1"]').click();await screen.getByRole('button',{name:'閉じる',exact:true}).click();await expect(screen.locator('[data-slot="1"]')).toContainText('横薙ぎ');}
  for(const width of [390,320]){
   await screen.evaluate((el,w)=>{el.style.width=w+'px';el.style.maxWidth=w+'px';},width);await page.evaluate(()=>new Promise(requestAnimationFrame));
   const result=await screen.evaluate(el=>{const root=el.getBoundingClientRect(),buttons=[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length);return{width:root.width,height:root.height,overflow:buttons.filter(b=>{const r=b.getBoundingClientRect();return r.left<root.left-1||r.right>root.right+1||r.top<root.top-1||r.bottom>root.bottom+1||b.scrollWidth>b.clientWidth+1;}).map(b=>b.textContent.trim()||b.getAttribute('aria-label')),gap:el.querySelector('.nb-console').getBoundingClientRect().top-el.querySelector('.nb-squad').getBoundingClientRect().bottom};});
   expect(result.overflow).toEqual([]);expect(result.gap).toBeGreaterThanOrEqual(3);await screen.evaluate(el=>el.style.setProperty('--ui-text','16px'));const largeType=await screen.evaluate(el=>[...el.querySelectorAll('button')].filter(b=>b.getClientRects().length&&b.scrollWidth>b.clientWidth+1).map(b=>b.textContent.trim()));expect(largeType).toEqual([]);await screen.evaluate(el=>el.style.setProperty('--ui-text','14px'));await screen.screenshot({path:join(out,`${look}-${width}.png`)});report.push({look,...result});
  }
  await screen.evaluate(el=>{el.style.width='390px';el.style.maxWidth='390px';});
  if(look==='cinema'){
   await screen.locator('[data-open="edit"]').click();await screen.locator('[data-edit-slot="1"]').click();await screen.locator('[data-replace="3"]').click();await expect(screen.locator('[data-edit-slot="1"]')).toContainText('構え崩し');await screen.screenshot({path:join(out,'edit-cinema.png')});await screen.getByRole('button',{name:'閉じる',exact:true}).click();await expect(screen.locator('[data-slot="1"]')).toContainText('構え崩し');await screen.locator('[data-slot="1"]').click();await expect(screen.locator('.nb-guide')).toContainText('構え崩しを発動');await expect(screen.getByRole('dialog')).toBeHidden();
   const before=await screen.locator('.nb-guide').textContent();await screen.locator('[data-slot="0"]').hover();await page.mouse.down();await page.waitForTimeout(520);await page.mouse.up();await expect(screen.getByRole('dialog')).toBeVisible();expect(await screen.locator('.nb-guide').textContent()).toBe(before);await page.keyboard.press('Escape');await screen.locator('[data-slot="0"]').click();await expect(screen.locator('.nb-guide')).toContainText('斬撃を発動');await expect(screen.getByRole('dialog')).toBeHidden();
  }
  if(look==='silver'){await screen.locator('[data-open="all"]').click();await expect(screen.locator('[data-sheet-kind="all"]')).toBeVisible();await screen.screenshot({path:join(out,'all-skills-silver.png')});await screen.locator('[data-cast="1"]').click();await expect(screen.getByRole('dialog')).toBeHidden();await expect(screen.locator('.nb-guide')).toContainText('横薙ぎを発動');}
  if(look!=='vermilion')await next.click();
 }
 expect(errors).toEqual([]);await writeFile(join(out,'REVIEW.json'),JSON.stringify({checks:'Three layouts at 390px and 320px, visible control bounds including enlarged type, shared preset editing, direct casting, long-press info, all-skill access, no page errors',screens:report},null,2)+'\n');console.log('Verified three UI directions, six sizes and shared skill editing');
}finally{await browser.close();}
