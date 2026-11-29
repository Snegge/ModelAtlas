import { test, expect, Locator } from '@playwright/test';
import { ids, profile, seed, stableApi, openPanel } from './comparison-fixture';

for (const width of [390, 1440]) test(`Material typography shares application font including overlays at ${width}`, async ({page}) => {
  await page.setViewportSize({width,height:1000}); await stableApi(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  await seed(page,{profile,favourites:ids.slice(0,2),comparison:{ids:ids.slice(0,3),reference:ids[0]}});
  await page.goto('/');
  const font = await page.locator('body').evaluate(el=>getComputedStyle(el).fontFamily);
  const check = async (elements: Locator) => {
    expect(await elements.count()).toBeGreaterThan(0);
    for (const el of await elements.all()) await expect(el).toHaveCSS('font-family',font);
  };
  await check(page.locator('.hardware-form .mdc-floating-label'));
  await check(page.locator('.hardware-form .mat-mdc-form-field-hint-wrapper'));
  await check(page.locator('.new-catalog .mdc-floating-label'));
  await check(page.locator('.new-catalog .mat-mdc-header-cell'));
  await page.getByLabel('GPU profile (searchable)').fill('4090');
  await check(page.locator('.mat-mdc-option .mdc-list-item__primary-text'));
  await page.keyboard.press('Escape');
  await openPanel(page,'compare');
  await page.locator('.global-comparison-panel .comparison-model-menu').first().click();
  await check(page.locator('.mat-mdc-menu-item-text'));
  await page.keyboard.press('Escape');
  const score=page.locator('.global-comparison-panel .comparison-score').first();
  await score.focus(); await score.hover();
  await expect(page.locator('.mat-mdc-tooltip-surface')).toBeVisible();
  await check(page.locator('.mat-mdc-tooltip-surface'));
  await expect(page.locator('.global-comparison-panel mat-icon').first()).toHaveCSS('font-family','"Material Icons"');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`test-results/material-typography-${width}.png`});
});
