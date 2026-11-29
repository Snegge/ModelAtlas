import { expect, test } from "vitest";
import { accountReturnUrl } from "../src/app/accounts/account-navigation";

test("login preserves a local draft route including query and fragment", () => {
  const target = "/models/test?compose=guest.test#model-reviews";
  expect(accountReturnUrl(target)).toBe(target);
});

test.each([
  null,
  "https://example.com",
  "//example.com",
  "/\\example.com",
  "/\n/example.com",
  "javascript:alert(1)",
  "/login?returnUrl=/account",
  "/register",
])("login rejects unsafe return URL %s", (target) => {
  expect(accountReturnUrl(target)).toBe("/");
});
