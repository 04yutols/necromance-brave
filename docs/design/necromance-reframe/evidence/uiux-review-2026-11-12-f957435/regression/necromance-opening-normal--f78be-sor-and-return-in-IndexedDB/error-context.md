# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: necromance-opening.spec.ts >> normal opening keeps a real roster, battle, story cursor and return in IndexedDB
- Location: tests/necromance-opening.spec.ts:94:1

# Error details

```
Test timeout of 380000ms exceeded.
```

```
Error: locator.click: Test timeout of 380000ms exceeded.
Call log:
  - waiting for locator('[data-run="campaign-enable"]')
    - locator resolved to <button type="button" data-run="campaign-enable">幽霊都市への連絡路を開く</button>
  - attempting click action
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <button type="button" data-tab="home">…</button> intercepts pointer events
  - retrying click action
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <header class="nb-frame-header nb-zero-header">…</header> intercepts pointer events
  - retrying click action
    - waiting 20ms
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <button type="button" data-tab="home">…</button> intercepts pointer events
  2 × retrying click action
      - waiting 100ms
      - waiting for element to be visible, enabled and stable
      - element is visible, enabled and stable
      - scrolling into view if needed
      - done scrolling
      - <header class="nb-stage-header ">…</header> intercepts pointer events
  161 × retrying click action
        - waiting 500ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <header class="nb-frame-header nb-zero-header">…</header> intercepts pointer events
      - retrying click action
        - waiting 500ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <button type="button" data-tab="home">…</button> intercepts pointer events
      - retrying click action
        - waiting 500ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <header class="nb-stage-header ">…</header> intercepts pointer events
      - retrying click action
        - waiting 500ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <header class="nb-stage-header ">…</header> intercepts pointer events
  - retrying click action
    - waiting 500ms
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <header class="nb-frame-header nb-zero-header">…</header> intercepts pointer events
  - retrying click action
    - waiting 500ms
    - waiting for element to be visible, enabled and stable
    - element is visible, enabled and stable
    - scrolling into view if needed
    - done scrolling
    - <button type="button" data-tab="home">…</button> intercepts pointer events
  - retrying click action
    - waiting 500ms
    - waiting for element to be visible, enabled and stable

```

# Page snapshot

```yaml
- generic [ref=f5e2]:
  - banner [ref=f5e3]:
    - generic [ref=f5e4]:
      - strong [ref=f5e6]: ネクロマンスブレイブ
      - generic [ref=f5e7]:
        - generic [ref=f5e8]: "112"
        - text: tick
    - generic [ref=f5e9]:
      - generic [ref=f5e10]:
        - generic [ref=f5e11]: 魂石
        - generic [ref=f5e12]: "420"
      - generic [ref=f5e13]:
        - generic [ref=f5e14]: 魔晶石
        - generic [ref=f5e15]: "0"
  - main [ref=f5e17]:
    - generic [ref=f5e18]:
      - text: 探索
      - heading "魔界縁辺の拠点" [level=1] [ref=f5e19]
    - generic [active] [ref=f5e20]:
      - generic "クイック出撃ドック" [ref=f5e22]:
        - generic "主人公" [ref=f5e23] [cursor=pointer]:
          - generic [ref=f5e24]: レディイン Lv.5
          - generic [ref=f5e25]: 黒鉄の長剣
        - generic "タップで死霊庫から入替" [ref=f5e26] [cursor=pointer]:
          - generic [ref=f5e27]: レギアン
          - generic [ref=f5e28]: Lv.4 / 防護
        - generic "タップで召喚・配置" [ref=f5e29] [cursor=pointer]:
          - generic [ref=f5e30]: + 召喚
          - generic [ref=f5e31]: 空き枠
        - generic "タップで召喚・配置" [ref=f5e32] [cursor=pointer]:
          - generic [ref=f5e33]: + 召喚
          - generic [ref=f5e34]: 空き枠
      - generic [ref=f5e35]:
        - generic [ref=f5e36]:
          - generic [ref=f5e37]: 深度 B1 魔界縁辺の拠点
          - generic [ref=f5e38]: 安全点 B1
        - img [ref=f5e40]:
          - generic [ref=f5e61]: B1
        - generic "探索進路の選択" [ref=f5e62]:
          - 'button "本筋ルート 王都の入口 敵: 低深度の魔物 深淵への前進と素材獲得" [ref=f5e63] [cursor=pointer]':
            - generic [ref=f5e64]:
              - text: 本筋ルート
              - heading "王都の入口" [level=4] [ref=f5e65]
            - generic [ref=f5e66]:
              - generic [ref=f5e67]: "敵: 低深度の魔物"
              - generic [ref=f5e68]: 深淵への前進と素材獲得
          - 'button "寄り道 王都の入口 敵: 未知の残滓 追加遺物と知識の回収" [ref=f5e69] [cursor=pointer]':
            - generic [ref=f5e70]:
              - text: 寄り道
              - heading "王都の入口" [level=4] [ref=f5e71]
            - generic [ref=f5e72]:
              - generic [ref=f5e73]: "敵: 未知の残滓"
              - generic [ref=f5e74]: 追加遺物と知識の回収
      - button "選んだ場所へ移動" [ref=f5e76] [cursor=pointer]
    - generic [ref=f5e78]:
      - combobox "探索の行き先と行動" [ref=f5e79] [cursor=pointer]:
        - option "王都の入口" [selected]
      - button "選んだ場所へ移動" [ref=f5e81] [cursor=pointer]
      - button "拠点へ戻る" [ref=f5e82] [cursor=pointer]
      - generic:
        - complementary:
          - paragraph: 補給隊の報告が届きました。
          - generic:
            - generic:
              - button "補給隊の報告を読む"
        - generic:
          - generic:
            - button "幽霊都市への連絡路を開く"
  - contentinfo [ref=f5e85]:
    - button "選んだ場所へ移動" [ref=f5e87] [cursor=pointer]
    - navigation "序盤の画面" [ref=f5e89]:
      - button "拠点" [ref=f5e90] [cursor=pointer]
      - button "死霊" [ref=f5e91] [cursor=pointer]
      - button "準備" [ref=f5e92] [cursor=pointer]
      - button "依頼" [ref=f5e93] [cursor=pointer]
      - button "探索" [ref=f5e94] [cursor=pointer]
```

# Test source

```ts
  199 |   await select(page, '味方を対象にする技の対象').selectOption(first);
  200 |   expect(await stored(page)).toEqual(beforeDecision);
  201 |   await page.locator('[data-command="NRA_HERO_GUARD"]').click();
  202 |   await expect.poll(async () => (await stored(page)).revision).toBeGreaterThan(beforeDecision.revision);
  203 |   await expect.poll(async () => (await stored(page)).combat?.phase).not.toBe('AUTO_PENDING');
  204 |   const afterDecision = await stored(page);
  205 |   expect(afterDecision.receipts.commands[beforeDecision.receipts.commands.length].operation).toMatchObject({
  206 |     abilityId: 'NRA_HERO_GUARD', targetId: first, directive: { actorId: first, abilityId: 'NRA_UNDEAD_GUARD', targetId: first }
  207 |   });
  208 |   await page.reload();
  209 |   await expect(page.getByText('保存した行動順で再開。')).toBeVisible();
  210 |   expect(await stored(page)).toEqual(afterDecision);
  211 |   await finishBattle(page);
  212 |   const shellWin = await stored(page);
  213 |   expect(shellWin.events.outbox.some(event => event.kind === 'ACTION_RESOLVED' && event.payload.reason === 'RESERVATION' &&
  214 |     event.payload.actorId === first && event.payload.abilityId === 'NRA_UNDEAD_GUARD')).toBe(true);
  215 |   const shellBody = shellWin.ownership.opportunities.find(item => !item.choice)!;
  216 |   await chooseRoute(page, shellBody.opportunityId + '_ACQUIRE', '身体の扱い');
  217 |   await move(page, 'D1_STREET');
  218 |   await move(page, 'D1_SAFE');
  219 |   const [, second] = (await stored(page)).ownership.ownedIds;
  220 | 
  221 |   await tab(page, 'roster').click();
  222 |   await select(page, '一覧のカテゴリ').selectOption('deployed');
  223 |   await expect(select(page, '選ぶ個体')).toHaveValue(first);
  224 |   await select(page, '比較対象').selectOption(second);
  225 |   await page.getByRole('button', { name: '準備へ戻る' }).click();
  226 |   await tab(page, 'roster').click();
  227 |   await expect(select(page, '一覧のカテゴリ')).toHaveValue('deployed');
  228 |   await expect(select(page, '選ぶ個体')).toHaveValue(first);
  229 |   await expect(select(page, '比較対象')).toHaveValue(second);
  230 |   await capture(page, info, 'roster');
  231 |   await run(page, 'formation').click();
  232 |   await expect.poll(async () => (await stored(page)).ownership.deployedIds).toEqual([]);
  233 |   await tab(page, 'prep').click();
  234 |   await select(page, '準備のカテゴリ').selectOption('recovery');
  235 |   await run(page, 'recover').click();
  236 |   await tab(page, 'explore').click();
  237 |   await move(page, 'D1_STREET');
  238 |   await move(page, 'D1_GATE');
  239 |   await chooseRoute(page, 'NBO_ENCOUNTER_GUARDIAN');
  240 |   await expect(page.locator('[data-phase]')).toBeVisible();
  241 |   await finishBattle(page);
  242 |   await inspect(page, 'OBSERVE_REMAINS', 'NBO_REMNANT');
  243 |   await inspect(page, 'LOOK_AROUND', 'NBO_BANDIT');
  244 |   await inspect(page, 'CONFIRM_PASSAGE', 'NBO_PASSAGE');
  245 |   await run(page, 'return').click();
  246 |   await expect.poll(async () => (await stored(page)).expedition.siteId).toBe('B0');
  247 | 
  248 |   await tab(page, 'quests').click();
  249 |   await select(page, '依頼のカテゴリ').selectOption('completed');
  250 |   await select(page, '達成した依頼').selectOption('NBO_RETURN');
  251 |   await expect(screen(page, 'quests')).toContainText('達成済み');
  252 |   await select(page, '依頼のカテゴリ').selectOption('story');
  253 |   await run(page, 'open-story').click();
  254 |   await expect(run(page, 'close-story')).toBeVisible();
  255 |   const storyCheckpoint = await stored(page);
  256 |   await page.reload();
  257 |   await expect(run(page, 'close-story')).toBeVisible();
  258 |   expect(await stored(page)).toEqual(storyCheckpoint);
  259 |   await run(page, 'close-story').click();
  260 |   await tab(page, 'prep').click();
  261 |   await select(page, '準備のカテゴリ').selectOption('training');
  262 |   await select(page, '訓練の種類').selectOption('WEAPON');
  263 |   await run(page, 'train-hero').click();
  264 |   await tab(page, 'prep').click();
  265 |   await select(page, '準備のカテゴリ').selectOption('loadout');
  266 |   await select(page, '技の装着枠').selectOption('free');
  267 |   await select(page, '比較する技').selectOption('NRA_HERO_GUARD');
  268 |   await expect(run(page, 'equip-slot')).toBeDisabled();
  269 |   await expect(run(page, 'equip-slot')).toHaveAttribute('aria-description', /別の枠に装着されています/);
  270 |   await select(page, '比較する技').selectOption('NRA_WEAPON_APPLICATION');
  271 |   await run(page, 'equip-slot').click();
  272 |   await expect.poll(async () => (await stored(page)).progression.training!.loadout.free).toBe('NRA_WEAPON_APPLICATION');
  273 |   await tab(page, 'roster').click();
  274 |   await select(page, '選ぶ個体').selectOption(first);
  275 |   await run(page, 'formation').click();
  276 |   await expect.poll(async () => (await stored(page)).ownership.deployedIds).toEqual([first]);
  277 |   await tab(page, 'explore').click();
  278 |   await move(page, 'D1_ENTRY');
  279 |   const save = await stored(page);
  280 |   await page.reload();
  281 |   await expect(screen(page, 'explore')).toBeVisible();
  282 |   expect(await stored(page)).toEqual(save);
  283 |   expect(save.ownership.ownedIds).toEqual([first, second]);
  284 |   expect(save.ownership.opportunities.map(item => item.choice)).toEqual(['ACQUIRE', 'ACQUIRE']);
  285 |   expect(Object.keys(save.progression.rewards)).toHaveLength(3);
  286 |   expect(save.story!.results.NBO_RETURN).toBeTruthy();
  287 |   expect(save.receipts.initial.purpose).toBeUndefined();
  288 |   expect(save.receipts.commands.every(command => command.producerId === 'OPENING_UI')).toBe(true);
  289 |   expect(pageErrors).toEqual([]);
  290 |   await writeFile(info.outputPath('redeployed-checkpoint.json'), JSON.stringify(save, null, 2) + '\n');
  291 |   await run(page, 'return').click();
  292 |   await page.setViewportSize({ width: 320, height: 568 });
  293 |   await expect(run(page, 'campaign-enable')).toBeEnabled();
  294 |   await tab(page, 'prep').click();
  295 |   await select(page, '準備のカテゴリ').selectOption('recovery');
  296 |   await run(page, 'recover').click();
  297 |   await tab(page, 'explore').click();
  298 |   const beforeCampaign = await stored(page);
> 299 |   await run(page, 'campaign-enable').click();
      |                                      ^ Error: locator.click: Test timeout of 380000ms exceeded.
  300 |   await run(page, 'campaign-enter').click();
  301 |   await run(page, 'campaign-descend').click();
  302 |   const beforeTravel = await stored(page);
  303 |   for (const depth of [2, 5, 8]) {
  304 |     await expect(page.getByRole('heading', { name: '深度 ' + depth, exact: true })).toBeVisible();
  305 |     if (depth === 2) {
  306 |       await expect(run(page, 'campaign-survey')).toContainText('崩れた回廊の足場');
  307 |       await expect(run(page, 'campaign-hunt')).toContainText('魔物を退けて道を確保');
  308 |       await expect(run(page, 'campaign-survey')).toBeInViewport();
  309 |       await expect(run(page, 'campaign-hunt')).toBeInViewport();
  310 |       const choiceBottom = (await run(page, 'campaign-hunt').boundingBox())!;
  311 |       const returnButton = (await run(page, 'campaign-return').boundingBox())!;
  312 |       expect(returnButton.y).toBeGreaterThan(choiceBottom.y + choiceBottom.height);
  313 |       await page.screenshot({ path: info.outputPath('campaign-route-choice-320x568.png') });
  314 |       await run(page, 'campaign-hunt').click();
  315 |       await expect(page.locator('[data-phase]')).toBeVisible();
  316 |       await finishBattle(page);
  317 |       await run(page, 'campaign-body-PASS').click();
  318 |       await expect(run(page, 'campaign-survey')).toHaveCount(0);
  319 |     } else await run(page, 'campaign-survey').click();
  320 |     await run(page, 'campaign-descend').click();
  321 |   }
  322 |   await expect(page.getByRole('heading', { name: '深度 9', exact: true })).toBeVisible();
  323 |   const city = await stored(page);
  324 |   expect(city.campaign!.contactResultId).toBeNull();
  325 |   expect(city.campaign!.surveyed).toEqual([1, 2, 5, 8]);
  326 |   const travel = city.events.outbox.filter(event => event.kind === 'CAMPAIGN_REACHED' && event.seq >= beforeTravel.events.nextSeq);
  327 |   expect(travel.map(event => event.payload.depth)).toEqual([3, 4, 5, 6, 7, 8, 9]);
  328 |   await page.screenshot({ path: info.outputPath('campaign-city-320x568.png') });
  329 |   await run(page, 'campaign-contact').click();
  330 |   await expect(page.getByText('地下拠点での最初の会話を記録しました。')).toBeVisible();
  331 |   const contact = await stored(page);
  332 |   expect(contact.campaign!.contactResultId).toBeTruthy();
  333 |   await tab(page, 'quests').click();
  334 |   await select(page, '依頼のカテゴリ').selectOption('story');
  335 |   await run(page, 'open-story').click();
  336 |   await expect(page.getByText(/若い騎士は地図を広げ/)).toBeVisible();
  337 |   await page.reload();
  338 |   await expect(page.getByText(/若い騎士は地図を広げ/)).toBeVisible();
  339 |   expect((await stored(page)).campaign).toEqual(contact.campaign);
  340 |   await run(page, 'close-story').click();
  341 |   await tab(page, 'explore').click();
  342 |   await run(page, 'campaign-descend').click();
  343 |   await expect(page.getByRole('heading', { name: '深度 12', exact: true })).toBeVisible();
  344 |   await expect(run(page, 'campaign-survey')).toContainText('避難区画を迂回');
  345 |   await expect(run(page, 'campaign-hunt')).toContainText('避難者を救援');
  346 |   await expect(run(page, 'campaign-survey')).toBeInViewport();
  347 |   await expect(run(page, 'campaign-hunt')).toBeInViewport();
  348 |   await page.screenshot({ path: info.outputPath('campaign-city-rescue-choice-320x568.png') });
  349 |   await run(page, 'campaign-survey').click();
  350 |   await run(page, 'campaign-descend').click();
  351 |   await expect(page.getByRole('heading', { name: '深度 16', exact: true })).toBeVisible();
  352 |   await run(page, 'campaign-survey').click();
  353 |   await run(page, 'campaign-descend').click();
  354 |   await expect(page.getByRole('heading', { name: '深度 20', exact: true })).toBeVisible();
  355 |   await expect(page.getByText(/村の方に煙が見えます/)).toBeVisible();
  356 |   await expect(run(page, 'campaign-contact')).toBeInViewport();
  357 |   await page.screenshot({ path: info.outputPath('campaign-ridge-choice-320x568.png') });
  358 |   await run(page, 'campaign-contact').click();
  359 |   await expect(page.getByText('山稜での追跡を記録しました。')).toBeVisible();
  360 |   const ridge = await stored(page);
  361 |   expect(ridge.campaign!.ridgeResultId).toBeTruthy();
  362 |   await tab(page, 'quests').click();
  363 |   await select(page, '依頼のカテゴリ').selectOption('story');
  364 |   await select(page, '見聞きした物語').selectOption(ridge.presentation!.narrative!.entries.at(-1)!.entryId);
  365 |   await run(page, 'open-story').click();
  366 |   await expect(page.getByText(/村を背にした/)).toBeVisible();
  367 |   await page.reload();
  368 |   await expect(page.getByText(/村を背にした/)).toBeVisible();
  369 |   expect((await stored(page)).campaign).toEqual(ridge.campaign);
  370 |   await run(page, 'close-story').click();
  371 |   await tab(page, 'explore').click();
  372 |   await run(page, 'campaign-descend').click();
  373 |   await expect(page.getByRole('heading', { name: '深度 24', exact: true })).toBeVisible();
  374 |   await run(page, 'campaign-survey').click();
  375 |   await run(page, 'campaign-descend').click();
  376 |   await expect(page.getByRole('heading', { name: '境界の野営地', exact: true })).toBeVisible();
  377 |   const camp = await stored(page);
  378 |   expect(camp.expedition.location).toBe('SAFE');
  379 |   await run(page, 'campaign-refit').click();
  380 |   await tab(page, 'roster').click();
  381 |   for (const id of [first, second]) {
  382 |     await select(page, '選ぶ個体').selectOption(id);
  383 |     if ((await stored(page)).actors.undeadById[id].dispersedExpeditionId !== null) await run(page, 'reconstruct').click();
  384 |     await select(page, '個体の詳細').selectOption('growth');
  385 |     if (await run(page, 'catch-up').isEnabled()) await run(page, 'catch-up').click();
  386 |   }
  387 |   await tab(page, 'prep').click();
  388 |   await select(page, '準備のカテゴリ').selectOption('recovery');
  389 |   await run(page, 'recover').click();
  390 |   await tab(page, 'explore').click();
  391 |   await run(page, 'campaign-descend').click();
  392 |   await expect(page.getByRole('heading', { name: '深度 27', exact: true })).toBeVisible();
  393 |   await expect(run(page, 'campaign-survey')).toContainText('水路を通って封鎖を抜ける');
  394 |   await expect(run(page, 'campaign-hunt')).toContainText('巡回路の魔物を退ける');
  395 |   await expect(run(page, 'campaign-survey')).toBeInViewport();
  396 |   await expect(run(page, 'campaign-hunt')).toBeInViewport();
  397 |   await page.screenshot({ path: info.outputPath('campaign-fort-blockade-320x568.png') });
  398 |   await run(page, 'campaign-survey').click();
  399 |   await run(page, 'campaign-descend').click();
```