import test, { expect } from '@playwright/test';
import { LoginPage } from '../pages/Loginpage';
import { testData } from '../Config/env/env.config';
import {
    bypassCaptcha,
    bypassCloudflareTurnstile,
    expectCloudflareTurnstileSuccess,
} from '../support/helpers';
import { takeScreenshot } from '../utils/screenshot';
import { SuiteDashboardPage } from '../pages/SuiteDashboardPage';

/**
 * Login flow:
 *  - enter username + password
 *  - skip Captcha verification
 *  - click Continue
 *  - open OIS Business Flow app from the dashboard
 */

test('Open OIS Business Flow from the OIS Suite dashboard', async ({ page }) => {
    await bypassCaptcha(page);
    await bypassCloudflareTurnstile(page);

    const loginPage = new LoginPage(page);
    await page.goto(testData.url, { waitUntil: 'domcontentloaded' });
    await expect(loginPage.username).toBeVisible({ timeout: 15_000 });
    await loginPage.login(testData.email, testData.password);

    await expect(page).toHaveURL(/\/OISSSO\/dashboard/, { timeout: 30_000 });
    const suiteDashboard = new SuiteDashboardPage(page);
    await suiteDashboard.gotoDashboard();

    const businessFlowCard = page.locator('.umm-app-card').filter({
        hasText: /Business\s*Flow/i,
    });
    await expect(businessFlowCard).toBeVisible({ timeout: 15_000 });

    const businessFlowPagePromise = page.context().waitForEvent('page');
    await businessFlowCard.click();
    const businessFlowPage = await businessFlowPagePromise;
    await businessFlowPage.waitForLoadState('domcontentloaded');
    await expect(businessFlowPage).toHaveURL(/https?:\/\//);
    await expect(businessFlowPage.locator('body')).toBeVisible();
});
