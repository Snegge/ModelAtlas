import { expect, test } from 'vitest';
import { comparisonPanelExcluded } from '../src/app/workspace/panel-routes';

test.each(['favourites', 'account', 'login', 'register', 'verify', 'forgot', 'reset', 'moderation'])('hides comparison on /%s, including query and fragment links', route => {
  for (const suffix of ['', '?returnUrl=%2Fcommunity', '#settings', '/']) {
    expect(comparisonPanelExcluded(`/${route}${suffix}`)).toBe(true);
  }
});

test.each(['/', '/discover', '/models/account', '/community', '/notifications', '/login-help', '/accounting', '/community?login=true'])('keeps comparison available on %s', url => {
  expect(comparisonPanelExcluded(url)).toBe(false);
});
