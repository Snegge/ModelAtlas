import { test, expect } from '@playwright/test';

for (const previous of ['/', '/discover?source=login#collections']) {
  test('login returns to ' + previous, async ({ page }) => {
    let signedIn = false;
    await page.route('**/api/account/session', route => route.fulfill({json: {
      csrfToken:'test', user:signedIn ? {id:'test',username:'Tester',avatarUrl:null,isModerator:false} : null,
    }}));
    await page.route('**/api/account/login', route => {
      signedIn = true;
      return route.fulfill({json:{message:'Signed in.'}});
    });
    await page.route('**/api/community/notifications?*', route =>
      route.fulfill({json:{items:[],unreadCount:0,hasMore:false}}));
    await page.goto(previous);
    await page.getByRole('link', {name:'Log in',exact:true}).click();
    await page.getByLabel('Email or username').fill('Tester');
    await page.getByLabel('Password',{exact:true}).fill('Example-password42!');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await expect(page).toHaveURL(previous);
  });
}
