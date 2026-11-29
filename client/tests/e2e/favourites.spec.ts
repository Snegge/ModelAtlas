import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { catalog, ids, profile, seed, stableApi, openPanel } from './comparison-fixture';

for (const width of [390, 768, 1440, 1920]) {
  test(`global panel, collection, focus and responsive comparison at ${width}`, async ({page}) => {
    await page.setViewportSize({width, height: 1000});
    await seed(page, {profile, favourites: ids, comparison: {ids: ids.slice(0, 4), reference: ids[0]}});
    await stableApi(page);
    await page.goto('/');
    await expect(page.locator('.new-catalog tbody tr').first()).toBeVisible();
    const trigger = page.locator('.global-comparison-trigger');
    const before = await trigger.boundingBox();
    await expect(trigger).toHaveText(/Favourites/);
    await page.screenshot({path: `test-results/favourites-closed-${width}.png`});
    await trigger.focus(); await page.keyboard.press('Enter');
    const panel = page.locator('.global-comparison-panel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.saved-card')).toHaveCount(6);
    await expect(trigger).not.toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.y).toBe(0);
    const viewportRight = width < 1200 ? width : await page.evaluate(() => document.documentElement.getBoundingClientRect().right);
    expect(box.x + box.width).toBe(viewportRight);
    if (width < 1200) {
      expect(box.width).toBe(width);
      await expect(page.locator('.app-page')).toHaveAttribute('inert', '');
      await expect(page.locator('.comparison-shell')).toHaveAttribute('aria-modal', 'true');
      await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
      await panel.getByRole('button', {name:'Close favourites and comparison'}).focus();
      await page.keyboard.press('Shift+Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('.comparison-shell'))).toBe(true);
    } else {
      expect(box.width).toBeGreaterThanOrEqual(480); expect(box.width).toBeLessThanOrEqual(560);
      const content = (await page.locator('.app-page').boundingBox())!;
      expect(content.x + content.width).toBeLessThanOrEqual(box.x);
      await expect(page.locator('.app-page')).not.toHaveAttribute('inert');
    }
    await page.screenshot({path:`test-results/favourites-open-${width}.png`});
    await openPanel(page, 'compare');
    await expect(panel.locator('.comparison-model')).toHaveCount(2);
    await expect(panel.locator('.comparison-status')).toHaveCount(0);
    await expect(panel).not.toContainText('\u00c2');
    expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
    await page.screenshot({path:`test-results/comparison-panel-${width}.png`});
    await page.keyboard.press('Escape');
    await expect(panel).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await page.getByRole('navigation', {name:'Main navigation'}).getByRole('link', {name:'Favourites', exact:true}).click();
    await page.getByRole('tab', {name:/Full comparison/}).click();
    await expect(page).toHaveURL(/favourites\?view=compare/);
    await expect(page.locator('.full-comparison .comparison-model')).toHaveCount(width >= 1000 ? 4 : 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:`test-results/comparison-page-${width}.png`});
    await expect(trigger).not.toBeVisible();
    await expect(panel).not.toBeVisible();
  });
}

test('panel DOM, inputs, groups, geometry, scroll and pixels survive every route and browser history', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 1000});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await stableApi(page);
  await seed(page, {profile, favourites: ids, comparison: {ids: ids.slice(0,4), reference: ids[0]}});
  await page.goto('/');
  await openPanel(page);
  const panel = page.locator('.global-comparison-panel');
  await panel.getByLabel('Search saved variants').fill('Q');
  await panel.getByLabel('Sort favourites').click();
  await page.getByRole('option', {name:'Memory · lowest first', exact:true}).click();
  await page.locator('.saved-panel-view').evaluate(el => el.scrollTop = 180);
  await openPanel(page, 'compare');
  await panel.getByLabel('Left variant',{exact:true}).click();
  await page.getByRole('menuitem').last().click();
  await panel.getByLabel('Right variant', {exact:true}).click();
  await page.getByRole('menuitem').last().click();
  await panel.getByRole('button', {name:'Memory breakdown', exact:true}).click();
  await panel.getByRole('button', {name:'Sources, assumptions & missing data', exact:true}).click();

  await page.locator('.compare-panel-view').evaluate(el => el.scrollTop = 300);
  await expect(panel.locator('.comparison-status')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  const original = await panel.elementHandle();
  const state = () => panel.evaluate(el => ({
    rect: el.getBoundingClientRect().toJSON(),
    scroll: Array.from(el.querySelectorAll('.panel-view')).map(e => e.scrollTop),
    inputs: Array.from(el.querySelectorAll('input')).map(e => e.value),
    selectors: Array.from(el.querySelectorAll('mat-select')).map(e => e.textContent),
    expanded: Array.from(el.querySelectorAll('mat-expansion-panel-header')).map(e => e.getAttribute('aria-expanded')),
    models: Array.from(el.querySelectorAll('.comparison-model')).map(e => e.getAttribute('data-artifact')),
    tabs: Array.from(el.querySelectorAll('.comparison-panel-header [aria-pressed]')).map(e => e.getAttribute('aria-pressed')),
  }));
  const before = await state();
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  const pixels = await panel.screenshot({path:'test-results/panel-stability-before.png'});
  await panel.evaluate(el => {
    (window as any).panelEvents = [];
    ['animationstart', 'transitionrun'].forEach(name => el.addEventListener(name, () => (window as any).panelEvents.push(name)));
    new MutationObserver(records => {
      if (el.querySelector('.comparison-status')) (window as any).panelEvents.push('loading');
    }).observe(el, {childList:true, subtree:true});
  });
  let evaluationRequests = 0;
  page.on('request', req => { if (req.url().endsWith('/api/evaluate')) evaluationRequests++; });
  const nav = page.getByRole('navigation', {name:'Main navigation'});
  const check = async () => {
    expect(await original!.evaluate(el => el === document.querySelector('.global-comparison-panel') && el.isConnected)).toBe(true);
    expect(await state()).toEqual(before);
    await page.mouse.move(0, 0);
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    expect((await panel.screenshot({path:'test-results/panel-stability-current.png'})).equals(pixels), 'Panel pixels changed after navigation').toBe(true);
    expect(await page.evaluate(() => (window as any).panelEvents)).toEqual([]);
  };
  await nav.getByRole('link', {name:'Discover', exact:true}).click(); await check();
  await panel.locator('.comparison-model a').first().dispatchEvent('click'); await expect(page.locator('.detail-page')).toBeVisible(); await check();
  await nav.getByRole('link', {name:'Method & data', exact:true}).click(); await check();
  await page.goBack(); await check(); await page.goForward(); await check();
  await nav.getByRole('link', {name:'Explorer', exact:true}).click(); await check();
  expect(evaluationRequests).toBe(0);
  await panel.screenshot({path:'test-results/panel-stability-after.png'});
});

test('exact variants, independent save/remove, fifth replacement and reload', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000}); await stableApi(page); await page.goto('/');
  const first = page.locator('.new-catalog tbody tr').first();
  await first.locator('atlas-favourite-button button').click();
  await expect(page.getByRole('link', {name:'View favourites', exact:true})).toBeVisible();
  await first.locator('atlas-comparison-button button').click();
  const panel = page.locator('.global-comparison-panel');
  await expect(panel).toBeVisible();
  const firstId = (await panel.locator('.comparison-model').getAttribute('data-artifact'))!;
  await panel.getByRole('button', {name:'Close favourites and comparison'}).click();
  await first.getByLabel('Variant', {exact:true}).click(); await page.getByRole('option', {name:'Q8_0',exact:true}).click();
  await first.locator('atlas-comparison-button button').click();
  await expect(panel.locator('.comparison-model')).toHaveCount(2);
  await expect(panel.locator('.comparison-model').first()).toHaveAttribute('data-artifact', firstId);
  for (let i=0;i<3;i++) {
    await panel.getByRole('button', {name:'Close favourites and comparison'}).click();
    await page.locator('.new-catalog tbody tr').nth(i+1).locator('atlas-comparison-button button').click();
  }
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atlas.workspace.v2')!));
  expect(saved.comparison.ids).toHaveLength(4);
  await expect(panel.getByRole('heading', {name:'Four candidates selected'})).toBeVisible();
  await panel.getByRole('button', {name:'Cancel replacement'}).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('atlas.workspace.v2')!).comparison)).toEqual(saved.comparison);
  await panel.getByRole('button', {name:'Close favourites and comparison'}).click();
  await page.locator('.new-catalog tbody tr').nth(3).locator('atlas-comparison-button button').click();
  await panel.getByRole('button', {name:/^Replace A/}).click();
  const replaced = await page.evaluate(() => JSON.parse(localStorage.getItem('atlas.workspace.v2')!).comparison);
  expect(replaced.ids).toHaveLength(4); expect(replaced.ids).not.toContain(firstId);
  await page.reload(); await openPanel(page, 'compare');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('atlas.workspace.v2')!).comparison)).toEqual(replaced);
  await openPanel(page, 'saved');
  await expect(panel.locator('.saved-card')).toHaveCount(1);
  await panel.locator('.saved-card atlas-comparison-button button').click();
  await panel.getByRole('button', {name:/^Replace A/}).click();
  await openPanel(page, 'saved'); await panel.locator('.saved-card atlas-favourite-button button').click();
  await expect(page.locator('.snackbar')).toContainText('remains in comparison');
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('atlas.workspace.v2')!).comparison.ids))).toContain(firstId);
});
