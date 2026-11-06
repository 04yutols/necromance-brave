# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: game.spec.ts >> cleared campaigns revisit earlier quest books and keep bosses defeated through reload
- Location: tests/game.spec.ts:429:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: '第5層の依頼手帳', exact: true })
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: '第5層の依頼手帳', exact: true }) with timeout 15000ms
  - waiting for getByRole('heading', { name: '第5層の依頼手帳', exact: true })

```

```yaml
- banner: 第5層 / 城塞都市バルディ 0 Col
- main "冒険画面":
  - text: 冒険の備え / 街の施設
  - button "主街へ戻る"
  - heading "依頼手帳" [level=1]
  - paragraph: 第5層 / 五層境界の攻略章
  - text: 報告できる依頼
  - strong: 0件
  - text: 報告済み
  - strong: 0 / 16件
  - paragraph: 決戦準備の残りは0件。必須依頼を街で報告すると、階層主へ挑めます。
  - region "第5層の依頼":
    - article:
      - text: 決戦準備 / 進行中
      - heading "第5層 境界の防毒幕：巡回路に残された印" [level=2]
      - paragraph: 五層境界の前線で防毒幕が傷み、補給隊の出発が止まった。守護者への対抗策と、前線を支える修復を同時に進める。 古戦場の石畳平原から補給隊の標識が消えた。崩れた坑道へ通じる道を調べ、行き交う脅威を減らしてほしい。
      - term: フィールドの開拓%
      - definition: 0 / 80
      - term: 通常種の巡回討伐
      - definition: 0 / 45
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 目標を達成すると、街で報告できます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 工房へ渡す修復材" [level=2]
      - paragraph: 防毒幕の修復に使う鉱石と運搬費を、街の補給係へ届ける。仲間それぞれの財布には手を付けず、私の持ち分から用意する。
      - term: 納品 816 Col / 下級鉱石 18 / 中級鉱石 0
      - definition: 0 / 1
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 前線へ届く足音" [level=2]
      - paragraph: 前線兵舎：鉄盾の陣に物資を届け切るため、周囲の道を確保し、現地で通用する武器を点検する。
      - term: 前線の開拓%
      - definition: 0 / 100
      - term: 現役の所持武器の強化値
      - definition: 0 / 6
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 進行中
      - heading "第5層 群れの移動を追う" [level=2]
      - paragraph: 石造迷宮・黒鉄荒野深淵執行者と石造迷宮・黒鉄荒野捕食植物・樹精の活動が崩れた坑道で重なっている。両方の群れを調べ、移動の変化を記録する。
      - term: 石造迷宮・黒鉄荒野深淵執行者
      - definition: 0 / 20
      - term: 石造迷宮・黒鉄荒野捕食植物・樹精
      - definition: 0 / 20
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 目標を達成すると、街で報告できます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 危険種の巣を断つ" [level=2]
      - paragraph: 古戦場の石畳平原で白夜の亜竜・結晶竜の脅威を減らす。討伐のたび、逃げ道と補給路を確かめながら記録を重ねる。
      - term: 白夜の亜竜・結晶竜
      - definition: 0 / 11
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 迷宮側の脅威を除く" [level=2]
      - paragraph: 白夜の飛竜・怪鳥が迷宮の出入口を脅かす。忘れられた地下武具庫の外縁も調べ、封印へ向かう道と主へ直行する道を比較する。
      - term: 白夜の飛竜・怪鳥
      - definition: 0 / 11
      - term: 封印機構の開拓%
      - definition: 0 / 80
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 進行中
      - heading "第5層 欠けた碑文の写し" [level=2]
      - paragraph: 崩れた坑道に残された碑文を写し、今の地図と照らし合わせる。古い地名と新しい道の食い違いを見つけたい。
      - term: フィールドの開拓%
      - definition: 0 / 100
      - term: 石碑の解読
      - definition: 0 / 1
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 目標を達成すると、街で報告できます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 四人で確かめる手順" [level=2]
      - paragraph: 居合の石碑祠を調べながら、受け流し、交代、弱点への体幹攻撃を実戦で試す。四人それぞれの判断で立て直せる手順を探す。
      - term: 古祠の開拓%
      - definition: 0 / 80
      - term: 本人のパリィ・交代・弱点BREAK
      - definition: 0 / 22
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 決戦路の照合" [level=2]
      - paragraph: 白骨騎士の霊廟の道筋と巡回記録を照らし合わせる。大扉を見つけるだけでなく、出撃と帰還を支える記録を揃えてほしい。
      - term: 迷宮の開拓%
      - definition: 0 / 100
      - term: 石碑の解読
      - definition: 0 / 2
      - term: 通常種の巡回討伐
      - definition: 0 / 180
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 任意の依頼 / 進行中
      - heading "第5層 野営の食卓" [level=2]
      - paragraph: 崩れた坑道を歩く日の合間に、手に入れた食材で野営食を作る。急ぐ日にも、四人で準備を話す時間を取ろう。
      - term: 野営料理
      - definition: 0 / 2
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 目標を達成すると、街で報告できます。
    - article:
      - text: 任意の依頼 / 前提条件の達成待ち
      - heading "第5層 帰らなかった調査員" [level=2]
      - paragraph: 先行調査隊の帰還が遅れている。救援信号を見つけたら、護衛対象を生かしたまま危険地帯を抜けてほしい。
      - term: 調査隊の救援
      - definition: 0 / 1
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 任意の依頼 / 前提条件の達成待ち
      - heading "第5層 次の一歩のために" [level=2]
      - paragraph: 無首の剣聖・デュラハン・ロードとの戦いを終えたら、四人でこの層の記録を読み返す。残した依頼と次の層へ持っていく準備を確かめよう。
      - term: 階層主の討伐
      - definition: 2 / 2
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 進行中
      - heading "第5層 異変の残響を集める" [level=2]
      - paragraph: 五層ごとの境界で防毒幕の記録に異常が現れた。周辺の群れを再調査し、通常の層との違いを確かめる。
      - term: 通常種の巡回討伐
      - definition: 0 / 180
      - term: 石造迷宮・黒鉄荒野暗殺教団・背教者
      - definition: 0 / 20
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 目標を達成すると、街で報告できます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 対抗装備の点検" [level=2]
      - paragraph: 境界の主への備えとして、武器の整備と薬の確保を行う。防毒幕の補強にも素材が必要だ。
      - term: 現役の所持武器の強化値
      - definition: 0 / 6
      - term: 納品 544 Col / 下級鉱石 18 / 中級鉱石 2
      - definition: 0 / 1
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 第二の前線を確保する" [level=2]
      - paragraph: 前線兵舎：鉄盾の陣と白骨騎士の霊廟の二か所で対抗手順を試し、危険種の動きも追い続ける。
      - term: 前線の開拓%
      - definition: 0 / 100
      - term: 迷宮の開拓%
      - definition: 0 / 100
      - term: 白夜の飛竜・怪鳥
      - definition: 0 / 11
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
    - article:
      - text: 決戦準備 / 前提条件の達成待ち
      - heading "第5層 出撃前の作戦会議" [level=2]
      - paragraph: 巡回図と調査記録を広げ、境界の主にどう挑むかを相談する。封印を使う場合も、使わない場合も、予兆と交代の手順を揃えておこう。
      - term: 本人のパリィ・交代・弱点BREAK
      - definition: 0 / 43
      - group: 報酬を確認
      - button "街で報告する" [disabled]
      - paragraph: 先行する依頼を進めると受けられます。
- status: 第5層の街へ移動した
- contentinfo "主要画面":
  - button "主街"
  - button "地図"
  - button "探索"
  - button "ソウル"
  - button "手帳"
```

# Test source

```ts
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
  395 |  await installEconomySave(page,game.save);await expect(page.getByText('敵が先制',{exact:true})).toBeVisible();await expect(page.locator('[data-value="NORMAL"]')).toBeDisabled();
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
> 431 |  await expect(page.getByRole('heading',{name:'第100層攻略記録',exact:true})).toBeVisible();await page.getByRole('combobox',{name:'到達済み階層',exact:true}).selectOption('5');await page.getByRole('button',{name:'この階層の街へ',exact:true}).click();await page.getByRole('button',{name:'依頼手帳',exact:true}).click();await expect(page.locator('[data-floor-quest]')).toHaveCount(16);await expect(page.getByRole('heading',{name:'第5層の依頼手帳',exact:true})).toBeVisible();
      |                                                                                                                                                                                                                                                                                                                                                                                                                                             ^ Error: expect(locator).toBeVisible() failed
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
  496 |  await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise<void>(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(),{once:true}));});await context.setOffline(true);await page.reload();await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="MONOLITH"]')).toHaveCount(1);await expect(page.getByRole('region',{name:'武具の記録',exact:true})).toContainText(before.inventory.playerEquippedWeapon.name);expect((await readEconomySave(page)).profile.narrative).toEqual(after.profile.narrative);
  497 | });
  498 | 
  499 | test('headless independent unique awards appear once in the real journal with all four owners',async({page})=>{
  500 |  const {CardinalLootResolver}=await import('@necromance/core-runtime');const g=new GameRuntime(createGameSave(81332));g.startSpot('SPOT_02_FIELD');(g as any).encounter(g.ecosystem.monsters[0]);g.combat!.enemy.hp=0;const roll=CardinalLootResolver.resolveEnemyDrop;CardinalLootResolver.resolveEnemyDrop=()=>[true,true,true,true];try{g.advance();}finally{CardinalLootResolver.resolveEnemyDrop=roll;}await g.persist();await installEconomySave(page,g.save);await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="GAZETTE"]')).toHaveCount(4);for(const a of g.party)await expect(page.locator('[data-story-kind="GAZETTE"]').filter({hasText:a.name})).toHaveCount(1);await page.reload();await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind="GAZETTE"]')).toHaveCount(4);
  501 | });
  502 | 
  503 | test('a long story archive renders bounded pages and retrieves every older record without changing it',async({page})=>{
  504 |  const g=new GameRuntime(createGameSave(81333));for(let i=0;i<53;i++)g.narrative.monolith('ARCHIVE_'+i);const ids=g.narrative.entries.map(e=>e.id);for(let i=0;i<23;i++){const w=structuredClone(g.save.inventory.playerEquippedWeapon);w.id='ARCHIVE_WEAPON_'+i;g.save.inventory.playerWeaponArsenal.push(w);g.narrative.weaponLore(w.id);}await installEconomySave(page,g.save);await page.getByRole('button',{name:'手帳',exact:true}).click();await expect(page.locator('[data-story-kind]')).toHaveCount(20);await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[52]);await page.getByRole('button',{name:'古い物語',exact:true}).click();await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[32]);await page.getByRole('button',{name:'古い物語',exact:true}).click();await expect(page.locator('[data-story-kind]')).toHaveCount(13);await expect(page.locator('[data-story-kind]').first()).toHaveAttribute('data-story-id',ids[12]);await expect(page.getByRole('button',{name:'古い物語',exact:true})).toBeDisabled();expect((await readEconomySave(page)).profile.narrative.entries.map((e:any)=>e.id)).toEqual(ids);await expect(page.getByRole('region',{name:'武具の記録',exact:true}).locator('article')).toHaveCount(20);await page.getByRole('button',{name:'古い武具',exact:true}).click();await expect(page.getByRole('region',{name:'武具の記録',exact:true}).locator('article')).toHaveCount(3);await expect(page.getByRole('button',{name:'古い武具',exact:true})).toBeDisabled();expect(Object.keys((await readEconomySave(page)).profile.narrative.weaponLore)).toHaveLength(23);
  505 | });
  506 | 
```