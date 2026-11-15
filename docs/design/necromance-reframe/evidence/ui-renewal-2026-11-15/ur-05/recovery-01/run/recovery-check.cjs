const fs=require('node:fs/promises'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),{chromium}=require('@playwright/test');
(async()=>{
 const input=path.resolve(process.argv[2]),longInput=path.resolve(process.argv[3]),out=path.resolve(process.argv[4]);
 await fs.mkdir(out);const browser=await chromium.launch({headless:true}),checks=[],layouts=[],errors=[];
 try {
  const page=await browser.newPage({viewport:{width:1300,height:1150}});
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.studySideEffects=[];
   const stop=key=>(...args)=>{window.studySideEffects.push(key);throw Error('Unexpected study side effect: '+key);};
   Object.defineProperty(window,'indexedDB',{value:{open:stop('indexedDB.open'),deleteDatabase:stop('indexedDB.deleteDatabase')}});
   for(const key of ['setItem','removeItem','clear'])Storage.prototype[key]=stop('storage.'+key);
   window.fetch=stop('fetch');
  });
  const open=async folder=>{await page.goto(pathToFileURL(path.join(folder,'mockup-study.html')).href);await page.waitForFunction(()=>window.mockupStudy);};
  await open(input);
  const d=await page.evaluate(()=>JSON.parse(document.querySelector('#fixture').textContent)),saved=JSON.stringify(d);
  const show=(id,z=1)=>page.evaluate(([id,z])=>window.mockupStudy.showDetail(id,'ACQUIRE',z),[id,z]);
  const snap=()=>page.evaluate(()=>window.mockupStudy.snapshot());
  const click=key=>page.locator('#small [data-recovery-action="'+key+'"]').filter({visible:true}).first().click();
  const test=async(id,fn)=>{await fn();checks.push({id,passed:true});};
  const text=()=>page.locator('#small .content').textContent();
  const shot=async name=>{for(const size of ['large','small'])await page.locator('#'+size).screenshot({path:path.join(out,name+'-'+size+'.png')});};
  await test('opening-defeat-respects-registered-safe-site-and-rescue-failure-keeps-hero-hp',async()=>{
   const {NecromanceOpeningRules:R}=await import(pathToFileURL(path.join(process.cwd(),'packages/cardinal-engine/dist/index.js')).href);
   for(const [id,site,hp]of [['R_DEFEAT_BASE','B0',0],['R_DEFEAT_SAFE','D1_SAFE',0],['R_RESCUE_FAILED','D1_SAFE',d.journey.resourcesAfter.hp]]){
    await show(id);const s=(await snap()).recovery;assert.equal(s.outcome,'DEFEAT');assert.equal(s.siteId,site);assert.equal(s.hp,hp);assert((await text()).includes(R.site(site).label));
   }
   assert(d.journey.resourcesAfter.hp>0);await shot('rescue-failed');
  });
  await test('retreat-keeps-current-field-and-does-not-show-a-return-or-victory',async()=>{
   await show('R_RETREAT_FIELD');const s=(await snap()).recovery;assert.equal(s.siteId,'D1_ENTRY');assert.equal(s.outcome,'RETREAT');assert.equal(s.hp,d.journey.resourcesAfter.hp);
   assert(!(await text()).includes('帰還しました'));assert(!(await text()).includes('勝利しました'));await click('OPEN_LOCATION');assert.equal((await snap()).lastIntent.viewAction,'OPEN_LOCATION');
  });
  await test('failed-battle-has-no-body-choice-or-new-reward-and-retains-identity-and-growth',async()=>{
   for(const id of ['R_DEFEAT_BASE','R_DEFEAT_SAFE','R_RESCUE_FAILED','R_RETREAT_FIELD']){
    await show(id);assert.equal(await page.locator('#small [data-journey-view]').count(),0);const s=await snap();assert.deepEqual(s.recovery.confirmed,d.recovery.confirmed);assert((await text()).includes('今回の勝利報酬はありません'));assert((await text()).includes('回復と再構成は自動では行いません'));assert.equal(await page.locator('#small .back').isDisabled(),true);
   }
  });
  await test('save-wait-and-restore-wait-block-back-and-all-actions-without-announcing-completion',async()=>{
   for(const id of ['R_SAVE_BUSY','R_RESTORE_BUSY']){await show(id);assert.equal((await snap()).recovery.saveStop,true);assert.equal(await page.locator('#small button:not([disabled])').count(),0);assert((await text()).includes('まだ完了を確認できていません'));}
  });
  await test('failure-conflict-quota-and-simulation-fault-remain-distinct-and-never-auto-retry',async()=>{
   const titles=new Set();for(const id of ['R_SAVE_FAILED','R_SAVE_CONFLICT','R_SAVE_QUOTA','R_SAVE_BLOCKED','R_SIMULATION_FAULT']){
    await show(id);titles.add(await page.locator('#small h1').textContent());assert.equal((await snap()).recovery.saveStop,true);await click('RELOAD');const s=await snap();assert.equal(s.detailView,id);assert.equal(s.lastIntent.executed,false);assert.equal(s.lastIntent.viewAction,'RELOAD');assert.equal(s.lastIntent.operation,undefined);assert.equal(await page.locator('#small .coins').count(),0);
   }assert.equal(titles.size,5);
  });
  await test('unsupported-or-corrupt-current-save-does-not-infer-wallet-or-start-a-new-game',async()=>{
   for(const id of ['R_SAVE_UNSUPPORTED','R_SAVE_CORRUPT']){await show(id);assert(!(await text()).includes('Col'));assert.equal(await page.locator('#small [data-preview="新しい旅"]').count(),0);await click('EXPORT');assert.equal((await snap()).detailView,id);assert.equal((await snap()).lastIntent.executed,false);assert.equal((await snap()).lastIntent.viewAction,'EXPORT');}
  });
  await test('backup-selection-requires-review-and-cancel-keeps-current-data',async()=>{
   await show('R_BACKUPS');await click('VIEW:R_RESTORE_CONFIRM');assert.equal((await snap()).detailView,'R_RESTORE_CONFIRM');assert((await text()).includes('現在の旅のセーブデータ'));assert((await text()).includes('保存時点より後の進行は戻ります'));assert((await text()).includes('所持品や所持金は合算しません'));assert((await text()).includes('退避や保存に失敗した場合は、置き換えを中止'));
   await click('VIEW:R_BACKUPS');assert.deepEqual((await snap()).recovery.confirmed,d.recovery.confirmed);await click('VIEW:R_RESTORE_CONFIRM');await click('RESTORE');const s=await snap();assert.equal(s.detailView,'R_RESTORE_CONFIRM');assert.equal(s.lastIntent.backupIndex,0);assert.equal(s.lastIntent.executed,false);
  });
  await test('unusable-backup-and-rejected-import-never-offer-a-replacement-as-success',async()=>{
   await show('R_BACKUP_UNSUPPORTED');assert.equal(await page.locator('#small [data-recovery-action="NONE"]').isDisabled(),true);
   await show('R_NO_BACKUP');assert.equal(await page.locator('#small [data-recovery-action="RESTORE"]').count(),0);
   await show('R_IMPORT_REJECTED');assert((await text()).includes('現在のセーブデータは置き換えていません'));assert.equal(await page.locator('#small [data-recovery-action="RESTORE"]').count(),0);
  });
  await test('successful-reload-is-a-separate-example-and-resume-does-not-replay-a-command',async()=>{
   await show('R_SAVE_RELOADED');assert.equal((await snap()).recovery.saveStop,false);assert((await text()).includes('未確定の技・対象・指示は解除'));await click('RESUME');assert.equal((await snap()).lastIntent.executed,false);assert.equal((await snap()).lastIntent.viewAction,'RESUME');assert.equal((await snap()).lastIntent.operation,undefined);
  });
  await test('missing-or-unsupported-backup-remains-unavailable-after-viewing-recovery-help',async()=>{
   for(const [id,status]of [['R_NO_BACKUP','NONE'],['R_BACKUP_UNSUPPORTED','UNSUPPORTED']]){
    await show(id);await click('VIEW:R_SAVE_MENU');await click('VIEW:R_BACKUPS');assert.equal((await snap()).recovery.backupAvailability,status);assert.equal(await page.locator('#small [data-recovery-action="VIEW:R_RESTORE_CONFIRM"]').count(),0);assert.equal(await page.locator('#small [data-recovery-action="RESTORE"]').count(),0);
   }
  });
  await test('settings-and-failed-upgrade-link-to-recovery-without-changing-the-item',async()=>{
   await page.evaluate(()=>window.mockupStudy.show('S16'));await page.locator('#small [data-preview="現在のセーブとバックアップを見る"]').click();assert.equal((await snap()).detailView,'R_SAVE_MENU');
   await show('P_UPGRADE_FAILED');await page.locator('#small [data-journey-view="R_SAVE_FAILED"]').filter({visible:true}).first().click();assert.equal((await snap()).detailView,'R_SAVE_FAILED');assert.equal((await snap()).recovery.confirmed.itemId,d.preparation.items.DROP.before.id);
  });
  const views=await page.locator('#journey-view option').evaluateAll(es=>es.map(e=>e.value).filter(v=>v.startsWith('R_')));assert.equal(views.length,20);
  for(const [variant,folder]of [['NORMAL',input],['LONG_NAMES',longInput]]){
   await open(folder);for(const id of views)for(const z of [1,2]){
    await show(id,z);layouts.push(...await page.locator('.device').evaluateAll((es,meta)=>es.map(e=>{const c=e.querySelector('.content');return {...meta,size:e.id,rootOverflow:e.scrollWidth>e.clientWidth+1,contentOverflow:c.scrollWidth>c.clientWidth+1,contentHeight:c.clientHeight,shortControls:[...e.querySelectorAll('button')].filter(b=>b.getClientRects().length&&b.getBoundingClientRect().height<43.9).map(b=>b.textContent)};}),{id,scale:z,variant}));
    if(variant==='NORMAL'&&z===2&&['R_DEFEAT_SAFE','R_SAVE_CONFLICT','R_SAVE_UNSUPPORTED','R_RESTORE_CONFIRM','R_SAVE_BUSY'].includes(id))await shot(id.toLowerCase());
   }
   assert.deepEqual(await page.evaluate(()=>window.studySideEffects),[]);
  }
  await open(input);assert.equal(JSON.stringify(await page.evaluate(()=>JSON.parse(document.querySelector('#fixture').textContent))),saved);
  await test('retreat-confirmation-cancel-keeps-the-battle-selection-and-emits-no-action',async()=>{
   await page.evaluate(()=>window.mockupStudy.battleExample('TARGET','RESERVATION',3));const before=(await snap()).battle;
   await page.locator('#small [data-battle-action="status"]').filter({visible:true}).first().click();await page.locator('#small [data-battle-action="retreat"]').filter({visible:true}).first().click();await page.locator('#small [data-battle-action="history"]').filter({visible:true}).first().click();const after=(await snap()).battle;
   assert.equal(after.abilityId,before.abilityId);assert.equal(after.targetId,before.targetId);assert.equal((await snap()).lastIntent?.operation,undefined);
  });
  const failures=layouts.filter(x=>x.rootOverflow||x.contentOverflow||x.contentHeight<80||x.shortControls.length);
  const result={scope:'STATIC_RECOVERY_DISPLAYS_NOT_RUNTIME_STORAGE_OR_RELEASE_PASS',passed:!failures.length&&!errors.length,checks,views:views.length,layouts,failures,pageErrors:errors,normalFixtureUnchanged:true,rulesetVersion:null,normalSaveCreated:false,gameRuntimeExecuted:false,physicalDeviceEvaluated:false,qualityScore:null};
  await fs.writeFile(path.join(out,'recovery-check.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({checks:checks.length,views:views.length,layouts:layouts.length,failures,errors}));assert.deepEqual(failures,[]);assert.deepEqual(errors,[]);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
