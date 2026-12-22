import { expect, type Locator, type Page } from '@playwright/test';
import { DialogComponent } from '@components/business-flow/dialog.component';

/** Top bar of Business Flow: the page title and the profile menu (company switch, logout). */
export class AppHeaderComponent {
  readonly pageTitle: Locator;
  readonly profileTrigger: Locator;
  readonly userName: Locator;
  readonly companyName: Locator;
  readonly profileMenu: Locator;
  readonly companyOptions: Locator;
  readonly logoutButton: Locator;
  private readonly dialog: DialogComponent;

  constructor(private readonly page: Page) {
    this.dialog = new DialogComponent(page);
    const root = page.locator('header.app-header-bar');
    this.pageTitle = root.locator('.active-tab-title');
    this.profileTrigger = root.locator('.profile-trigger');
    this.userName = root.locator('.user-name-text');
    this.companyName = root.locator('.user-company-text');
    this.profileMenu = root.locator('.dropdown-menu-list');
    this.companyOptions = this.profileMenu.locator('.company-item');
    this.logoutButton = this.profileMenu.getByRole('button', { name: 'Logout' });
  }

  companyOption(name: string): Locator {
    return this.companyOptions.filter({ has: this.page.getByText(name, { exact: true }) });
  }

  async openProfileMenu(): Promise<void> {
    // The menu is a toggle: check whether it is open only once the header is ready.
    await expect(this.profileTrigger).toBeVisible();
    if (!(await this.profileMenu.isVisible())) await this.profileTrigger.click();
    await expect(this.profileMenu).toBeVisible();
  }

  /** Selects a company. The application reloads the page, and this waits for that reload. */
  async switchCompany(name: string): Promise<void> {
    await this.openProfileMenu();
    const reloaded = this.page.waitForEvent('load');
    await this.companyOption(name).click();
    await reloaded;
    await expect(this.companyName).toHaveText(name);
  }

  /** Logs out and answers "Yes" to "Are you sure you want to logout?". */
  async logout(): Promise<void> {
    await this.openProfileMenu();
    await this.logoutButton.click();
    await this.dialog.accept('Logout');
  }
}
