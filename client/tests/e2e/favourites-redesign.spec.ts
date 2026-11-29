import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ids, profile, seed, stableApi, openPanel } from './comparison-fixture';

for (const width of [390,768,1440]) test(`saved workspace redesign and direct compare toggle at ${width}`, async ({page}) => {
  await page.setViewportSize({width,height:1000}); await stableApi(page);
  await seed(page,{profile,favourites:ids,comparison:{ids:ids.slice(0,4),reference:ids[0]}});
  await page.goto('/'); await openPanel(page);
  await expect(page.locator('.global-comparison-trigger')).not.toBeVisible();
  await page.locator('.global-comparison-panel').getByRole('button',{name:'Close favourites and comparison'}).click();
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Favourites',exact:true}).click();
  const panel=page.locator('.global-comparison-panel');
  await expect(panel).not.toBeVisible();
  await expect(page.locator('.global-comparison-trigger')).not.toBeVisible();
  const cards=page.locator('.favourites-page .saved-card');
  await expect(cards).toHaveCount(6);
  await expect(cards.first().locator('.card-memory atlas-memory')).toBeVisible();
  await expect(cards.first().locator('.summary-heading strong')).toContainText('Score');
  await expect(cards.first().locator('.details-link')).toHaveCSS('background-color','rgb(255, 255, 255)');
  await cards.first().getByRole('button',{name:'Add to comparison',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Four candidates selected'})).toBeVisible();
  await expect(panel).not.toBeVisible();
  await page.getByRole('button',{name:'Cancel replacement'}).click();
  const selected=cards.filter({has:page.getByRole('button',{name:'Remove from comparison',exact:true})}).first();
  await selected.getByRole('button',{name:'Remove from comparison',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Full comparison'})).toContainText('3/4');
  await cards.first().getByRole('button',{name:'Add to comparison',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Full comparison'})).toContainText('4/4');
  await expect(panel).not.toBeVisible();
  if(width===1440) {
    const first=(await cards.nth(0).boundingBox())!, second=(await cards.nth(1).boundingBox())!;
    expect(first.y).toBe(second.y); expect(first.width).toBeLessThan(600);
  }
  expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`test-results/saved-redesign-${width}.png`,fullPage:true});
});

test('Discover feature follows document scroll and Details is consistent',async({page})=>{
  await page.setViewportSize({width:1440,height:1000});await stableApi(page);await page.goto('/discover');
  await page.locator('.discover-layout').scrollIntoViewIfNeeded();
  const feature=page.locator('.discover-feature');
  await expect(feature.getByRole('link',{name:'Details',exact:true})).toBeVisible();
  const start=await feature.evaluate(e=>e.getBoundingClientRect().top+scrollY);
  await page.evaluate(y=>scrollTo(0,y+250),start);
  const position=await feature.evaluate(e=>({top:e.getBoundingClientRect().top,position:getComputedStyle(e).position}));
  expect(position.position).toBe('sticky');expect(position.top).toBeGreaterThanOrEqual(74);expect(position.top).toBeLessThan(130);
  await page.screenshot({path:'test-results/discover-sticky-restored.png'});
});
