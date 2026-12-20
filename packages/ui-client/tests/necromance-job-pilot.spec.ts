import { expect, test, type Page } from '@playwright/test';

test.skip(process.env.NECROMANCE_JOB_PILOT !== '1', 'Development-only pilot is not part of the public build.');

type Job = '戦士' | '破陣騎士';

async function portraitSrc(page: Page, job: Job, form: '通常' | '魔神化') {
  const portrait = page.getByRole('img', { name: `${job}・${form}`, exact: true });
  await expect(portrait).toBeVisible();
  await expect.poll(() => portrait.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(480);
  return (await portrait.getAttribute('src'))!;
}

async function duel(page: Page, job: Job = '戦士', verifyForm = false) {
  const baseSrc = await portraitSrc(page, job, '通常');
  let formSrc: string | undefined;
  await page.getByRole('button', { name: '全快で試練開始' }).click();
  const arena = page.getByRole('region', { name: '戦闘' });
  const outcome = arena.getByRole('status');
  for (let i = 0; i < 55 && !/^(勝利|敗北)$/.test(await outcome.innerText()); i++) {
    const transform = arena.getByRole('button', { name: /魔神化＋魔神斬り/ });
    const demonAttack = arena.getByRole('button', { name: /^魔神斬り/ });
    const wedge = arena.getByRole('button', { name: /縛魂の楔/ });
    const telegraph = await arena.getByText(/^予兆あり/).count() > 0;
    if (telegraph && await transform.count() && await transform.isEnabled()) {
      if (verifyForm && !formSrc) expect(await portraitSrc(page, job, '通常')).toBe(baseSrc);
      await transform.click();
      if (verifyForm && !formSrc) {
        await expect(arena.getByText(/^魔神化中/)).toBeVisible();
        formSrc = await portraitSrc(page, job, '魔神化');
        expect(formSrc).not.toBe(baseSrc);
      }
    } else if (await demonAttack.count() && await demonAttack.isEnabled()) await demonAttack.click();
    else if (telegraph && await wedge.isEnabled()) await wedge.click();
    else await arena.getByRole('button', { name: '通常攻撃' }).click();
  }
  await expect(outcome).toHaveText('勝利');
  if (verifyForm) expect(formSrc).toBeTruthy();
  expect(await portraitSrc(page, job, '通常')).toBe(baseSrc);
  return { baseSrc, formSrc };
}
test('mobile trial unlocks the knight, compares duels, and only uses memory', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/necromance-job-pilot.html');
  await expect(page.getByRole('heading', { name: '転職の試練' })).toBeVisible();
  await expect(page.getByRole('button', { name: '破陣騎士に転職' })).toBeDisabled();
  await duel(page);
  await expect(page.getByText('全職に継承：物攻 +8 ／ 最大HP +0')).toBeVisible();
  await duel(page);
  await duel(page);
  await expect(page.getByText('全職に継承：物攻 +8 ／ 最大HP +90')).toBeVisible();
  const warrior = await duel(page, '戦士', true);
  await page.getByRole('button', { name: '破陣騎士に転職' }).click();
  await expect(page.getByRole('heading', { name: '破陣騎士 主人公 Lv.8' })).toBeVisible();
  const knight = await duel(page, '破陣騎士', true);
  expect(new Set([warrior.baseSrc, warrior.formSrc, knight.baseSrc, knight.formSrc]).size).toBe(4);
  await page.getByRole('button', { name: '戦士に転職' }).click();
  expect(await portraitSrc(page, '戦士', '通常')).toBe(warrior.baseSrc);
  await expect(page.getByText(/破陣騎士：勝利.*共鳴加算 [1-9]/)).toBeVisible();
  console.log(await page.getByRole('region', { name: '比較結果' }).innerText());
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
  await page.reload();
  await expect(page.getByRole('button', { name: '破陣騎士に転職' })).toBeDisabled();
  expect(errors).toEqual([]);
});
