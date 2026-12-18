import { expect, type Locator, type Page } from '@playwright/test';

export type BusinessFlowMenu =
  'Dashboard' | 'Workflow' | 'Audit Logs' | 'Configuration' | 'Recycle Bin';

export type Theme = 'light' | 'dark';

/**
 * Left menu of Business Flow. When it is collapsed the buttons lose their text but keep the same
 * name as a tooltip, so these locators work in both states.
 */
export class SidebarComponent {
  readonly root: Locator;
  readonly logo: Locator;
  readonly versionBadge: Locator;
  readonly themeToggle: Locator;
  readonly collapseToggle: Locator;
  private readonly app: Locator;

  constructor(page: Page) {
    this.app = page.locator('app-root');
    this.root = page.locator('nav.side-nav');
    this.logo = this.root.getByAltText('OIS Business Flow');
    this.versionBadge = this.root.locator('.logo-version-badge');
    this.themeToggle = this.root.getByRole('button', { name: /(Dark|Light) Mode$/ });
    this.collapseToggle = this.root.getByRole('button', { name: /^(Collapse|Expand Menu)$/ });
  }

  menuButton(menu: BusinessFlowMenu): Locator {
    return this.root.getByRole('button', { name: menu, exact: true });
  }

  async openMenu(menu: BusinessFlowMenu): Promise<void> {
    await this.menuButton(menu).click();
    await expect(this.menuButton(menu)).toHaveClass(/\bactive\b/);
  }

  /** Switches to the theme; does nothing when it is already on. */
  async setTheme(theme: Theme): Promise<void> {
    const themeClass = new RegExp(`\\b${theme}-theme\\b`);
    if (!themeClass.test((await this.app.getAttribute('class')) ?? '')) {
      await this.themeToggle.click();
    }
    await expect(this.app).toHaveClass(themeClass);
  }

  async collapse(): Promise<void> {
    await this.setCollapsed(true);
  }

  async expand(): Promise<void> {
    await this.setCollapsed(false);
  }

  private async setCollapsed(collapsed: boolean): Promise<void> {
    // The tooltip names the action that is available, i.e. the opposite of the current state.
    const availableAction = collapsed ? 'Expand Menu' : 'Collapse Menu';
    if ((await this.collapseToggle.getAttribute('title')) !== availableAction) {
      await this.collapseToggle.click();
    }
    await expect(this.collapseToggle).toHaveAttribute('title', availableAction);
  }
}
