import { expect, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { Catalog } from '../../src/app/core/models';
import { GPUS } from '../../src/app/workspace/ranking';
export const catalog = JSON.parse(readFileSync('../data/catalog.json', 'utf8')) as Catalog;
export const ids = catalog.artifacts.slice(0, 6).map(x => x.id);
export const profile = {gpu: GPUS[0].name, vram: GPUS[0].vram, bandwidth: GPUS[0].bandwidth, context: 8192, ram: null};
export async function seed(page: Page, state: unknown) {
  await page.addInitScript(state => { if (!localStorage.getItem('atlas.workspace.v2')) localStorage.setItem('atlas.workspace.v2', JSON.stringify(state)); }, state);
}
export async function stableApi(page: Page) {
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/catalog') return route.fulfill({json: catalog});
    if (path === '/api/catalog/status') return route.fulfill({json: {releaseCount: catalog.releases.length, artifactCount: catalog.artifacts.length, families: [], importIssues: []}});
    if (path !== '/api/evaluate' && path !== '/api/scenarios') return route.fallback();
    const settings = route.request().postDataJSON().settings;
    const artifacts = catalog.artifacts.map((a, i) => ({artifactId: a.id, baseline: null, scenario: {
      artifactId: a.id, status: 'gpu-fit', weightsGiB: 3, cacheGiB: 1, runtimeGiB: .5, safetyGiB: .5,
      totalGiB: 5, gpuRequiredGiB: 5, contextSatisfied: true, eligible: true, suitabilityScore: 75,
      speed: i === 3 ? null : {typical: 320, low: 250, high: 380, method: 'stable browser fixture'},
      scoreBreakdown: {quality: 30, fit: 25, speed: 10, utilization: 10},
      estimatorVersion: 'fixture', runtimeCompatibility: 'Unverified', assumptions: ['Stable fixture estimates'], reasons: [],
    }}));
    return route.fulfill({json: {settings, baseline: null, artifacts, releases: [], estimatorVersion: 'fixture'}});
  });
}
export async function openPanel(page: Page, view = 'saved') {
  const trigger = page.locator('.global-comparison-trigger');
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  await page.locator('.comparison-panel-header').getByRole('tab', {name: view === 'saved' ? /^Favourites \(/ : /^Comparison \(/}).click();
  await expect(page.locator('.global-comparison-panel')).toBeVisible();
}
