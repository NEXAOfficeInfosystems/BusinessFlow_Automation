import type { Page } from '@playwright/test';
import { LoginPage } from '@pages/application/login.page';
import { SuiteDashboardPage } from '@pages/application/suite-dashboard.page';

/**
 * Registry of every page object bound to ONE browser page. Fixtures hand tests a single `app`,
 * so adding a page means touching only this class.
 */
export class AppPages {
  readonly login: LoginPage;
  readonly suiteDashboard: SuiteDashboardPage;

  constructor(public readonly page: Page) {
    this.login = new LoginPage(page);
    this.suiteDashboard = new SuiteDashboardPage(page);
  }
}
