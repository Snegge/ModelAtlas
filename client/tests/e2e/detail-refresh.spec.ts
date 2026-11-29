import {test, expect} from '@playwright/test';
import {catalog, ids, profile, seed, stableApi, openPanel} from './comparison-fixture';
import {chooseVariant} from './variant';

for(const width of [390,768,1440]){
  test('refined details, simulation playback and reviews at '+width, async({page})=>{
    await page.setViewportSize({width,height:950});
    if(width===390) await page.emulateMedia({reducedMotion:'reduce'});
    await stableApi(page);
    await seed(page,{profile,favourites:ids.slice(0,2),comparison:{ids:ids.slice(0,2)}});
    await page.clock.install();
    await page.goto('/models/'+catalog.artifacts[0].releaseId);
    const sim=page.locator('atlas-simulation');
    await expect(sim.getByRole('button',{name:'Play',exact:true})).toBeEnabled();
    await expect(page.locator('atlas-model-reviews .rating-summary')).toBeVisible();
    await page.screenshot({path:'test-results/refined-detail-header-'+width+'.png'});
    await expect(sim.locator('textarea')).toHaveCount(0);
    await expect(sim.getByRole('region',{name:'Simulated chat'})).toContainText('will be used');
    await sim.getByRole('button',{name:'Play',exact:true}).click();
    await expect(sim).toContainText('Processing answer');
    await sim.getByRole('button',{name:'Pause',exact:true}).click();
    await page.clock.runFor(2000);
    await expect(sim).toContainText('Processing answer');
    await sim.getByRole('button',{name:'Play',exact:true}).click();
    await page.clock.runFor(1100);
    await expect(sim.locator('.chat-response')).not.toBeEmpty();
    const bar=sim.getByRole('progressbar',{name:'Response progress'});
    await expect(bar).toHaveAttribute('aria-valuenow',/^[1-9]/);
    await sim.getByRole('button',{name:'Pause',exact:true}).click();
    const text=await sim.locator('.chat-response').textContent();
    await page.clock.runFor(3000);
    await expect(sim.locator('.chat-response')).toHaveText(text!);
    await sim.screenshot({path:'test-results/refined-simulation-paused-'+width+'.png'});
    await sim.getByRole('button',{name:'Play',exact:true}).click();
    await page.clock.runFor(60000);
    await expect(sim.getByRole('button',{name:'Replay',exact:true})).toBeVisible();
    await expect(bar).toHaveAttribute('aria-valuenow','100');
    await sim.getByRole('button',{name:'Replay',exact:true}).click();
    await expect(sim).toContainText('Processing answer');
    await sim.getByRole('button',{name:'Pause',exact:true}).click();
    const selector=sim.getByRole('combobox',{name:'Simulation quantization'});
    await chooseVariant(selector,'Q8_0');
    await page.clock.runFor(300);
    await expect(page.getByRole('option',{name:'Q8_0',exact:true})).toHaveCount(0);
    await expect(sim.getByRole('region',{name:'Simulated chat'})).toContainText('will be used');
    await sim.screenshot({path:'test-results/refined-simulation-'+width+'.png'});
    const reviews=page.locator('atlas-model-reviews');
    await expect(reviews.getByRole('heading',{name:'Community reviews'})).toBeVisible();
    await reviews.screenshot({path:'test-results/refined-reviews-'+width+'.png'});
    if(width===1440){
      await openPanel(page);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      await sim.screenshot({path:'test-results/refined-simulation-docked.png'});
    }
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}

test('simulation explains unavailable speed and disables playback', async({page})=>{
  await page.goto('/models/'+catalog.artifacts[0].releaseId);
  const sim=page.locator('atlas-simulation');
  await expect(sim.getByRole('button',{name:'Play',exact:true})).toBeDisabled();
  await expect(sim).toContainText('Choose hardware in Explorer');
});

test('review icon actions update the shared rating summary after deletion', async({page})=>{
  const model=catalog.releases[0];
  let deleted=false;
  const post={id:'review-actions',type:'review',title:'A focused review',body:'Useful for my tasks.',
    modelId:model.id,modelName:model.name,modelAvailable:true,overall:8,
    answerQuality:null,instructionFollowing:null,speed:null,resourceEfficiency:null,
    author:{id:'reviewer',username:'Reviewer',avatarUrl:null},createdAt:'2026-11-29T12:00:00Z',
    likeCount:2,commentCount:1,liked:false};
  await page.route('**/api/account/session',route=>route.fulfill({json:{user:{...post.author,isModerator:false},csrfToken:'test'}}));
  await page.route('**/api/community/notifications?*',route=>route.fulfill({json:{items:[],hasMore:false,unreadCount:0}}));
  await page.route('**/api/community/models/*/ratings',route=>route.fulfill({json:{
    overall:{average:deleted ? null : 8,count:deleted ? 0 : 1},distribution:[0,0,0,0,0,0,0,deleted ? 0 : 1,0,0],
    answerQuality:{average:null,count:0},instructionFollowing:{average:null,count:0},speed:{average:null,count:0},resourceEfficiency:{average:null,count:0},myReviewId:deleted ? null : post.id,
  }}));
  await page.route('**/api/community/posts?*',route=>route.fulfill({json:{items:deleted ? [] : [post],hasMore:false}}));
  await page.route('**/api/community/posts/review-actions/like',route=>route.fulfill({status:204}));
  await page.route('**/api/community/posts/review-actions',route=>{deleted=true;return route.fulfill({status:204});});
  await page.goto('/models/'+model.id);
  const reviews=page.locator('atlas-model-reviews');
  await reviews.getByRole('button',{name:'Like post',exact:true}).click();
  await expect(reviews.getByRole('button',{name:'Unlike post',exact:true})).toHaveAttribute('aria-pressed','true');
  await reviews.getByRole('button',{name:'Delete review',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(reviews.getByRole('link',{name:post.title})).toBeVisible();
  await reviews.getByRole('button',{name:'Delete review',exact:true}).click();
  await dialog.getByRole('button',{name:'Delete',exact:true}).click();
  await expect(reviews).toContainText('No reviews yet');
  await expect(page.getByRole('link',{name:'View community reviews'})).toContainText('0 reviews');
});
