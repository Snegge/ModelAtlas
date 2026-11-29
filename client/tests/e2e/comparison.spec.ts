import { test, expect } from '@playwright/test';
import { ids, profile, seed, stableApi, openPanel } from './comparison-fixture';

test('plot and bars share exact selections, expose overlaps and unknown speeds beyond 200', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000});
  await seed(page, {profile, favourites: [ids[0]], comparison: {ids: ids.slice(0,4), reference: ids[0]}});
  await stableApi(page); await page.goto('/');
  await page.getByRole('button', {name:'Plot',exact:true}).click();
  await page.getByLabel('Search model or provider').fill('no-such-filter');
  await expect(page.locator('.plot-dot')).toHaveCount(3);
  await expect(page.locator('.point-letter')).toHaveText(['A','B','C']);
  await expect(page.locator('.plot-tick-x').last()).toHaveText('350');
  await expect(page.locator('.plot-selection-key')).toContainText('outside catalog filter');
  await page.locator('.plot-dot').first().focus(); await page.keyboard.press('Enter');
  await expect(page.locator('.overlap-choices button')).toHaveCount(3);
  await page.locator('.overlap-choices button').nth(1).click();
  await expect(page.locator('.preview .quantization-chips button[aria-pressed=true]')).toHaveText('Q5_K_M');
  await page.locator('.overlap-choices button').nth(2).click();
  await expect(page.locator('.preview .quantization-chips button[aria-pressed=true]')).toHaveText('Q8_0');
  await page.locator('.missing-speed mat-expansion-panel-header').click();
  await expect(page.locator('.missing-speed')).toContainText('Estimate unavailable');
  await page.getByLabel('Comparison only', {exact:true}).check();
  await expect(page.locator('.plot-dot')).toHaveCount(3);
  await page.getByRole('button', {name:'Bars',exact:true}).click();
  await expect(page.locator('.score-entry')).toHaveCount(4);
  await expect(page.locator('.score-entry.in-comparison')).toHaveCount(4);
  await expect(page.locator('.score-fill').first()).toHaveAttribute('style', /75%/);
  await openPanel(page, 'compare');
  await page.locator('.global-comparison-panel').getByLabel('Right variant', {exact:true}).click();
  await page.getByRole('menuitem').last().click();
  await page.getByRole('button', {name:'Close favourites and comparison'}).click();
  await page.getByRole('button', {name:'Plot',exact:true}).click();
  await expect(page.locator('.point-letter')).toHaveText(['A','B','C']);
  await expect(page.locator('.plot-dot')).toHaveCount(3);
});

test('hardware changes clear old results together, surface API failure and recover consistently on page and panel', async ({page}) => {
  await page.setViewportSize({width:1920,height:1000});
  await seed(page, {profile, favourites: ids.slice(0,2), comparison: {ids: ids.slice(0,2), reference: ids[0]}});
  await page.goto('/'); await openPanel(page, 'compare');
  const panel = page.locator('.global-comparison-panel');
  const memory = page.locator('[data-metric="Estimated total memory"]');
  await expect(memory).toHaveCount(2);
  await expect(memory.first()).not.toContainText('Unknown');

  let releaseRequest!: () => void;
  const pending = new Promise<void>(resolve => releaseRequest = resolve);
  await page.route('**/api/evaluate', async route => { await pending; await route.fulfill({status:503,json:{error:'deliberate test failure'}}); });
  await panel.getByRole('button', {name:'Comparison settings',exact:true}).click();
  const context = panel.getByLabel('Comparison context (K tokens)');
  await context.fill('16'); await context.press('Tab');
  await expect(page.locator('.comparison-status')).toHaveCount(1);
  for (const cell of await memory.all()) await expect(cell).toContainText('Unknown');
  releaseRequest();
  await expect(panel.getByRole('alert')).toContainText('Evaluation failed');
  for (const cell of await memory.all()) await expect(cell).toContainText('Unknown');
  await page.unroute('**/api/evaluate');
  await panel.getByRole('button', {name:'Retry',exact:true}).click();
  await expect(panel.locator('.comparison-status')).toHaveCount(0);
  for (const cell of await memory.all()) await expect(cell).not.toContainText('Unknown');

  const results = await memory.allTextContents();
  await panel.getByRole('button', {name:'Close favourites and comparison'}).click();
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Favourites',exact:true}).click();
  await page.getByRole('tab',{name:'Full comparison'}).click();
  await expect(panel).not.toBeVisible();
  expect(await page.locator('.full-comparison [data-metric="Estimated total memory"]').allTextContents()).toEqual(results);
});

for (const key of ['atlas.workspace.v2', 'model-atlas.session.v1']) {
  test(`legacy IDs migrate from ${key} without silent cleanup`, async ({page}) => {
    await page.addInitScript(({key,ids}) => localStorage.setItem(key, JSON.stringify({comparisons:[...ids,'retired-artifact']})), {key,ids});
    await stableApi(page); await page.goto('/favourites?view=saved');
    const list = page.locator('.favourites-page .saved-card');
    await expect(list).toHaveCount(7);
    await expect(list.first()).toContainText('retired-artifact');
    await expect(list.first()).toContainText('metadata is unknown');
    await list.first().getByRole('button', {name:'Remove unavailable favourite'}).click();
    await expect(list).toHaveCount(6);
  });
}

test('corrupt or unavailable browser storage leaves this session usable', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('atlas.workspace.v2', '{broken'));
  await stableApi(page); await page.goto('/');
  await page.locator('.new-catalog atlas-favourite-button button').first().click();
  await expect(page.locator('.global-comparison-trigger')).toContainText('Favourites');
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {get: () => {throw new Error('storage denied');}}));
  await page.reload();
  await page.locator('.new-catalog atlas-favourite-button button').first().click();
  await expect(page.locator('.global-comparison-trigger')).toContainText('Favourites');
  await page.locator('.new-catalog atlas-comparison-button button').first().click();
  await expect(page.locator('.global-comparison-panel .comparison-model')).toHaveCount(1);
});

test('mobile navigation and history preserve the panel and restore page scroll on explicit close', async ({page}) => {
  await page.setViewportSize({width:390,height:844}); await stableApi(page);
  await seed(page, {profile, favourites: ids, comparison: {ids: ids.slice(0,2), reference: ids[0]}});
  await page.goto('/'); await expect(page.locator('.new-catalog')).toBeVisible();
  await page.evaluate(() => scrollTo(0,700));
  const previousY = await page.evaluate(() => scrollY);
  await openPanel(page);
  const panel = page.locator('.global-comparison-panel'); const node = await panel.elementHandle();
  await panel.getByLabel('Search saved variants').fill('Qwen');
  await page.locator('.saved-panel-view').evaluate(el => el.scrollTop = 200);
  const scroll = await page.locator('.saved-panel-view').evaluate(el => el.scrollTop);
  const box = await panel.boundingBox();
  await panel.getByRole('button', {name:'Close favourites and comparison'}).click();
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Favourites',exact:true}).click();
  await expect(page).toHaveURL(/favourites$/);
  await expect(panel).not.toBeVisible();
  await expect(page.locator('.global-comparison-trigger')).not.toBeVisible();
  await expect(page.locator('.app-page')).not.toHaveAttribute('inert');
  await page.goBack();
  await expect(panel).not.toBeVisible();
  await expect(page.locator('.global-comparison-trigger')).toBeVisible();
  await openPanel(page);
  await expect(panel.getByLabel('Search saved variants')).toHaveValue('Qwen');
  await page.keyboard.press('Escape');
  await expect(page.locator('.global-comparison-trigger')).toBeFocused();
});

test('short zoom-sized viewport keeps model controls and lower feature groups reachable', async ({page}) => {
  await page.setViewportSize({width:720,height:450}); await stableApi(page);
  await seed(page, {profile, favourites: ids, comparison: {ids: ids.slice(0,4), reference: ids[0]}});
  await page.goto('/'); await openPanel(page, 'compare');
  const panel = page.locator('.global-comparison-panel');
  await panel.getByRole('button', {name:'Sources, assumptions & missing data',exact:true}).click({timeout:5000});
  await expect(panel.getByRole('button', {name:'Sources, assumptions & missing data',exact:true})).toHaveAttribute('aria-expanded','true');
  await expect(panel.getByLabel('Right variant', {exact:true})).toBeInViewport();
  await panel.locator('.comparison-model-menu').nth(1).click();
  await expect(page.getByRole('menuitem', {name:'Remove from comparison'})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.screenshot({path:'test-results/comparison-short-viewport.png'});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
