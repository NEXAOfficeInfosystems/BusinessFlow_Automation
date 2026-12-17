import { test as base, type APIRequestContext, type Page } from '@playwright/test';
import { createApiContext } from '@api/clients/index';
import { AppPages } from '@pages/app-pages';
import { stubCaptcha } from '@utils/captcha-stubs';
import { getCredentials } from '@utils/config';

/** The suite dashboard can take a while to appear after login. */
const LOGIN_TIMEOUT = 30_000;

interface TestFixtures {
  /** Page objects, not signed in, with the login captcha stubbed. Use for login tests. */
  app: AppPages;
  /** Page objects, signed in and on the OIS Suite dashboard. */
  signedInApp: AppPages;
  /** The Business Flow tab, opened from the suite dashboard by a signed-in user. */
  businessFlowPage: Page;
  /** API request context without authentication; pass it to a client from api/clients. */
  anonApiContext: APIRequestContext;
}

/** Every spec imports `test` and `expect` from this file. */
export const test = base.extend<TestFixtures>({
  app: async ({ page }, use) => {
    await stubCaptcha(page);
    await use(new AppPages(page));
  },

  signedInApp: async ({ app }, use) => {
    await app.login.goto();
    await app.login.signIn(getCredentials('user'));
    await app.suiteDashboard.expectToBeOpen(LOGIN_TIMEOUT);
    await use(app);
  },

  businessFlowPage: async ({ signedInApp }, use) => {
    await use(await signedInApp.suiteDashboard.openBusinessFlow());
  },

  anonApiContext: async ({ playwright }, use) => {
    const context = await createApiContext(playwright);
    await use(context);
    await context.dispose();
  },
});

export { expect } from '@playwright/test';
