const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, expect, webkit } = require('@playwright/test');

async function main() {
  const [origin, output, engine] = process.argv.slice(2);
  await fs.mkdir(output);
  const runtime = await import(pathToFileURL(path.resolve('packages/core-runtime/dist/index.js')).href);
  const rules = await import(pathToFileURL(path.resolve('packages/cardinal-engine/dist/index.js')).href);
  const audit = await import(pathToFileURL(path.resolve('packages/cardinal-mcp/dist/simulator/NecromanceOpeningAuditor.js')).href);
  const browser = await { chromium, webkit }[engine].launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
    });
    const errors = [];
    const checks = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      const draw = crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues = array => {
        if (array instanceof Uint32Array && array.length === 1) { array[0] = 101; return array; }
        return draw(array);
      };
      crypto.randomUUID = () => '524c60e5-bd7c-489b-83cf-4c51ac2d6af0';
    });
    const root = page.locator('#nb-opening');
    const sheet = root.getByRole('dialog', { name: '補給隊・世界時間' });
    const entry = source => root.locator(`[data-open-world="${source}"]`);
    const option = key => sheet.locator(`[data-world-choice="${key}"]`);
    const confirm = key => sheet.locator(`[data-world-commit="${key}"]`);
    const close = sheet.getByRole('button', { name: '閉じる', exact: true });
    const summary = sheet.locator('[data-world-summary]');
    const body = root.locator('[data-choice-kind="身体の扱い"]');
    const raw = () => page.evaluate(database => new Promise((resolve, reject) => {
      const open = indexedDB.open(database, 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('save', 'readonly');
        const req = tx.objectStore('save').get('current');
        tx.oncomplete = () => { db.close(); resolve(req.result.current); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    }), runtime.NECROMANCE_DATABASE);
    const saved = async () => runtime.decodeNecromanceSave(await raw());
    const view = runtime.projectNecromanceWorld;
    const time = rules.NecromanceWorldRules.snapshot();
    const contactRules = rules.necromanceSupplyContactRules;
    async function capture(name, target) {
      const bounds = await target.boundingBox();
      assert(bounds && bounds.height >= 44 && bounds.y >= 0 && bounds.y + bounds.height <= page.viewportSize().height + 1, name);
      assert(await sheet.locator('.nb-sheet-body').evaluate(el => el.scrollWidth <= el.clientWidth), name);
      await page.screenshot({ path: path.join(output, name + '.png'), animations: 'disabled' });
    }
    async function commitOnce(id, before, expected) {
      await confirm(id).evaluate(button => { button.click(); button.click(); });
      await expect.poll(async () => (await saved()).revision).toBe(before.revision + 1);
      await summary.waitFor();
      const after = await saved();
      assert.deepEqual(after.receipts.commands.at(-1).operation, expected);
      return after;
    }

    await page.goto(new URL('/necromance-opening.html', origin).href);
    await root.locator('[data-start]').tap();
    const initial = await saved();
    await entry('hub').tap();
    await expect(summary).toContainText('0 tick');
    await expect(confirm('report')).toHaveCount(0);
    await expect(option('buy')).toHaveCount(0);
    await sheet.getByText('補給隊と携行薬', { exact: true }).tap();
    await expect(sheet.getByText(/護衛と荷役が脇道を調べ/)).toBeVisible();
    await page.waitForTimeout(700);
    assert.deepEqual(await saved(), initial);
    await close.tap();
    await expect(entry('hub')).toBeFocused();
    checks.push('viewing-supply-and-the-clock-does-not-advance-time-or-reveal-unobserved-reports');

    await root.locator('[data-hub-action="descent"]').tap();
    await root.locator('[data-route-choice="begin"]').tap();
    await entry('clock').tap();
    const beforeWait = await saved();
    await option('wait').tap();
    await expect(sheet).toContainText(`0 → ${time.movementTicks} tick`);
    await sheet.locator('[data-world-back]').tap();
    assert.deepEqual(await saved(), beforeWait);
    await option('wait').tap();
    const waited = await commitOnce('wait', beforeWait, { kind: 'WORLD_WAIT', ticks: time.movementTicks });
    assert.equal(waited.world.tick, time.movementTicks);
    await close.tap();
    await root.locator('[data-session-settings]').tap();
    const resume = root.getByRole('button', { name: '冒険を再開' });
    await resume.waitFor();
    await page.reload();
    await entry('clock').tap();
    await expect(summary).toContainText('手動で中断中');
    await expect(option('wait')).toBeDisabled();
    const paused = await saved();
    assert.equal(paused.world.tick, waited.world.tick);
    await close.tap();
    await root.locator('[data-session-settings]').tap();
    await resume.tap();
    await expect(resume).toHaveCount(0);
    await root.locator('nav [data-tab="explore"]').tap();
    const destination = root.locator('[data-map-destination="D1_ENTRY"]');
    await destination.tap();
    await entry('map').tap();
    const beforeSecond = await saved();
    await option('wait').tap();
    const second = await commitOnce('wait', beforeSecond, { kind: 'WORLD_WAIT', ticks: time.movementTicks });
    assert.equal(second.world.tick, waited.world.tick + time.movementTicks);
    await close.tap();
    await expect(destination).toHaveAttribute('aria-pressed', 'true');
    await expect(entry('map')).toBeFocused();
    checks.push('cancelled-waits-are-read-only-and-confirmed-waits-respect-manual-pause');

    await root.getByRole('button', { name: '出発する', exact: true }).tap();
    await root.locator('[data-field-site="D1_ENTRY"] [data-route-choice="NBO_ENCOUNTER_FIRST"]').tap();
    const phase = root.locator('[data-phase="WAITING_INPUT"]');
    for (let i = 0; i < 25 && !await body.first().isVisible(); i++) {
      await phase.or(body.first()).first().waitFor();
      const snapshot = JSON.parse(await raw());
      if (snapshot.combat.phase === 'SETTLED') break;
      assert.equal(await entry('field').count(), 0);
      assert.equal(await entry('clock').count(), 0);
      const input = audit.chooseOpeningAuditInput(snapshot);
      assert.equal(input.kind, 'ACT_TACTICAL');
      await root.locator(`[data-command="${input.abilityId}"]`).tap();
      await expect.poll(async () => JSON.parse(await raw()).revision).toBeGreaterThan(snapshot.revision);
    }
    const victory = await saved();
    await body.first().waitFor();
    const opportunity = victory.ownership.opportunities.find(item => item.choice === null);
    assert(opportunity);
    assert.equal(await entry('field').count(), 0);
    await root.locator(`[data-route-choice="${opportunity.opportunityId}_ACQUIRE"]`).tap();
    await entry('field').tap();
    const atField = await saved();
    await expect(confirm('talk')).toBeEnabled();
    await expect(summary).not.toContainText('回収は補給隊が済ませました。');
    await option('salvage').tap();
    await expect(sheet).toContainText('物資を受け取れないことがあります');
    await capture('salvage-confirm-320', confirm('salvage'));
    await sheet.locator('[data-world-back]').tap();
    assert.deepEqual(await saved(), atField);
    const talked = await commitOnce('talk', atField, { kind: 'WORLD_CONTACT_SUPPLY' });
    await expect(summary).toContainText('回収は補給隊が済ませました。');
    await expect(option('salvage')).toHaveCount(0);
    assert.equal(talked.world.tick, atField.world.tick);
    assert.equal(talked.world.optional, null);
    assert.deepEqual(talked.story, atField.story);
    assert.deepEqual(talked.inventory, atField.inventory);
    await close.tap();
    checks.push('the-local-report-is-observed-once-and-removes-an-already-claimed-opportunity');

    await root.locator('[data-route-choice="return"]').tap();
    const badge = root.locator('[data-supply-notice]');
    await badge.waitFor();
    const returned = await saved();
    await entry('hub').tap();
    await expect(option('buy')).toHaveCount(0);
    const observed = await commitOnce('report', returned, { kind: 'WORLD_OBSERVE_SUPPLY' });
    await expect(option('buy')).toBeEnabled();
    await expect(badge).toHaveCount(0);
    assert.equal(observed.world.tick, returned.world.tick);
    assert.deepEqual(observed.inventory, returned.inventory);
    assert.deepEqual(observed.progression, returned.progression);
    const shop = view(observed).contact.shop;
    assert(shop && shop.stock > 0);
    await option('buy').tap();
    await expect(sheet).toContainText(`価格 ${shop.price} Col`);
    await expect(sheet).toContainText(`在庫 ${shop.stock}個`);
    await capture('buy-confirm-320', confirm('buy'));
    await sheet.locator('[data-world-back]').tap();
    await expect(option('buy')).toBeFocused();
    assert.deepEqual(await saved(), observed);
    await option('buy').tap();
    const bought = await commitOnce('buy', observed, { kind: 'WORLD_BUY_MEDICINE' });
    assert.equal(bought.world.tick, observed.world.tick + contactRules.purchaseTicks);
    assert.equal(bought.inventory.wallet.col, observed.inventory.wallet.col - shop.price);
    assert.equal(view(bought).contact.medicine, view(observed).contact.medicine + 1);
    assert.deepEqual(bought.inventory.resourcesByOwner, observed.inventory.resourcesByOwner);
    assert.deepEqual(bought.story, observed.story);
    await expect(summary).toContainText('携行薬を1個買いました。');
    await close.tap();
    await expect(entry('hub')).toBeFocused();
    await page.reload();
    assert.deepEqual(await saved(), bought);
    checks.push('one-confirmed-purchase-charges-the-projected-price-without-healing');

    await root.locator('[data-hub-action="descent"]').tap();
    await destination.tap();
    await root.getByRole('button', { name: '出発する', exact: true }).tap();
    await entry('field').tap();
    const beforeUse = await saved();
    const hero = beforeUse.identity.protagonistId;
    const treatment = view(beforeUse).contact.treatment;
    const oldHp = beforeUse.inventory.resourcesByOwner[hero].hp;
    assert(treatment > 0);
    await option('use').tap();
    await expect(sheet).toContainText(`主人公のHP ${oldHp} → ${oldHp + treatment}`);
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    await confirm('use').scrollIntoViewIfNeeded();
    await capture('medicine-320-text-200', confirm('use'));
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    const used = await commitOnce('use', beforeUse, { kind: 'WORLD_USE_MEDICINE' });
    assert.equal(used.world.tick, beforeUse.world.tick + contactRules.treatmentTicks);
    assert.equal(view(used).contact.medicine, 0);
    assert.deepEqual(used.inventory.resourcesByOwner, {
      ...beforeUse.inventory.resourcesByOwner,
      [hero]: { ...beforeUse.inventory.resourcesByOwner[hero], hp: oldHp + treatment },
    });
    assert.deepEqual(used.inventory.wallet, beforeUse.inventory.wallet);
    await expect(option('use')).toBeDisabled();
    await expect(summary).toContainText('携行薬を持っていません。');
    await close.tap();
    checks.push('medicine-uses-one-item-and-updates-only-the-protagonists-hp');

    await root.locator('[data-route-choice="return"]').tap();
    await entry('hub').tap();
    const restocked = await saved();
    const remaining = view(restocked).contact.shop.stock;
    assert(remaining >= 0);
    for (let index = 0; index < remaining; index++) {
      const prior = await saved();
      await option('buy').tap();
      await commitOnce('buy', prior, { kind: 'WORLD_BUY_MEDICINE' });
    }
    await expect(option('buy')).toBeDisabled();
    await expect(summary).toContainText('携行薬は売り切れです。');
    const soldOut = await saved();
    assert.equal(view(soldOut).contact.shop.stock, 0);
    assert.equal(soldOut.inventory.wallet.col, restocked.inventory.wallet.col - remaining * shop.price);
    await capture('sold-out-320', close);
    checks.push('the-real-stock-reaches-zero-and-blocks-another-purchase');

    assert.deepEqual(errors, []);
    const report = { passed: true, engine, checks, errors, ticks: {
      waited: waited.world.tick, contacted: talked.world.tick, bought: bought.world.tick, used: used.world.tick,
    } };
    await fs.writeFile(path.join(output, 'world-check.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(JSON.stringify(report));
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
