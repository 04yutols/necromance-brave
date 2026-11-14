# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: necromance-natural-play.spec.ts >> normal opening journey main
- Location: tests/necromance-natural-play.spec.ts:138:27

# Error details

```
TimeoutError: locator.innerText: Timeout 15000ms exceeded.
Call log:
  - waiting for locator('[data-route-choice="OBSERVE_REMAINS"]')

```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | import type { Locator, Page } from '@playwright/test';
  3   | import { writeFile } from 'node:fs/promises';
  4   | import { sha256 } from '@necromance/cardinal-engine';
  5   | import { decodeNecromanceSave, NECROMANCE_DATABASE } from '@necromance/core-runtime';
  6   | 
  7   | test.use({actionTimeout:15000});
  8   | type Input = { index: number; elapsedMs: number; section: string; kind: 'open' | 'click' | 'select' | 'reload'; control: string; value?: string };
  9   | const stage = (page: Page) => page.locator('[data-opening-stage]');
  10  | const phase = (page: Page) => page.locator('[data-phase]');
  11  | const tab = (page: Page, name: string) => page.getByRole('navigation', { name: '序盤の画面' }).getByRole('button', { name, exact: true });
  12  | const battleTab = (page: Page, name: string) => page.getByRole('group', { name: '戦闘の表示' }).getByRole('button', { name, exact: true });
  13  | const command = (page: Page, id: string) => page.locator(`[data-command="${id}"]`);
  14  | const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
  15  | const run = (page: Page, id: string) => page.locator(`[data-run="${id}"]`);
  16  | const choice = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true });
  17  | 
  18  | async function durable(page: Page) {
  19  |   return page.evaluate(name => new Promise<string>((resolve, reject) => {
  20  |     const open = indexedDB.open(name, 1);
  21  |     open.onerror = () => reject(open.error);
  22  |     open.onsuccess = () => {
  23  |       const db = open.result, tx = db.transaction('save', 'readonly'), read = tx.objectStore('save').get('current');
  24  |       tx.oncomplete = () => { db.close(); resolve(read.result.current); };
  25  |       tx.onerror = () => { db.close(); reject(tx.error); };
  26  |     };
  27  |   }), NECROMANCE_DATABASE);
  28  | }
  29  | 
  30  | class VisiblePlayer {
  31  |   readonly inputs: Input[] = [];
  32  |   readonly started = performance.now();
  33  |   section = 'introduction';
  34  |   constructor(readonly page: Page) {}
  35  |   private record(kind: Input['kind'], control: string, value?: string) {
  36  |     this.inputs.push({ index: this.inputs.length + 1, elapsedMs: Math.round(performance.now() - this.started),
  37  |       section: this.section, kind, control, ...(value === undefined ? {} : { value }) });
  38  |   }
  39  |   async open() {
  40  |     await this.page.goto('/');
  41  |     this.record('open', 'タイトル');
  42  |   }
  43  |   async click(locator: Locator) {
> 44  |     const label = (await locator.innerText()).trim().replace(/\s+/g, ' ');
      |                                  ^ TimeoutError: locator.innerText: Timeout 15000ms exceeded.
  45  |     await locator.click();
  46  |     this.record('click', label);
  47  |     // Preserve a readable cadence in the recording without changing the game's clock.
  48  |     await this.page.waitForTimeout(160);
  49  |   }
  50  |   async select(label: string, option: { value: string } | { label: string } | { index: number }) {
  51  |     const field = choice(this.page, label);
  52  |     const values = await field.selectOption(option);
  53  |     const actual = await field.locator('option:checked').innerText();
  54  |     this.record('select', label, actual || values[0]);
  55  |     await this.page.waitForTimeout(160);
  56  |   }
  57  |   async reload(label: string) {
  58  |     await this.page.reload();
  59  |     this.record('reload', label);
  60  |   }
  61  |   async explore(value: string) {
  62  |     await this.click(this.page.locator(`[data-route-choice="${value}"]`));
  63  |   }
  64  |   async readStory() {
  65  |     const page = this.page;
  66  |     await this.click(tab(page, '依頼'));
  67  |     await this.select('依頼のカテゴリ', { label: '見聞きした物語' });
  68  |     await this.click(button(page, '記録を読む'));
  69  |     for (let i = 0; i < 12 && await run(page, 'next-story').isVisible(); i++) await this.click(run(page, 'next-story'));
  70  |     await expect(run(page, 'next-story')).toHaveCount(0);
  71  |     await this.click(tab(page, '探索'));
  72  |   }
  73  |   async recover() {
  74  |     const page = this.page;
  75  |     await this.click(tab(page, '準備'));
  76  |     await this.select('準備のカテゴリ', { label: '回復' });
  77  |     await this.click(button(page, '回復する'));
  78  |     await this.click(tab(page,'死霊'));
  79  |     await this.select('一覧のカテゴリ',{value:'all'});
  80  |     const cards=this.page.locator('[data-roster-card]');
  81  |     for(let i=0;i<await cards.count();i++){
  82  |       const card=cards.nth(i);if(!(await card.innerText()).includes('離散'))continue;
  83  |       await this.click(card.locator('[data-roster-inspect]'));
  84  |       await this.click(run(page,'reconstruct'));
  85  |     }
  86  |     await this.click(tab(page, '探索'));
  87  |   }
  88  |   async fight() {
  89  |     const page = this.page;
  90  |     for (let action = 0; action < 100; action++) {
  91  |       await expect.poll(() => phase(page).evaluateAll(stages => stages[0]?.getAttribute('data-phase'))).not.toBe('AUTO_PENDING');
  92  |       if (!await phase(page).count() || await phase(page).getAttribute('data-phase') === 'SETTLED') {
  93  |         await expect(page.locator('[data-screen="explore"]')).toBeVisible();
  94  |         await expect(page.locator('[data-battle-result] summary')).toContainText('勝利');
  95  |         return;
  96  |       }
  97  |       const revision = await phase(page).getAttribute('data-revision');
  98  |       await this.heroDecision();
  99  |       await expect.poll(async () => await phase(page).count() ? await phase(page).getAttribute('data-revision') : 'settled').not.toBe(revision);
  100 |     }
  101 |     throw new Error('The visible-input battle did not settle within 100 opportunities.');
  102 |   }
  103 |   private async heroDecision() {
  104 |     const page = this.page, intent = await page.locator('[data-intent]').innerText();
  105 |     const targetName = intent.match(/^(?:強撃|呪詛)\s*→\s*(.*?)\s*\/\s*発動/)?.[1];
  106 |     if (targetName) {
  107 |       await this.click(battleTab(page, '状態'));
  108 |       const canInterrupt = !/敵の中断耐性/.test(await page.locator('[data-battle-detail="status"]').innerText());
  109 |       const status = choice(page, '状態を確認する対象');
  110 |       const options = await status.locator('option').allTextContents();
  111 |       if (targetName !== '主人公' && options.includes(targetName)) await this.select('状態を確認する対象', { label: targetName });
  112 |       const guarded = /防護/.test(await page.locator('[data-battle-detail="status"] p').first().innerText());
  113 |       await this.click(battleTab(page, '行動'));
  114 |       const bind = command(page, 'NRA_BIND'), guard = command(page, 'NRA_HERO_GUARD');
  115 |       if (canInterrupt && await bind.isEnabled()) { await this.click(bind); return; }
  116 |       if (!guarded && await guard.isVisible() && await guard.isEnabled() &&
  117 |           (await choice(page,'味方を対象にする技の対象').locator('option').allTextContents()).includes(targetName)) {
  118 |         await this.select('味方を対象にする技の対象', { label: targetName });
  119 |         await this.click(guard);
  120 |         return;
  121 |       }
  122 |     }
  123 |     const heroSp = Number((await page.locator('.nc-battle-resources > .nt-vital').first().innerText()).match(/SP\s+(\d+)/)?.[1] ?? '0');
  124 |     const heavy = command(page, 'NRA_HERO_BREAK');
  125 |     if (heroSp >= 35 && await heavy.isVisible() && await heavy.isEnabled()) { await this.click(heavy); return; }
  126 |     const count = Number((await page.locator('[data-count]').innerText()).match(/^\d+/)?.[0]);
  127 |     const due = Number(intent.match(/発動 (\d+)/)?.[1]);
  128 |     const defend = targetName === '主人公' && due <= count + 18;
  129 |     await this.click(command(page, defend ? 'NRA_HERO_DEFEND' : 'NRA_HERO_ATTACK'));
  130 |   }
  131 | }
  132 | 
  133 | const runs = [
  134 |   { id: 'main', width: 390, height: 844, branch: false },
  135 |   { id: 'detour', width: 320, height: 568, branch: true },
  136 | ] as const;
  137 | 
  138 | for (const route of runs) test(`normal opening journey ${route.id}`, async ({ browser, baseURL }, info) => {
  139 |   test.setTimeout(180000);
  140 |   const size = { width: route.width, height: route.height };
  141 |   const context = await browser.newContext({ baseURL, viewport: size, recordVideo: { dir: info.outputPath('recording'), size } });
  142 |   const page = await context.newPage();
  143 |   const video = page.video()!;
  144 |   const player = new VisiblePlayer(page);
```