import { test, expect, Locator } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { catalog, ids, profile, seed, stableApi, openPanel } from './comparison-fixture';

async function checkModelControls(scope: Locator) {
  for (const model of await scope.locator('.comparison-model').all()) {
    const menu = await model.locator('.comparison-model-menu').boundingBox();
    const box = await model.boundingBox();
    expect(menu!.width).toBeGreaterThanOrEqual(44);
    expect(menu!.height).toBeGreaterThanOrEqual(44);
    expect(menu!.x + menu!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
    const partner = model.locator('.partner-picker');
    if (await partner.count()) {
      const picker = await partner.boundingBox();
      expect(picker!.height).toBeGreaterThanOrEqual(44);
      expect(picker!.x + picker!.width).toBeLessThanOrEqual(menu!.x);
    }
    const name = await model.locator('.model-name-link').boundingBox();
    expect(name!.y).toBeGreaterThanOrEqual(menu!.y + menu!.height);
    expect(await model.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
}

for (const width of [390, 768, 1440, 1920]) {
  test(`comparison layout, aligned metrics and keyboard menus at ${width}`, async ({page}) => {
    await page.setViewportSize({width, height:950});
    await stableApi(page);
    const longCatalog = structuredClone(catalog);
    longCatalog.releases.find(r => r.id === longCatalog.artifacts[0].releaseId)!.name = 'Qwen2.5-7B-Instruct-Extended-Context-Edition';
    await page.route('**/api/catalog', route => route.fulfill({json:longCatalog}));
    await seed(page, {profile, favourites:ids, comparison:{ids:ids.slice(0,4),reference:ids[0]}});
    await page.goto('/'); await openPanel(page,'compare');
    const panel = page.locator('.global-comparison-panel');
    await expect(panel.locator('.comparison-status')).toHaveCount(0);
    await expect(panel.locator('.comparison-score').first()).toHaveText('75 / 100');
    expect(await panel.locator('.comparison-legend small').evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(12);
    await checkModelControls(panel);
    await expect(panel.locator('.comparison-settings')).toContainText('8K context');
    await expect(panel.getByLabel('Reference variant',{exact:true})).toHaveCount(0);
    await panel.getByLabel('Right variant',{exact:true}).focus(); await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem')).toHaveCount(3);
    await page.keyboard.press('End'); await page.keyboard.press('Enter');
    await expect(panel.locator('.comparison-model').last()).toHaveAttribute('data-artifact',ids[3]);
    await panel.getByLabel('Left variant',{exact:true}).click();
    await page.getByRole('menuitem').nth(1).click();
    await expect(panel.locator('.metric-difference')).toHaveCount(0);
    await expect(panel.locator('.memory-budget')).toHaveCount(0);
    await expect(panel.locator('.card-memory-heading').first()).toContainText('GiB free');
    await expect(panel.locator('.comparison-quantization').first()).toBeVisible();
    await checkModelControls(panel);
    await expect(page.locator('.mat-mdc-menu-panel')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path:`test-results/comparison-layout-panel-${width}.png`});
    expect((await new AxeBuilder({page}).include('.global-comparison-panel').analyze()).violations).toEqual([]);

    for (const scrollTop of [300, 650]) {
      await panel.locator('.compare-panel-view').evaluate((el, top) => el.scrollTop = top, scrollTop);
      await expect.poll(() => panel.evaluate(el => {
        const header = el.querySelector('.comparison-panel-header')!.getBoundingClientRect();
        const sticky = el.querySelector('.comparison-sticky')!.getBoundingClientRect();
        return Math.abs(sticky.top - header.bottom);
      })).toBeLessThan(1);
      expect(await panel.evaluate(el => {
        const header = el.querySelector('.comparison-panel-header')!.getBoundingClientRect();
        const sticky = el.querySelector('.comparison-sticky')!.getBoundingClientRect();
        return [sticky.left + 2, (sticky.left + sticky.right) / 2, sticky.right - 2].every(x =>
          document.elementFromPoint(x, header.bottom + 2)?.closest('.comparison-sticky'));
      }), 'No table content may show between the panel header and sticky model heads').toBe(true);
    }
    await panel.screenshot({path:`test-results/comparison-panel-sticky-${width}.png`});

    await page.goto('/favourites?view=compare');
    const full = page.locator('.full-comparison');
    await expect(full.locator('.comparison-status')).toHaveCount(0);
    await expect(full.locator('.comparison-model')).toHaveCount(width >= 1440 ? 4 : 2);
    await checkModelControls(full);
    expect(await full.evaluate(el=>getComputedStyle(el).overflowY)).toBe('visible');
    if (width >= 1440) {
      await expect(full.locator('.key-metrics th[scope=row]')).toHaveCount(7);
      const heads = await full.locator('.comparison-model').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().x));
      const cells = await full.locator('[data-metric="Score"]').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().x));
      heads.forEach((x,i)=>expect(Math.abs(x-cells[i])).toBeLessThan(2));
    }
    await page.screenshot({path:`test-results/comparison-layout-page-${width}.png`});
    await page.evaluate(()=>scrollTo(0,600));
    await expect.poll(async()=>{
      const head = await full.locator('.comparison-sticky').boundingBox();
      const nav = await page.locator('.app-header').boundingBox();
      return Math.abs(head!.y - (nav!.y+nav!.height));
    }).toBeLessThan(2);
    await full.getByRole('button',{name:'Memory breakdown',exact:true}).click();
    await expect(full.getByRole('button',{name:'Memory breakdown',exact:true})).toHaveAttribute('aria-expanded','true');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({page}).include('.favourites-page').analyze()).violations).toEqual([]);
  });
}

test('empty, single, unknown GPU and unavailable candidates have actionable consistent states', async ({page}) => {
  await page.setViewportSize({width:390,height:844}); await stableApi(page);
  await seed(page,{favourites:ids.slice(0,2),comparison:{ids:[],reference:null}});
  await page.goto('/favourites?view=compare');
  const full = page.locator('.full-comparison');
  await expect(full.getByRole('heading',{name:'Choose variants to compare'})).toBeVisible();
  await expect(full.locator('.comparison-model')).toHaveCount(0);
  await page.getByRole('tab',{name:'Saved favourites'}).click();
  await page.locator('.favourites-page .saved-card atlas-comparison-button').first().click();
  await page.getByRole('tab',{name:'Full comparison'}).click();
  await expect(full.locator('.comparison-vacant')).toContainText('Choose a partner');
  await expect(full.locator('[data-metric="GPU suitability"]')).toContainText('Insufficient information');
  await expect(full.getByText('Outside constraints',{exact:true})).not.toBeVisible();
  await expect(full.locator('.comparison-model')).toHaveCount(1);
  await full.locator('.comparison-model-menu').click();
  await page.getByRole('menuitem',{name:'Remove from comparison',exact:true}).click();
  await expect(full.locator('.comparison-settings mat-expansion-panel-header')).toBeFocused();
  await expect(page.getByRole('tab',{name:'Saved favourites'})).toContainText('2');
  await page.evaluate(()=>{const state=JSON.parse(localStorage.getItem('atlas.workspace.v2')!);state.comparison={ids:['retired-artifact'],reference:'retired-artifact'};localStorage.setItem('atlas.workspace.v2',JSON.stringify(state));});
  await page.reload();
  await expect(full.locator('.comparison-model')).toContainText('retired-artifact');
  await expect(full.locator('.comparison-model')).toContainText('Unavailable');
  await full.locator('.comparison-model-menu').click();
  await page.getByRole('menuitem',{name:'Remove from comparison',exact:true}).click();
  await expect(full.getByRole('heading',{name:'Choose variants to compare'})).toBeVisible();
});
