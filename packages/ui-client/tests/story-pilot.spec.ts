import {test,expect} from '@playwright/test';
import {start,tab,route,finish,state,raw} from './cycle-test-driver.js';

test('capital film follows observed wolf and binding without writing gameplay', async ({page}) => {
  test.setTimeout(140000);
  await start(page,42,true);
  await tab(page,'explore').click();
  await route(page,'D1_ENTRY');
  const film = page.locator('dialog.nb-film');
  const skip = async (title:string) => {
    await expect(film.locator('header')).toContainText(title);
    const before = await raw(page);
    await film.locator('[data-skip]').click();
    expect(await raw(page)).toBe(before);
  };
  await skip('二人で、一つの剣');
  await skip('魔狼');
  await route(page,'board-wolf');
  await finish(page);
  await skip('残されたもの');
  const body = (await state(page)).ownership.opportunities.find(op => op.choice === null)!;
  await route(page,body.opportunityId + '_ACQUIRE');
  await skip('死霊化');
  const after = await state(page);
  await page.reload();
  await expect(page.locator('[data-screen="explore"]')).toBeVisible();
  await expect(film).toHaveCount(0);
  expect((await state(page)).ownership).toEqual(after.ownership);
});
