# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: game.spec.ts >> authored enemy initiative is announced and player input stays disabled across reload
- Location: tests/game.spec.ts:391:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator:  getByText('敵が先制', { exact: true })
Expected: visible
Received: hidden
Timeout:  15000ms

Call log:
  - Expect "toBeVisible" getByText('敵が先制', { exact: true }) with timeout 15000ms
  - waiting for getByText('敵が先制', { exact: true })
    23 × locator resolved to <span>…</span>
       - unexpected value "hidden"

```

```yaml
- banner: 第1層 / 腐竜の墓所
- main "冒険画面":
  - region "戦闘フィールドとコマンド":
    - img "四人の隊列と敵の戦闘フィールド"
    - button "行動順"
    - list "行動順。詳細は行動順ボタンで確認できます":
      - listitem: 次 敵
      - listitem: 2 自分
      - listitem: 3 攻撃役
    - button "敵の情報"
    - heading "執行者コボルドロード" [level=1]
    - text: HP 2750 / 2750 体幹 0 / 100 体幹を守っている（あと20カウント） 3段連携で体勢を崩せる
    - article:
      - button "ルドアスの状態"
      - text: ルドアス 429 HP HP 429 / 429 ・ SP 100
    - article:
      - button "Stormの状態"
      - text: Storm 429 HP HP 429 / 429 ・ SP 100
    - article:
      - button "Bladeの状態"
      - text: Blade 429 HP HP 429 / 429 ・ SP 100
    - article:
      - button "テリフィの状態"
      - text: テリフィ 429 HP HP 429 / 429 ・ SP 100
    - strong: 次の行動を待っている
    - text: 攻撃対象：敵本体
    - button "次の行動へ":
      - strong: 次の行動へ
    - button "作戦を開く"
- status
- contentinfo "戦闘コマンド":
  - text: 残りSP 100
  - button "全スキル"
  - button "入れ替え"
  - button "道具を開く"
  - button "スラント・エッジを使う" [disabled]:
    - strong: スラント エッジ
    - text: 22 待機中
  - button "スラント・エッジの説明"
  - button "技を登録"
  - button "技を登録"
  - button "攻撃" [disabled]:
    - strong: 攻撃
  - button "交代" [disabled]:
    - strong: 交代
    - text: スキル後に交代
  - button "受け流し" [disabled]:
    - strong: 受け流し
    - text: 予兆を待つ
```

# Test source

```ts
  295 |  const save=createGameSave(40405),stock=CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1,0,42).stock,sub=structuredClone(stock.find(w=>w.weaponType==='RAPIER')!);sub.id='browser_dual_sub';save.inventory.playerOffHand=sub;
  296 |  save.profile.authority=CardinalUniqueSkillSynthesizer.synthesizeTier2Authority('SWORD_1H','RAPIER',{STR:700,AGI:1000,VIT:700,DEX:700});save.inventory.playerWallet.col=1e7;save.inventory.playerWallet.lowOre=99;
  297 |  const soul=structuredClone(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(2,42).souls[0]);save.inventory.playerSoulInventory=[soul];const g=new GameRuntime(save);g.refreshEquipment();await installEconomySave(page,save);
  298 |  await page.getByRole('button',{name:'ソウル',exact:true}).click();await page.locator('#lab-weapon').selectOption(sub.id);await page.locator('[data-action="socket"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
  299 |  let loaded=await readEconomySave(page);expect((loaded.inventory.playerOffHand as typeof sub).sockets[0]).toBe(soul.id);expect(loaded.inventory.playerEquippedWeapon.sockets[0]).toBeNull();
  300 |  await page.getByRole('button',{name:'主街',exact:true}).click();await page.getByRole('button',{name:'鍛冶',exact:true}).click();await page.locator('#smith-weapon').selectOption(sub.id);await page.getByRole('button',{name:'武器を強化する',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
  301 |  loaded=await readEconomySave(page);expect(loaded.inventory.playerOffHand?.plusLevel).toBe(1);await page.reload();expect((await readEconomySave(page)).inventory.playerOffHand?.plusLevel).toBe(1);
  302 | });
  303 | test('broker displays exact shrine progress and rewards and retains overflow supplies after partial claiming',async({page})=>{
  304 |  const save=createGameSave(50505);save.floors[0].counters.PARRY_COUNT=2;save.inventory.milestonePotionReserve=3;save.inventory.player.potions.cleanse=97;await installEconomySave(page,save);
  305 |  await page.getByRole('button',{name:'情報屋',exact:true}).click();await expect(page.locator('[data-milestone="2"]')).toContainText('パリィ成功 2 / 3回');await expect(page.locator('[data-milestone="2"]')).toContainText('魂の粉塵50');await page.getByRole('button',{name:'浄化薬を受け取る',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
  306 |  const after=await readEconomySave(page);expect(after.inventory.player.potions.cleanse).toBe(99);expect(after.inventory.milestonePotionReserve).toBe(1);await page.reload();await page.getByRole('button',{name:'情報屋',exact:true}).click();await expect(page.getByRole('button',{name:'浄化薬を受け取る',exact:true})).toBeDisabled();await expect(page.getByRole('heading',{name:'受取待ちの浄化薬 1個',exact:true})).toBeVisible();
  307 | });
  308 | test('settling a restored shrine victory completes its remaining requirement and grants dust once',async({page})=>{
  309 |  const save=createGameSave(50506),g=new GameRuntime(save);save.floors[0].counters.PARRY_COUNT=2;save.run.activeSpotId='SPOT_05_SHRINE';save.run.currentDepth=1;save.run.pendingNode=CardinalDungeonDAGGenerator.generate(1,'SPOT_05_SHRINE',save.profile.masterSeed)[0][0];save.run.combatSerial=1;
  310 |  const c=new CombatSession(g.party,g.ecosystem.monsters[0],0,new SeededPRNG(50506));c.telemetry.counts.PARRY_MASTER=1;c.enemy.hp=0;g.combat=c;await g.persist();await installEconomySave(page,save);await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');
  311 |  const won=await readEconomySave(page);expect(won.floors[0].milestoneFlags&4).toBe(4);expect(won.floors[0].counters.PARRY_COUNT).toBe(3);expect(won.inventory.playerWallet.soulDust).toBe(50);await page.reload();expect((await readEconomySave(page)).inventory.playerWallet.soulDust).toBe(50);
  312 | });
  313 | 
  314 | async function specialRouteSave(type:string,floor=1){
  315 |  for(let seed=0;seed<1000;seed++){const node=CardinalDungeonDAGGenerator.generate(floor,'SPOT_02_FIELD',seed).flat().find(n=>n.type===type&&!n.terminal);if(!node)continue;const save=createGameSave(60601);save.profile.masterSeed=seed;save.profile.currentActiveFloor=floor;save.run.activeSpotId='SPOT_02_FIELD';save.run.currentDepth=node.depth;return{g:new GameRuntime(save),node};}throw new Error('Missing browser special route');
  316 | }
  317 | test('recon reveals a fixed golden-bug encounter and its escape clock survives reload',async({page})=>{
  318 |  let chosen:{seed:number;lane:number}|undefined;for(let seed=0;seed<2000&&!chosen;seed++)for(const node of CardinalDungeonDAGGenerator.generate(1,'SPOT_02_FIELD',seed)[0])if(CardinalEncounterRules.plan(1,'SPOT_02_FIELD',node,seed,0)==='GOLDEN_BUG'){chosen={seed,lane:node.lane};break;}expect(chosen).toBeDefined();
  319 |  const save=createGameSave(60602);save.profile.masterSeed=chosen!.seed;save.inventory.player.baseStats={...save.inventory.player.stats,DEX:1000};save.profile.playerBaseStats={...save.inventory.player.baseStats};const g=new GameRuntime(save);g.refreshEquipment();g.startSpot('SPOT_02_FIELD');await g.persist();await installEconomySave(page,save);const card=page.locator(`[data-action="node"][data-value="${chosen!.lane}"]`);await expect(card).toContainText('黄金結晶虫の気配');await page.reload();await expect(card).toContainText('黄金結晶虫の気配');await card.click();await expect(page.getByRole('heading',{name:'黄金結晶虫',exact:true})).toBeVisible();await expect(page.getByText('逃走まであと25カウント',{exact:true})).toBeVisible();await page.reload();await expect(page.getByText('逃走まであと25カウント',{exact:true})).toBeVisible();
  320 | });
  321 | test('the back-row seal core disables front-only skills while normal attacks damage the selected core',async({page})=>{
  322 |  const save=createGameSave(60603),g=new GameRuntime(save);save.run.activeSpotId='SPOT_02_FIELD';save.run.combatSerial=1;const c=new CombatSession(g.party,g.ecosystem.monsters[4],0,g.random,undefined,'RULE_A_SEAL_CORE');c.rules!.state.targets[0].hp=c.rules!.state.targets[0].maxHp=1000000;g.combat=c;await g.persist();await installEconomySave(page,save);await openBattleTab(page,'スキル');await expect(page.locator('[data-action="target"][data-value="SEAL_CORE"]')).toContainText('後衛');await expect(page.locator('[data-action="skill"][data-value="SK_SW1_01"]')).toBeDisabled();await page.keyboard.press('Escape');await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const saved=await readEconomySave(page);expect(saved.run.combatSnapshot?.ruleState?.targets[0].hp).toBeLessThan(1000000);expect(saved.run.combatSnapshot?.enemy.damageImmune).toBe(true);await page.reload();await expect(page.locator('[data-action="target"][data-value="SEAL_CORE"]')).toContainText('後衛');
  323 | });
  324 | test('the normal ambush uses a player paper doll and preserves its visible parry stance',async({page})=>{
  325 |  const{g,node}=await specialRouteSave('NODE_07_RED_AMBUSH');g.chooseNode(node.lane);g.combat!.enemy.parryRemaining=6;await g.persist();await installEconomySave(page,g.save);await expect(page.locator('.enemy-stage .paper-doll')).toHaveCount(1);await expect(page.getByText('敵が受け流しの構え（あと6カウント）',{exact:true})).toBeVisible();await expect(page.locator('.actor-card')).toHaveCount(4);await page.reload();await expect(page.locator('.enemy-stage .paper-doll')).toHaveCount(1);await expect(page.getByText('敵が受け流しの構え（あと6カウント）',{exact:true})).toBeVisible();
  326 | });
  327 | test('monolith environmental protection persists during exploration and clears on town return',async({page})=>{
  328 |  const{g,node}=await specialRouteSave('NODE_08_MONOLITH');g.chooseNode(node.lane);await g.persist();await installEconomySave(page,g.save);await expect(page.getByText('石碑の加護',{exact:true})).toBeVisible();await page.reload();await expect(page.getByText('石碑の加護',{exact:true})).toBeVisible();await page.getByRole('button',{name:'街へ帰還する',exact:true}).click();const saved=await readEconomySave(page);expect(saved.run.environmentWard).toBeUndefined();expect(saved.inventory.player.environmentWard).toBeUndefined();
  329 | });
  330 | test('a saved VIP defeat returns safely without completing the rescue milestone',async({page})=>{
  331 |  const{g,node}=await specialRouteSave('NODE_06_VIP_RESCUE');g.chooseNode(node.lane);g.combat!.rules!.state.vip!.hp=0;await g.persist();await installEconomySave(page,g.save);await page.reload();await page.locator('[data-action="act"][data-value="NORMAL"]').click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const saved=await readEconomySave(page);expect(saved.floors[0].milestoneFlags&32).toBe(0);expect(saved.run.activeSpotId).toBe('SPOT_01_TOWN');expect(saved.inventory.player.hp).toBe(saved.inventory.player.maxHp);
  332 | });
  333 | 
  334 | test('engraved paper dolls retain equipment floors, identity and smooth transparent rasters',async({page})=>{
  335 |  const save=createGameSave(70707),sub=structuredClone(CardinalTownEconomyGenerator.generateTownMarketAndRecipes(21,0,42).stock.find(w=>w.weaponType==='RAPIER')!);sub.id='raster_sub';save.inventory.playerOffHand=sub;
  336 |  save.profile.authority=CardinalUniqueSkillSynthesizer.synthesizeTier2Authority('SWORD_1H','RAPIER',{STR:700,AGI:1000,VIT:700,DEX:700});
  337 |  await installEconomySave(page,save);
  338 |  const hero=page.locator('.hero canvas.paper-doll');await expect(hero).toHaveAttribute('data-rendered','true');await expect(hero).toHaveAttribute('data-floor','1');await expect(hero).toHaveAttribute('data-sub-floor','21');await expect(hero).toHaveAttribute('data-sub','RAPIER');
  339 |  await expect(page.locator('svg.paper-doll')).toHaveCount(0);await expect(page.locator('canvas.paper-doll[data-rendered="true"]')).toHaveCount(4);
  340 |  const pixels=await hero.evaluate((c:HTMLCanvasElement)=>{const data=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data,colors=new Set();let transparent=0,partial=0;for(let i=0;i<data.length;i+=4){if(data[i+3]===0)transparent++;else if(data[i+3]!==255)partial++;else colors.add(Array.from(data.slice(i,i+3)).join(','));}return{width:c.width,height:c.height,colors:colors.size,transparent,partial,smoothing:getComputedStyle(c).imageRendering};});
  341 |  expect(pixels.width).toBe(240);expect(pixels.height).toBe(320);expect(pixels.colors).toBeGreaterThan(16);expect(pixels.transparent).toBeGreaterThan(30000);expect(pixels.partial).toBeGreaterThan(0);expect(pixels.smoothing).toBe('auto');
  342 |  const identity=JSON.parse((await hero.getAttribute('data-identity'))!);expect(identity.seed).toBe(save.profile.masterSeed);expect(identity.mainItemId).toBe(save.inventory.playerEquippedWeapon.id);expect(identity.subItemId).toBe(sub.id);
  343 |  await page.reload();await expect(hero).toHaveAttribute('data-rendered','true');await expect(hero).toHaveAttribute('data-sub-floor','21');
  344 | });
  345 | 
  346 | test('equipping another weapon keeps the actual weapon after visiting the map and reloading',async({page})=>{
  347 |  const save=createGameSave(76543),weapon=structuredClone(CardinalTownEconomyGenerator.generateTownMarketAndRecipes(1,0,76543).stock.find(w=>w.weaponType==='KATANA')!);
  348 |  save.inventory.playerWeaponArsenal.push(weapon);await installEconomySave(page,save);
  349 |  await page.getByRole('button',{name:'装備の比較',exact:true}).click();
  350 |  await page.locator(`[data-equipment-preview="${weapon.id}"]`).click();await page.locator('#gear-equip').click();await page.locator('.ui-tabs [data-value="hub"]').click();
  351 |  const hero=page.locator('.town-hero canvas.paper-doll');await expect(hero).toHaveAttribute('data-main','KATANA');
  352 |  await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.locator('[data-floor-map]')).toBeVisible();await page.getByRole('button',{name:'主街',exact:true}).click();await expect(hero).toHaveAttribute('data-main','KATANA');
  353 |  expect(JSON.parse((await hero.getAttribute('data-identity'))!).mainItemId).toBe(weapon.id);
  354 |  await page.reload();await expect(hero).toHaveAttribute('data-main','KATANA');await expect(hero).toHaveAttribute('data-rendered','true');
  355 | });
  356 | 
  357 | test('authenticated HTTP sync reconnects offline changes and lets a second device restore with a local backup',async({page,browser})=>{
  358 |  test.setTimeout(90000);const {fileURLToPath}=await import('node:url'),{mkdir}=await import('node:fs/promises');const reviewRoot=fileURLToPath(new URL(`../../../docs/design/save-quality/${process.env.SAVE_STAGE==='before'?'before':'after'}/`,import.meta.url));await mkdir(reviewRoot,{recursive:true});const review=async(target:Page,name:string,conflict=false)=>{await target.getByRole('heading',{name:conflict?'使用する保存を選択':'クラウド保存',exact:true}).evaluate(e=>e.scrollIntoView({block:'start'}));await target.locator('#app-viewport').screenshot({path:`${reviewRoot}${name}-390.png`});};
  359 |  const {startSyncServer,hashToken}=await import('../../sync-server/dist/server.js');const {mkdtemp,rm}=await import('node:fs/promises');const {join}=await import('node:path');const {tmpdir}=await import('node:os');
  360 |  const dir=await mkdtemp(join(tmpdir(),'necromance-browser-cloud-')),token='c'.repeat(43),service=await startSyncServer({dataDir:dir,accounts:[{accountId:'browser',tokenHash:hashToken(token)}],port:0});
  361 |  const other=await browser.newContext({viewport:{width:390,height:844}});
  362 |  try{
  363 |   const save=createGameSave(80880);save.inventory.playerWallet.col=10000;await installEconomySave(page,save);await page.getByRole('button',{name:'保存同期',exact:true}).click();
  364 |   await page.locator('#cloud-endpoint').fill(service.url);await page.locator('#cloud-token').fill(token);await page.getByRole('button',{name:'接続して同期',exact:true}).click();await expect(page.locator('#cloud-status')).toHaveText('同期先に接続済み');await expect(page.locator('#cloud-token')).toHaveValue('');await review(page,'connected');
  365 |   await page.context().setOffline(true);await page.getByRole('button',{name:'武具店',exact:true}).click();await page.getByRole('button',{name:'回復薬を購入',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const local=await readEconomySave(page);expect(local.inventory.playerWallet.col).toBeLessThan(10000);
  366 |   await page.getByRole('button',{name:'主街',exact:true}).click();await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.locator('#cloud-status')).toContainText('端末保存済み');await page.reload();await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.locator('#cloud-status')).toContainText('端末保存済み');
  367 |   await review(page,'offline');await page.context().setOffline(false);await page.getByRole('button',{name:'再送する',exact:true}).click();await expect(page.locator('#cloud-status')).toHaveText('同期先に接続済み');
  368 |   const second=await other.newPage();await installEconomySave(second,createGameSave(80881));await second.getByRole('button',{name:'保存同期',exact:true}).click();await second.locator('#cloud-endpoint').fill(service.url);await second.locator('#cloud-token').fill(token);await second.getByRole('button',{name:'接続して同期',exact:true}).click();await expect(second.getByRole('heading',{name:'使用する保存を選択',exact:true})).toBeVisible();await review(second,'cloud-conflict',true);
  369 |   await second.getByRole('button',{name:'クラウドを採用',exact:true}).click();let restored=await readEconomySave(second);expect(restored.profile.accountId).toBe(80880);expect(restored.inventory.playerWallet.col).toBe(local.inventory.playerWallet.col);await expect(second.getByRole('button',{name:'端末バックアップへ戻す',exact:true})).toBeVisible();await review(second,'cloud-restored');
  370 |   await second.getByRole('button',{name:'端末バックアップへ戻す',exact:true}).click();restored=await readEconomySave(second);expect(restored.profile.accountId).toBe(80881);
  371 |   const authState=await second.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});try{return await new Promise<any>(resolve=>{const r=db.transaction('save').objectStore('save').get('cloud');r.onsuccess=()=>resolve(r.result);});}finally{db.close();}});expect(authState.config.token).toBe(token);expect(JSON.stringify(restored)).not.toContain(token);
  372 |  }finally{await page.context().setOffline(false).catch(()=>{});await other.close();await service.close();await rm(dir,{recursive:true,force:true});}
  373 | });
  374 | 
  375 | test('the skill book lists twelve branches per weapon with unlock and per-skill mastery progress after reload',async({page})=>{
  376 |  const save=createGameSave(84084);save.inventory.player.skillMastery={SK_SW1_07:150};save.profile.proficiencyMap.SWORD_1H=100;await installEconomySave(page,save);await page.getByRole('button',{name:'剣技手帳',exact:true}).click();
  377 |  await expect(page.locator('[data-skill-book]')).toHaveCount(12);await expect(page.locator('[data-skill-book="SK_SW1_07"]')).toContainText('技熟練 150.0 / 200.0');await expect(page.locator('[data-skill-book="SK_SW1_12"]')).toContainText('未習得 / 武器熟練850');
  378 |  await page.locator('#skillbook-weapon').selectOption('DAGGER');await expect(page.locator('[data-skill-book]')).toHaveCount(12);await page.reload();await page.getByRole('button',{name:'剣技手帳',exact:true}).click();await expect(page.locator('[data-skill-book="SK_SW1_07"]')).toContainText('技熟練 150.0');
  379 | });
  380 | 
  381 | test('modern opening resistance and its chain counter remain visible after restoring a battle',async({page})=>{
  382 |  const game=new GameRuntime(createGameSave(99006));
  383 |  game.combat=new CombatSession(game.party,CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));
  384 |  game.save.run.activeSpotId='SPOT_06_LABYRINTH';await game.persist();
  385 |  await installEconomySave(page,game.save);
  386 |  await expect(page.getByText('体幹を守っている（あと20カウント）',{exact:true})).toBeVisible();
  387 |  await page.reload();
  388 |  await expect(page.getByText('体幹を守っている（あと20カウント）',{exact:true})).toBeVisible();
  389 | });
  390 | 
  391 | test('authored enemy initiative is announced and player input stays disabled across reload',async({page})=>{
  392 |  const game=new GameRuntime(createGameSave(99009));
  393 |  const definition=CardinalReachableCombatRules.apply(CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],true,{damageBps:10000,waitBps:10000,openingPartyWaitCounts:1});
  394 |  game.combat=new CombatSession(game.party,definition,2,new SeededPRNG(42));game.save.run.activeSpotId='SPOT_06_LABYRINTH';await game.persist();
> 395 |  await installEconomySave(page,game.save);await expect(page.getByText('敵が先制',{exact:true})).toBeVisible();await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();
      |                                                                                             ^ Error: expect(locator).toBeVisible() failed
  396 |  await page.reload();await expect(page.getByText('敵が先制',{exact:true})).toBeVisible();await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();
  397 | });
  398 | 
  399 | test('new registrations use long campaign quests and the quest book retains reports after reload',async({page})=>{
  400 |  await page.goto('/');await page.getByRole('button',{name:'この名前で登録する'}).click();await page.getByRole('button',{name:'この三人と出発する'}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.locator('[data-floor-quest]')).toHaveCount(12);
  401 |  const created=await readEconomySave(page);expect(created.profile.campaignRulesetVersion).toBe('1.0.0');
  402 |  const save=createGameSave(99101,undefined,{campaign:true});save.floors[0].spotExplorePct[1]=80;save.floors[0].counters.QUEST_NORMAL_WINS=60;await installEconomySave(page,save);await page.getByRole('button',{name:'依頼手帳',exact:true}).click();
  403 |  const quest=page.locator('[data-floor-quest="Q_F001_SUPPLY_1"]');await quest.getByRole('button',{name:'街で報告する',exact:true}).click();await expect(quest.getByText('報告後の記録',{exact:true})).toBeVisible();await expect(quest.getByRole('button',{name:'報告済み',exact:true})).toBeDisabled();
  404 |  await page.reload();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(quest).toContainText('報告済み');const stored=await readEconomySave(page);expect(stored.floors[0].questClaims).toEqual(['Q_F001_SUPPLY_1']);
  405 | });
  406 | 
  407 | test('party quest acceptance is required and persists independently from reporting', async ({ page }) => {
  408 |   const save = createGameSave(42110, undefined, { partyQuests: 'STANDARD' });
  409 |   save.floors[0].spotExplorePct[1] = 80;
  410 |   save.floors[0].counters.QUEST_NORMAL_WINS = 100;
  411 |   await installEconomySave(page, save);
  412 |   await page.getByRole('button', { name: '依頼手帳', exact: true }).click();
  413 |   const quest = page.locator('[data-floor-quest="Q_F001_SUPPLY_1"]');
  414 |   await expect(quest).toContainText('未受注');
  415 |   await quest.getByRole('button', { name: '受注する', exact: true }).click();
  416 |   await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'false');
  417 |   await expect(quest).toContainText('進行中');
  418 |   await page.reload();
  419 |   await page.getByRole('button', { name: '依頼手帳', exact: true }).click();
  420 |   await expect(quest).toContainText('進行中');
  421 |   await quest.getByRole('button', { name: '街で報告する', exact: true }).click();
  422 |   await expect(quest).toContainText('報告済み');
  423 |   const restored = await readEconomySave(page);
  424 |   expect(restored.profile.partyQuests!.instances.Q_F001_SUPPLY_1.status).toBe('CLAIMED');
  425 | });
  426 | test('legacy campaigns opt in explicitly and unexplored campaign preparations keep the boss button disabled',async({page})=>{
  427 |  const save=createGameSave(99102);save.floors[0].milestoneFlags=256;await installEconomySave(page,save);await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await page.getByRole('button',{name:'長編依頼に参加する',exact:true}).click();await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.getByRole('button',{name:'階層主の大扉',exact:true})).toBeDisabled();await expect(page.getByText('決戦準備の依頼が残っています。街の依頼手帳で進捗を確かめよう。',{exact:true})).toBeVisible();
  428 | });
  429 | test('cleared campaigns revisit earlier quest books and keep bosses defeated through reload',async({page})=>{
  430 |  const save=createGameSave(99103,undefined,{campaign:true});save.profile.highestFloorReached=100;save.profile.currentActiveFloor=100;for(const f of save.floors){f.bossRoomState=2;f.milestoneFlags=256;}await installEconomySave(page,save);
  431 |  await expect(page.getByRole('heading',{name:'第100層攻略記録',exact:true})).toBeVisible();await page.getByRole('combobox',{name:'到達済み階層',exact:true}).selectOption('5');await page.getByRole('button',{name:'この階層の街へ',exact:true}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.locator('[data-floor-quest]')).toHaveCount(16);await expect(page.getByRole('heading',{name:'第5層の依頼手帳',exact:true})).toBeVisible();
  432 |  await page.reload();await page.getByRole('button',{name:'地図',exact:true}).click();await expect(page.getByRole('button',{name:'守護者討伐済',exact:true})).toBeDisabled();expect((await readEconomySave(page)).floors[4].bossRoomState).toBe(2);
  433 | });
  434 | test('counter support and the manual recovery window allow a saved three-stage player chain',async({page})=>{
  435 |  const game=new GameRuntime(createGameSave(99204));game.save.run.activeSpotId='SPOT_06_LABYRINTH';game.combat=new CombatSession(game.party,CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters[7],2,new SeededPRNG(42));await game.persist();await installEconomySave(page,game.save);
  436 |  await openBattleTab(page,'作戦');await expect(page.getByRole('button',{name:'防御',exact:true})).toBeEnabled();await openBattleTab(page,'作戦');await page.getByRole('button',{name:'反撃支援を頼む',exact:true}).click();await openBattleTab(page,'スキル');await page.locator('[data-action="skill"][data-value="SK_SW1_01"]').click();await expect(page.getByRole('button',{name:'交代',exact:true})).toBeEnabled();await page.getByRole('button',{name:'交代',exact:true}).click();await page.getByRole('button',{name:'連携をつなぐ',exact:true}).click();await page.getByRole('button',{name:'連携をつなぐ',exact:true}).click();
  437 |  const stored=await readEconomySave(page);expect(stored.run.combatSnapshot?.telemetry.tripleChains).toBe(1);expect(stored.profile.counterSupport).toBe(true);expect(stored.profile.flawlessLateWins).toBeUndefined();await page.reload();await openBattleTab(page,'作戦');await expect(page.getByRole('button',{name:'反撃支援をやめる',exact:true})).toBeVisible();await page.getByRole('button',{name:'反撃支援をやめる',exact:true}).click();expect((await readEconomySave(page)).profile.counterSupport).toBeUndefined();
  438 | });
  439 | 
  440 | async function localArchives(page:Page){return page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});try{return await new Promise<any[]>(resolve=>{const s=db.transaction('save').objectStore('save'),keys=s.getAllKeys(),values=s.getAll();values.onsuccess=()=>resolve(values.result.filter((_,i)=>String(keys.result[i]).startsWith('archive:')));});}finally{db.close();}});}
  441 | test('corrupt current data opens recovery, retains the original and restores a backup without healing',async({page})=>{
  442 |  const save=createGameSave(81401);save.inventory.playerWallet.col=10000;save.inventory.player.hp=7;await installEconomySave(page,save);await page.getByRole('button',{name:'武具店',exact:true}).click();await page.getByRole('button',{name:'回復薬を購入',exact:true}).click();
  443 |  await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save'),r=s.get('current');r.onsuccess=()=>{r.result.inventory.playerWallet.col=-1;s.put(r.result,'current');};t.oncomplete=()=>resolve();});db.close();});
  444 |  await page.reload();await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'この名前で登録する',exact:true})).toHaveCount(0);expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(-1);await page.getByRole('button',{name:'保存版0を復元',exact:true}).click();expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(10000);expect((await readEconomySave(page)).inventory.player.hp).toBe(7);expect((await localArchives(page))[0].data.inventory.playerWallet.col).toBe(-1);
  445 | });
  446 | test('JSON import and export preserve local progress and reject invalid files without replacing it',async({page})=>{
  447 |  await page.goto('/');const save=createGameSave(81402);save.inventory.playerWallet.col=321;save.inventory.player.hp=23;await page.locator('#local-save-file').setInputFiles({name:'save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(save))});await expect(page.getByRole('button',{name:'保存同期',exact:true})).toBeVisible();await page.getByRole('button',{name:'保存同期',exact:true}).click();
  448 |  const downloadPromise=page.waitForEvent('download');await page.getByRole('button',{name:'この画面の進行を退避',exact:true}).click();const download=await downloadPromise,stream=await download.createReadStream();if(!stream)throw new Error('Missing backup download');const chunks:Buffer[]=[];for await(const chunk of stream)chunks.push(Buffer.from(chunk));const exported=JSON.parse(Buffer.concat(chunks).toString());expect(exported.inventory.playerWallet.col).toBe(321);expect(exported.inventory.player.hp).toBe(23);expect(exported.cloud).toBeUndefined();
  449 |  await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click(); const invalid=structuredClone(save);invalid.inventory.playerWallet.col=-99;await page.locator('#local-save-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))});await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toHaveCount(0);expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(321);
  450 | });
  451 | test('two real tabs reject stale writes and adopt the latest world only after an explicit reload',async({page,context})=>{
  452 |  const save=createGameSave(81403);save.profile.unallocatedStatPoints=2;await installEconomySave(page,save);const other=await context.newPage();await other.goto('/');await expect(other.getByRole('button',{name:/^VIT \d+ \+$/})).toBeVisible();await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await other.getByRole('button',{name:/^VIT \d+ \+$/}).click();await expect(other.getByRole('heading',{name:'別のタブで進行が更新されました',exact:true})).toBeVisible();const current=await readEconomySave(page);expect(current.inventory.player.baseStats!.STR).toBe(save.inventory.player.stats.STR+1);expect(current.inventory.player.baseStats!.VIT).toBe(save.inventory.player.stats.VIT);await expect(other.getByRole('button',{name:'地図',exact:true})).toBeDisabled();await other.getByRole('button',{name:'最新の端末保存を読み直す',exact:true}).click();await expect(other.getByRole('button',{name:new RegExp(`^STR ${current.inventory.player.baseStats!.STR} \\+$`)})).toBeVisible();await other.close();
  453 | });
  454 | test('a valid old-client write can be adopted explicitly while archiving the inconsistent original',async({page})=>{
  455 |  const save=createGameSave(81404);save.profile.unallocatedStatPoints=1;await installEconomySave(page,save);await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await page.evaluate(async()=>{const db=await new Promise<IDBDatabase>(resolve=>{const r=indexedDB.open('necromance-brave',1);r.onsuccess=()=>resolve(r.result);});await new Promise<void>(resolve=>{const t=db.transaction('save','readwrite'),s=t.objectStore('save'),r=s.get('current');r.onsuccess=()=>{r.result.inventory.playerWallet.col=777;s.put(r.result,'current');};t.oncomplete=()=>resolve();});db.close();});await page.reload();await expect(page.getByRole('heading',{name:'端末保存を確認してください',exact:true})).toBeVisible();await page.getByRole('button',{name:'原本を検証して採用',exact:true}).click();expect((await readEconomySave(page)).inventory.playerWallet.col).toBe(777);expect((await localArchives(page))[0].data.inventory.playerWallet.col).toBe(777);
  456 | });
  457 | test('quota failure rolls back the IDB transaction, retains unsaved progress and permits retry',async({page})=>{
  458 |  const save=createGameSave(81405);save.profile.unallocatedStatPoints=1;await installEconomySave(page,save);await page.evaluate(()=>{const original=IDBObjectStore.prototype.put;(window as any).__localPut=original;IDBObjectStore.prototype.put=function(value:any,key?:IDBValidKey){if(key==='local-meta')throw new DOMException('quota','QuotaExceededError');return original.call(this,value,key);};});await page.getByRole('button',{name:/^STR \d+ \+$/}).click();await expect(page.getByRole('alert')).toContainText('端末保存に失敗しました');expect((await readEconomySave(page)).profile.unallocatedStatPoints).toBe(1);await page.evaluate(()=>{IDBObjectStore.prototype.put=(window as any).__localPut;});await page.getByRole('button',{name:'地図から探索へ',exact:true}).click();await expect(page.getByRole('alert')).toHaveCount(0);expect((await readEconomySave(page)).profile.unallocatedStatPoints).toBe(0);expect((await readEconomySave(page)).inventory.player.baseStats!.STR).toBe(save.inventory.player.stats.STR+1);
  459 | });
  460 | 
  461 | test('keyboard focus, expanded text and reduced motion keep mobile controls usable',async({page})=>{
  462 |  await page.emulateMedia({reducedMotion:'reduce'});await page.setViewportSize({width:320,height:568});await page.goto('/');
  463 |  await expect(page.locator('meta[name="viewport"]')).not.toHaveAttribute('content',/user-scalable=no|maximum-scale=1/);
  464 |  await page.locator('[data-action="reroll-player"]').focus();await page.keyboard.press('Enter');await expect(page.locator('[data-action="reroll-player"]')).toBeFocused();
  465 |  await page.getByRole('button',{name:'この名前で登録する',exact:true}).click();await page.getByRole('button',{name:'この三人と出発する',exact:true}).click();
  466 |  await page.evaluate(()=>document.documentElement.style.fontSize='200%');await page.getByRole('button',{name:'地図',exact:true}).click();
  467 |  await expect(page.getByRole('main')).toBeFocused();await expect(page.locator('#zone-console')).toHaveAttribute('data-layout','map');
  468 |  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(await page.locator('#zone-stage').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
  469 |  await page.getByRole('button',{name:'主街',exact:true}).click();await page.getByRole('button',{name:'剣技手帳',exact:true}).click();await expect(page.locator('#skillbook-weapon')).toBeVisible();
  470 |  await page.locator('#skillbook-weapon').focus();await page.locator('#skillbook-weapon').selectOption('KATANA');await expect(page.locator('#skillbook-weapon')).toBeFocused();
  471 |  expect(await page.locator('#zone-stage').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);await page.screenshot({path:'test-results/mobile-expanded.png'});
  472 |  await page.evaluate(()=>{const el=document.createElement('button');el.className='pulse';el.id='motion-probe';document.body.append(el);});expect(await page.locator('#motion-probe').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
  473 | });
  474 | 
  475 | test('authored floor package reaches town, quests, market, live sub boss rule and offline resume',async({page,context})=>{
  476 |  const {CardinalFloorPackage:Pack,TIER1_STORIES,SPOTS}=await import('@necromance/cardinal-engine');
  477 |  const m=CardinalMonsterAndSoulGenerator.generateFloorEcosystem(1,42).monsters,intent={floor:1,masterSeed:42,storyThemeTitle:'接続の確認',spotNames:['検証の街','検証の外縁','検証の前線','検証の封印機構','検証の祠','検証の迷宮'],selectedSkeletons:{fieldMobs:[m[0].skeleton,m[1].skeleton],subDungeonMob:m[2].skeleton,labyrinthMob:m[3].skeleton,eliteA:'SKEL_WOLF',eliteB:m[5].skeleton,subBoss:m[6].skeleton,floorBoss:m[7].skeleton},subDungeonCombatRule:'RULE_C_VIP_RESCUE' as const,bossPhase2Concept:'守護者は次の構えへ移る'},pack=Pack.bakeFloorPackage(1,TIER1_STORIES[0],42,intent);
  478 |  await installEconomySave(page,createGameSave(123,undefined,{campaign:true}));await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click();await page.locator('#floor-package-file').focus();await page.locator('#floor-package-file').setInputFiles({name:'floor.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});await expect(page.locator('#status-message')).not.toHaveText('');await expect(page.locator('#hdr-floor')).toContainText('検証の街');
  479 |  await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.getByRole('main')).toContainText('検証の封印機構');await page.getByRole('button',{name:'武具店',exact:true}).click();await expect(page.getByRole('main')).toContainText(pack.economy.recipes[0].name);
  480 |  const saved=await readEconomySave(page),g=new GameRuntime(saved);g.state.milestoneFlags=1;g.startSpot(SPOTS[3]);g.save.run.currentDepth=10;await g.persist();await installEconomySave(page,g.save);await page.locator('[data-action="node"]').first().click();await expect(page.getByRole('main')).toContainText('護衛対象のHP');const before=await readEconomySave(page);expect(before.run.combatSnapshot.ruleState.rule).toBe('RULE_C_VIP_RESCUE');
  481 |  await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await context.setOffline(true);await page.reload();await expect(page.getByRole('main')).toContainText('護衛対象のHP');expect(await readEconomySave(page)).toEqual(before);
  482 | });
  483 | 
  484 | test('the real package file input rejects altered numeric data and keeps the durable save',async({page})=>{
  485 |  const {CardinalFloorPackage:Pack,TIER1_STORIES}=await import('@necromance/cardinal-engine');await installEconomySave(page,createGameSave(81309));await page.getByRole('button',{name:'保存同期',exact:true}).click();await expect(page.getByRole('main')).toHaveAttribute('aria-busy','false');const before=await readEconomySave(page),bad=Pack.bakeFloorPackage(1,TIER1_STORIES[0],42);bad.ecosystem.monsters[7].hp++;
  486 |  await page.getByText('保存ファイル・階層パックの読み込み',{exact:true}).click();await page.locator('#floor-package-file').focus();await page.locator('#floor-package-file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await expect(page.locator('#status-message')).toContainText('canonical definitions');expect(await readEconomySave(page)).toEqual(before);await expect(page.locator('#hdr-floor')).toContainText('自由都市はじまりの街');
  487 | });
  488 | 
  489 | test('authored inscriptions, companion dialogue and selected item lore are readable and survive offline reload',async({page,context})=>{
  490 |  const {CardinalFloorPackage:Pack,TIER1_STORIES,SPOTS}=await import('@necromance/cardinal-engine'),n=structuredClone(TIER1_STORIES[0]);n.monoliths=['検証用の碑文。{player_name}は古い道筋を写した。'];n.allyDialogue.DPS='{ally_dps}「検証用の会話だ。{ally_dps_weapon}は自分で整えてきた」';
  491 |  const g=new GameRuntime(createGameSave(81331,undefined,{campaign:true}));g.installFloorPackage(Pack.bakeFloorPackage(1,n,42));g.startSpot(SPOTS[1]);const node=CardinalDungeonDAGGenerator.generate(1,SPOTS[1],g.save.profile.masterSeed,true).flat().find(n=>n.type==='NODE_08_MONOLITH')!;g.save.run.currentDepth=node.depth;await g.persist();await installEconomySave(page,g.save);
  492 |  await page.locator('[data-action="node"][data-value="'+node.lane+'"]').click();await expect(page.locator('#status-message')).toContainText('検証用の碑文');await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await expect(page.locator('[data-story-kind="MONOLITH"]')).toContainText(g.save.profile.playerName);
  493 |  await page.getByRole('button',{name:'探索',exact:true}).click();await page.getByRole('button',{name:'街へ帰還する',exact:true}).click();await page.getByRole('button',{name:'主街',exact:true}).click();await page.locator('[data-action="talk"][data-value="DPS"]').click();await expect(page.locator('#status-message')).toContainText('検証用の会話');await page.locator('[data-action="talk"][data-value="DPS"]').click();
  494 |  const before=await readEconomySave(page);await page.getByRole('button',{name:'鍛冶',exact:true}).click();await page.getByRole('button',{name:'武具の記録を読む',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);const after=await readEconomySave(page);expect(after.run.randomState).toBe(before.run.randomState);expect(after.inventory).toEqual(before.inventory);expect(after.profile.narrative.entries.filter((e:any)=>e.kind==='DIALOGUE')).toHaveLength(3);
  495 |  await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);await expect(page.getByRole('heading',{name:'四人の足跡',exact:true})).toBeVisible();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await page.screenshot({path:'test-results/narrative-handbook.png'});
```