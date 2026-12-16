import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './Basepage';
import { waitForAppReady } from '../support/helpers';

export interface SuiteProfile {
  name: string;
  role: string;
}

/**
 * Page object for the OIS Suite (SSO) dashboard / launcher.
 * Used to read the logged-in user's profile details and launch apps.
 */
export class SuiteDashboardPage extends BasePage {
  readonly profileBox: Locator;
  readonly profileDropdown: Locator;
  readonly profileName: Locator;
  readonly profileRole: Locator;
  readonly crmApplication: Locator;

  constructor(page: Page) {
    super(page);
    this.profileBox = page.locator('.umm-profile-box');
    this.profileDropdown = page.locator('.umm-profile-dropdown');
    this.profileName = page.locator('.umm-dropdown-name');
    this.profileRole = page.locator('.umm-dropdown-role');
    this.crmApplication = page
      .locator('.umm-app-card')
      .filter({ hasText: /^OIS CRM$/ });
  }

  async gotoDashboard(): Promise<void> {
    await expect(this.page).toHaveURL(/\/OISSSO\/dashboard/, { timeout: 15000 });
  }

  /**
   * Opens the top-right profile panel and returns the visible name/role.
   */
  async openProfilePanel(): Promise<SuiteProfile> {
    await this.profileBox.click();
    await expect(this.profileDropdown).toBeVisible({ timeout: 5000 });
    const name = (await this.profileName.innerText()).trim();
    const role = (await this.profileRole.innerText()).trim();
    return { name, role };
  }

  /**
   * Clicks the OIS CRM application card and returns the new CRM tab.
   *
   * The CRM app occasionally renders a transient "Access Restricted" overlay
   * and persists that state in sessionStorage. Clearing the flag and reloading
   * recovers the session, so retry until the dashboard shell is ready.
   */
  async openCrmApplication(): Promise<Page> {
    const newPagePromise = this.page.context().waitForEvent('page');
    await this.crmApplication.click();

    const crmPage = await newPagePromise;
    await crmPage.waitForLoadState('domcontentloaded');

    await waitForAppReady(crmPage, crmPage.locator('.breadcrumb-container, .nav-group').first());
    return crmPage;
  }
}
