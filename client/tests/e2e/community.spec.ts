import { test, expect, Page } from '@playwright/test';
const password = 'Acceptance-only-Password42!';

test('moderator queue pages reports and links directly to the reported comment', async ({ page }) => {
  await page.route('**/api/account/session', route => route.fulfill({json: {
    csrfToken: 'test', user: {id:'moderator', username:'Moderator', avatarUrl:null, isModerator:true},
  }}));
  await page.route('**/api/community/notifications?*', route =>
    route.fulfill({json: {items:[], unreadCount:0, hasMore:false}}));
  await page.route('**/api/community/reports?*', route => {
    const first = new URL(route.request().url()).searchParams.get('offset') === '0';
    return route.fulfill({json: {items: [{
      id: first ? 'report1' : 'report2', postId:'post1', commentId:first ? 'comment1' : null,
      reason:first ? 'Check the comment' : 'Check the post', createdAt:'2026-01-01T12:00:00Z',
    }], hasMore:first}});
  });
  await page.goto('/moderation');
  const reports = page.locator('.account-report');
  await expect(reports.first().getByRole('link')).toHaveAttribute('href', '/community/posts/post1#comment-comment1');
  await page.getByRole('button', {name:'Load more reports'}).click();
  await expect(reports).toHaveCount(2);
  await expect(reports.last().getByRole('link')).toHaveAttribute('href', '/community/posts/post1');
});

async function session(page: Page) {
  const response = await page.request.get('/api/account/session');
  expect(response.ok()).toBe(true);
  return response.json();
}

async function write(page: Page, method: string, path: string, data?: unknown) {
  const { csrfToken } = await session(page);
  const response = await page.request.fetch(path, { method, data, headers: { 'X-CSRF-TOKEN': csrfToken } });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function register(page: Page, avatar = false) {
  const username = `e2e${Date.now()}${Math.floor(Math.random() * 10000)}`;
  const email = `${username}@example.test`;
  await page.goto('/register');
  await page.getByLabel('Public username', { exact: true }).fill(username);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password', { exact: true }).fill(password);
  if (avatar) {
    await page.getByLabel('Avatar (optional, PNG or JPEG up to 2 MB)').setInputFiles({
      name: 'avatar.png', mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR4nGNQSFiAFTEMLQkAAmxIAbLcbYIAAAAASUVORK5CYII=', 'base64'),
    });
    await expect(page.getByRole('img', { name: 'Selected avatar preview', exact: true })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('status')).toContainText(/Account created/i);
  await page.getByRole('button', { name: 'Verify account', exact: true }).click();
  await expect(page).toHaveURL('/');
  expect((await session(page)).user.username).toBe(username);
  await write(page, 'POST', '/api/account/logout', {});
  await page.goto('/login');
  return { username, email };
}

async function login(page: Page, identifier: string) {
  await page.getByLabel('Email or username').fill(identifier);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
}

test('avatar registration, profile replacement and username or email relogin show the saved image', async ({ page }) => {
  const account = await register(page, true);
  await page.goto('/login');
  await login(page, account.username);
  await expect(page).toHaveURL('/');
  await page.goto('/account');
  await expect(page.getByLabel('Username', { exact: true })).toHaveValue(account.username);
  const image = page.getByRole('img', { name: 'Your avatar', exact: true });
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute('src', /^\/api\/account\/avatars\//);
  const pixel = () => image.evaluate((element: HTMLImageElement) => {
    if (!element.complete || !element.naturalWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d')!;
    context.drawImage(element, 0, 0, 1, 1);
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  });
  await expect.poll(pixel).not.toBeNull();
  const originalPixel = await pixel();
  const original = await page.request.get((await image.getAttribute('src'))!);
  expect(original.ok()).toBe(true);
  expect(original.headers()['content-type']).toBe('image/png');
  expect((await original.body()).subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  const replacement = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#c04020';
    context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await page.getByLabel('Avatar image (PNG or JPEG, up to 2 MB)').setInputFiles({
    name: 'replacement.png', mimeType: 'image/png', buffer: Buffer.from(replacement, 'base64'),
  });
  // The editor uploads immediately; wait for the server image rather than the temporary preview.
  await expect(image).toHaveAttribute('src', /^\/api\/account\/avatars\/.*\?v=/);
  await expect(image).toHaveAttribute('src', /^\/api\/account\/avatars\/.*\?v=/);
  await expect.poll(pixel).not.toEqual(originalPixel);
  const replacedPixel = await pixel();
  const replaced = await page.request.get((await image.getAttribute('src'))!);
  expect(replaced.ok()).toBe(true);
  expect(replaced.headers()['content-type']).toBe('image/png');
  const replacedBytes = await replaced.body();
  expect(replacedBytes.equals(await original.body())).toBe(false);
  await write(page, 'POST', '/api/account/logout', {});
  await page.goto('/login');
  await login(page, account.email);
  await page.goto('/account');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue(account.email);
  await expect.poll(pixel).toEqual(replacedPixel);
  const persisted = await page.request.get((await image.getAttribute('src'))!);
  expect(persisted.ok()).toBe(true);
  expect((await persisted.body()).equals(replacedBytes)).toBe(true);
  await page.getByRole('button', {name:'Delete picture', exact:true}).click();
  await expect(image).toHaveCount(0);
  expect((await session(page)).user.avatarUrl).toBeNull();
  await page.reload();
  await expect(page.getByLabel('Avatar initials')).toBeVisible();
  expect((await session(page)).user.avatarUrl).toBeNull();
  await page.getByRole('button', {name:'Delete account', exact:true}).click();
  const confirmation = page.getByRole('dialog', {name:'Delete account confirmation'});
  await confirmation.getByLabel('Current password', {exact:true}).fill(password);
  await confirmation.getByRole('button', {name:'Delete account permanently', exact:true}).click();
  await expect(confirmation).not.toBeVisible();
  expect((await session(page)).user).toBeNull();
});

test('expired-session draft survives a real failed sign-in and returns to the same composer', async ({ page }) => {
  const account = await register(page, true);
  await login(page, account.username);
  await page.goto('/community');
  const newPost = page.getByRole('button', { name: /Create post/i });
  await newPost.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const types = dialog.getByRole('listbox', { name: 'Post type', exact: true });
  await expect(types.getByRole('option')).toHaveText(['Question', 'Discussion', 'Model review']);
  await expect(types.getByRole('option', { name: 'Question', exact: true })).toBeFocused();
  const title = `Preserved guest draft ${account.username}`;
  await dialog.getByLabel('Title', { exact: true }).fill(title);
  await dialog.getByLabel('Message', { exact: true }).fill('Keep this text across authentication.');
  await write(page, 'POST', '/api/account/logout', {});
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?/);
  await page.getByLabel('Email or username').fill(account.username);
  await page.getByLabel('Password', { exact: true }).fill('Incorrect-password42!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Email or username')).toHaveValue(account.username);
  await login(page, account.email);
  await expect(dialog).toBeVisible();
  const user = (await session(page)).user;
  expect(user.avatarUrl).toBeTruthy();
  const avatar = await page.request.get(user.avatarUrl);
  expect(avatar.ok()).toBe(true);
  expect(avatar.headers()['content-type']).toBe('image/png');
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue(title);
  await expect(dialog.getByLabel('Message', { exact: true })).toHaveValue('Keep this text across authentication.');
  await write(page, 'POST', '/api/account/logout', {});
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(page).toHaveURL(/\/login\?/);
  await login(page, account.username);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue(title);
  await expect(dialog.getByLabel('Message', { exact: true })).toHaveValue('Keep this text across authentication.');
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  const posts = await (await page.request.get('/api/community/posts?mine=true')).json();
  const post = posts.items.find((item: { title: string }) => item.title === title);
  expect(post).toBeTruthy();
  await write(page, 'DELETE', '/api/community/posts/' + post.id);
  await write(page, 'DELETE', '/api/account', { password, confirmation: 'DELETE' });
});

test('model reviews and community threads use one persisted record', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  const account = await register(page);
  await page.goto('/login');
  await login(page, account.username);
  const catalog = await (await page.request.get('/api/catalog')).json();
  const model = catalog.releases[0];
  await page.goto('/models/' + encodeURIComponent(model.id));
  await page.getByRole('button', { name: /Write a review/i }).click();
  const dialog = page.getByRole('dialog');
  const title = `Shared review ${account.username}`;
  await dialog.getByLabel('Title', { exact: true }).fill(title);
  await dialog.getByLabel('Message', { exact: true }).fill('This review is shared with the community feed.');
  const overall = dialog.getByRole('listbox', { name: 'Overall', exact: true });
  await expect(overall.getByRole('option')).toHaveText(['1','2','3','4','5','6','7','8','9','10']);
  await overall.getByRole('option', { name: 'Overall 7', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(overall.getByRole('option', { name: 'Overall 8', exact: true })).toHaveAttribute('aria-selected', 'true');
  await dialog.getByRole('button', { name: 'Experience and setup (optional)' }).click();
  const aspect = dialog.getByRole('slider', {name:'Answer quality', exact:true});
  await aspect.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(aspect).toHaveValue('6.5');
  await dialog.getByLabel('Hardware used', { exact: true }).fill('Local acceptance GPU');
  await page.context().setOffline(true);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue(title);
  await expect(dialog.getByLabel('Hardware used', { exact: true })).toHaveValue('Local acceptance GPU');
  await page.context().setOffline(false);
  await dialog.getByRole('button', { name: 'Publish', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  const ratings = await (await page.request.get(`/api/community/models/${encodeURIComponent(model.id)}/ratings`)).json();
  expect(ratings.myReviewId).toBeTruthy();
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page).toHaveURL(new RegExp('/community/posts/' + ratings.myReviewId));
  const post = page.locator('.community .post');
  for (const name of ['Like post', 'Edit post', 'Delete post', 'Copy link']) {
    const control = post.getByRole('button', { name, exact: true });
    await expect(control).toBeVisible();
    await expect(control.locator('mat-icon')).toHaveCount(1);
  }
  await post.getByRole('button', { name: 'Like post', exact: true }).click();
  await expect(post.getByRole('button', { name: 'Unlike post', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await post.getByRole('button', { name: 'Unlike post', exact: true }).click();
  await expect(post.getByRole('button', { name: 'Like post', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await post.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('/community/posts/' + ratings.myReviewId);
  await post.getByRole('button', { name: 'Edit post', exact: true }).click();
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue(title);
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await post.getByRole('button', { name: 'Delete post', exact: true }).click();
  await expect(dialog).toContainText('Delete post?');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator('.community .post')).toContainText(title);
  await expect(page.locator('.community-heading')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Back to/ })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Community navigation' }).getByRole('link', { name: 'Home', exact: true })).not.toHaveAttribute('aria-current');
  await page.goBack();
  await expect(page).toHaveURL(/\/models\//);
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  await page.goto('/community?type=review&sort=latest&q=' + encodeURIComponent(account.username));
  await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible();
  const feedUrl = page.url();
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page.locator('.community .post')).toContainText(title);
  await expect(page.locator('.community-heading')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: title, exact: true })).toHaveCount(1);
  await expect(page.getByRole('link', { name: /Back to/ })).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Community navigation' }).getByRole('link', { name: 'Home', exact: true })).not.toHaveAttribute('aria-current');
  await page.goBack();
  await expect(page).toHaveURL(feedUrl);
  await expect(page.getByLabel('Search posts')).toHaveValue(account.username);
  await expect(page.getByRole('tab', { name: 'Reviews', exact: true })).toHaveAttribute('aria-selected', 'true');
  await write(page, 'DELETE', '/api/community/posts/' + ratings.myReviewId);
  await write(page, 'DELETE', '/api/account', { password, confirmation: 'DELETE' });
  expect(errors).toEqual([]);
});

test('loaded feed pages and document scroll survive thread navigation and browser back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const account = await register(page);
  await page.goto('/login');
  await login(page, account.username);
  await expect(page).toHaveURL('/');
  const posts: { id: string }[] = [];
  try {
    for (let index = 0; index < 22; index++) posts.push(await write(page, 'POST', '/api/community/posts', {
      type: 'discussion', title: `Feed ${account.username} ${index}`, body: 'A feed item for real pagination and history testing.', modelId: null,
    }));
    await page.goto('/community?q=' + account.username + '&type=discussion&sort=latest');
    await expect(page.locator('.community .post')).toHaveCount(20);
    await page.getByRole('button', { name: 'Load more', exact: true }).click();
    await expect(page.locator('.community .post')).toHaveCount(22);
    const title = page.locator('.community .post-open').last();
    await title.scrollIntoViewIfNeeded();
    const scroll = await page.evaluate(() => window.scrollY);
    expect(scroll).toBeGreaterThan(1000);
    const url = page.url();
    await title.click();
    await expect(page.locator('.community .comments')).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(url);
    await expect(page.locator('.community .post')).toHaveCount(22);
    await expect(page.getByLabel('Search posts')).toHaveValue(account.username);
    await expect.poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - scroll)).toBeLessThan(5);
  } finally {
    for (const post of posts) await write(page, 'DELETE', '/api/community/posts/' + post.id);
    await write(page, 'DELETE', '/api/account', { password, confirmation: 'DELETE' });
  }
});

test('live search and multi-model filters preserve URL state and override family selections', async ({page}) => {
  await page.setViewportSize({width:1440,height:1000});
  const account = await register(page);
  await login(page,account.username);
  const catalog = await (await page.request.get('/api/catalog')).json();
  const a = catalog.releases[0];
  const b = catalog.releases.find((model:{family:string})=>model.family!==a.family);
  const c = catalog.releases.find((model:{family:string;id:string})=>model.family===a.family && model.id!==a.id);
  expect(b).toBeTruthy(); expect(c).toBeTruthy();
  const posts:{id:string}[]=[];
  try {
    for (const model of [a,b,c]) posts.push(await write(page,'POST','/api/community/posts',{type:'question',title:`${account.username} ${model.name}`,body:'A filter acceptance question.',modelId:model.id}));
    await page.goto('/community');
    await page.getByLabel('Search posts').fill(account.username);
    await expect(page).toHaveURL(new RegExp('q='+account.username));
    await expect(page.locator('.community .post')).toHaveCount(3);
    const open = () => page.getByRole('button',{name:'Filter posts',exact:true}).click();
    const dialog = page.getByRole('dialog',{name:'Filter community posts',exact:true});
    await open();
    await dialog.getByRole('listbox',{name:'Model families',exact:true}).getByRole('option',{name:a.family,exact:true}).click();
    await dialog.getByRole('button',{name:'Apply filters',exact:true}).click();
    await expect(page.locator('.community .post')).toHaveCount(2);
    await open();
    await dialog.getByRole('listbox',{name:'Model families',exact:true}).getByRole('option',{name:b.family,exact:true}).click();
    await dialog.getByLabel('Search models').fill(b.name);
    await dialog.getByRole('checkbox',{name:b.name,exact:true}).check();
    await expect(dialog).toContainText('Specific model selections take priority over family filters.');
    await dialog.getByRole('button',{name:'Apply filters',exact:true}).click();
    await expect.poll(()=>new URL(page.url()).searchParams.getAll('modelIds')).toEqual([b.id]);
    await expect(page.locator('.community .post')).toHaveCount(1);
    await expect(page.locator('.community .post h2')).toContainText(b.name);
    await open();
    await dialog.getByLabel('Search models').fill(a.name);
    await dialog.getByRole('checkbox',{name:a.name,exact:true}).check();
    await dialog.getByText('Latest',{exact:true}).click();
    await dialog.getByRole('button',{name:'Apply filters',exact:true}).click();
    await expect(page.locator('.community .post')).toHaveCount(2);
    const selectedUrl=page.url();
    await open();
    for (const model of [a,b]) await dialog.getByRole('button',{name:'Remove '+model.name,exact:true}).click();
    await dialog.getByRole('button',{name:'Apply filters',exact:true}).click();
    await expect(page.locator('.community .post')).toHaveCount(3);
    await page.goBack();
    await expect(page).toHaveURL(selectedUrl);
    await expect(page.locator('.community .post')).toHaveCount(2);
    const first=page.locator('.community .post').first();
    await expect(first.locator('h2 a')).toHaveCount(0);
    await first.locator('.post-open').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.community .comments')).toBeVisible();
    const threadUrl=page.url();
    await page.locator('.community .post').getByRole('button',{name:'Like post',exact:true}).click();
    await expect(page).toHaveURL(threadUrl);
    expect(await page.locator('.owner-actions button').evaluateAll(elements=>elements.map(element=>element.getAttribute('aria-label')))).toEqual(['Mark solved','Edit post','Delete post']);
  } finally {
    for(const post of posts) await write(page,'DELETE','/api/community/posts/'+post.id);
    await write(page,'DELETE','/api/account',{password,confirmation:'DELETE'});
  }
});

test('saved composer drafts stay private to their original account in the same browser tab', async ({ page }) => {
  const owner = await register(page);
  await page.goto('/login');
  await login(page, owner.username);
  await page.goto('/community');
  await page.getByRole('button', { name: 'Create post', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const title = `Private draft ${owner.username}`;
  await dialog.getByLabel('Title', { exact: true }).fill(title);
  await dialog.getByLabel('Message', { exact: true }).fill('Only the original author may resume this draft.');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await write(page, 'POST', '/api/account/logout', {});
  const other = await register(page);
  await page.goto('/login');
  await login(page, other.username);
  await page.goto('/community');
  await page.getByRole('button', { name: 'Create post', exact: true }).click();
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue('');
  await expect(dialog.getByLabel('Message', { exact: true })).toHaveValue('');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await write(page, 'DELETE', '/api/account', { password, confirmation: 'DELETE' });
  await page.goto('/login');
  await login(page, owner.email);
  await page.goto('/community');
  await page.getByRole('button', { name: 'Create post', exact: true }).click();
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue(title);
  await expect(dialog.getByLabel('Message', { exact: true })).toHaveValue('Only the original author may resume this draft.');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await write(page, 'DELETE', '/api/account', { password, confirmation: 'DELETE' });
});

for (const width of [390, 768, 1440]) {
  test(`real community routes, keyboard dialog and workspace persistence at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const account = await register(page, true);
    await login(page, account.username);
    const catalog = await (await page.request.get('/api/catalog')).json();
    const model = catalog.releases[0];
    const posts: {id:string}[] = [];
    for (const type of ['question', 'discussion', 'review']) posts.push(await write(page, 'POST', '/api/community/posts', {
      type, title: `${account.username} ${type === 'question' ? 'Choosing a local model' : type === 'discussion' ? 'Experiences with everyday coding' : 'Local coding review'}`,
      body: 'A real community experience with practical context and a clear question for other model users.',
      modelId: type === 'review' ? model.id : null, overall: type === 'review' ? 8 : null,
    }));
    await write(page, 'POST', '/api/account/logout', {});
    try {
    await page.goto('/');
    await expect(page.locator('.new-catalog tbody tr').first()).toBeVisible();
    await page.locator('.new-catalog tbody tr').first().locator('atlas-favourite-button button').click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('atlas.workspace.v2') || '{}').favourites?.length)).toBe(1);
    const savedState = await page.evaluate(() => localStorage.getItem('atlas.workspace.v2'));
    await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Community', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Community navigation' }).getByRole('link', { name: 'Home', exact: true })).toHaveAttribute('aria-current', 'page');
    await page.getByLabel('Search posts').fill(account.username);
    await expect(page).toHaveURL(new RegExp('q='+account.username));
    await expect(page.locator('.community .post')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/community-${width}.png`, fullPage: true });
    await write(page, 'POST', '/api/account/login', {identifier:account.username,password});
    await page.reload();
    const newPost = page.getByRole('button', { name: /Create post/i });
    await expect(newPost).toBeEnabled();
    await newPost.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('listbox', { name: 'Post type', exact: true }).getByRole('option', { name: 'Model review', exact: true }).click();
    await dialog.getByLabel('Title', { exact: true }).fill('My experience with a local model');
    await dialog.getByLabel('Message', { exact: true }).fill('I tested coding tasks and want to share practical results with the community.');
    const modelInput = dialog.getByRole('combobox', { name: 'Model (required)', exact: true });
    await modelInput.fill(model.name);
    await page.getByRole('option', { name: model.name, exact: true }).click();
    await dialog.getByRole('listbox', { name: 'Overall', exact: true }).getByRole('option', { name: 'Overall 8', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();
    await expect(dialog.locator('mat-dialog-actions').getByRole('button')).toHaveText(['Close', 'Publish']);
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await dialog.locator('mat-dialog-content').evaluate(element => element.scrollTop = 0);
    await page.screenshot({ path: `test-results/community-dialog-${width}.png` });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(newPost).toBeFocused();
    await page.getByRole('button', { name: 'Favourites & Compare', exact: true }).click();
    const panel = page.locator('.global-comparison-panel');
    await expect(panel).toBeVisible();
    await expect(panel.locator('.saved-card')).toHaveCount(1);
    if (width < 1200) {
      await expect(page.locator('.app-page')).toHaveAttribute('inert', '');
      await page.keyboard.press('Escape');
    } else {
      const instance = await panel.elementHandle();
      await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Discover', exact: true }).click();
      expect(await instance!.evaluate(element => element === document.querySelector('.global-comparison-panel'))).toBe(true);
      await page.goBack();
      await expect(panel).toBeVisible();
    }
    expect(await page.evaluate(() => localStorage.getItem('atlas.workspace.v2'))).toEqual(savedState);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    } finally {
      await write(page, 'POST', '/api/account/login', { identifier: account.username, password });
      for (const post of posts) await write(page, 'DELETE', '/api/community/posts/' + post.id);
      await write(page, 'DELETE', '/api/account', { password, confirmation: 'DELETE' });
    }
  });
}


