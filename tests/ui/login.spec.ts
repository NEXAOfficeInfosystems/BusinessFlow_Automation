import { test, expect } from '@fixtures/base.fixture';
import { getCredentials } from '@utils/config';

test.describe('Login', () => {
  test(
    'Open OIS Business Flow from the OIS Suite dashboard',
    { tag: ['@smoke', '@regression'] },
    async ({ app }) => {
      await app.login.goto();
      await expect(app.login.usernameInput).toBeVisible({ timeout: 15_000 });
      await app.login.signIn(getCredentials('user'));

      await app.suiteDashboard.expectToBeOpen(30_000);
      await expect(app.suiteDashboard.businessFlowCard).toBeVisible({ timeout: 15_000 });

      const businessFlow = await app.suiteDashboard.openBusinessFlow();
      await expect(businessFlow).toHaveURL(/https?:\/\//);
      await expect(businessFlow.locator('body')).toBeVisible();
    },
  );
});
