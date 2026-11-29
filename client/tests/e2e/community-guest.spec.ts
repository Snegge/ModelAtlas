import {test, expect} from '@playwright/test';

test('guest creation is disabled and likes show feedback without navigating', async ({page}) => {
  await page.route('**/api/account/session', route => route.fulfill({json:{user:null,csrfToken:'test'}}));
  await page.route('**/api/community/posts?*', route => route.fulfill({json:{items:[{
    id:'guest-test',type:'discussion',title:'Public discussion',body:'Public content',
    author:{id:'author',username:'Author',avatarUrl:null},createdAt:'2026-01-01T12:00:00Z',
    likeCount:0,commentCount:0,liked:false,solved:false,
  }],hasMore:false}}));
  await page.goto('/community');
  await expect(page.getByRole('button',{name:'Create post',exact:true})).toBeDisabled();
  await page.getByRole('button',{name:'Like post',exact:true}).click();
  await expect(page.getByText('You need an account to like posts. Please sign in.',{exact:true})).toBeVisible();
  await expect(page).toHaveURL('/community');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const catalog = await (await page.request.get('/api/catalog')).json();
  await page.goto('/models/'+encodeURIComponent(catalog.releases[0].id));
  await expect(page.getByRole('button',{name:'Write a review',exact:true})).toBeDisabled();
});
