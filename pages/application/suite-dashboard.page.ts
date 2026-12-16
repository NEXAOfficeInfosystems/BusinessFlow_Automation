import type { Locator, Page } from '@playwright/test';
import { HeaderComponent } from '@components/header/header.component';
import { ROUTES } from '@constants/index';
import { BasePage } from '@pages/base/base.page';

/** OIS Suite dashboard: the launcher shown after login, with one card per application. */
export class SuiteDashboardPage extends BasePage {
  protected readonly path = ROUTES.suiteDashboard;

  readonly header = new HeaderComponent(this.page);
  readonly businessFlowCard = this.appCard(/Business\s*Flow/i);

  appCard(name: string | RegExp): Locator {
    return this.page.locator('.umm-app-card').filter({ hasText: name });
  }

  /** Applications open in a new tab: clicks the Business Flow card and returns that tab. */
  async openBusinessFlow(): Promise<Page> {
    const newTabPromise = this.page.context().waitForEvent('page');
    await this.businessFlowCard.click();
    const newTab = await newTabPromise;
    await newTab.waitForLoadState('domcontentloaded');
    return newTab;
  }
}
