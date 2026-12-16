import { Page, Locator } from '@playwright/test';
import { BasePage } from './Basepage';

export class DashboardPage extends BasePage {
    readonly crmApplication: Locator;

    constructor(page: Page) {
        super(page);
        this.crmApplication = page.locator('.umm-app-card').filter({ hasText: /^OIS CRM$/ });
    }

    /**
     * Clicks the OIS CRM application card and returns the new CRM tab.
     */
    async openCrmApplication(): Promise<Page> {
        const newPagePromise = this.page.context().waitForEvent('page');
        await this.crmApplication.click();

        const crmPage = await newPagePromise;
        await crmPage.waitForLoadState('domcontentloaded');
        return crmPage;
    }
}
