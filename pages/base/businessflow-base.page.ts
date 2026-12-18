import { expect } from '@playwright/test';
import { AppHeaderComponent } from '@components/business-flow/app-header.component';
import { DialogComponent } from '@components/business-flow/dialog.component';
import {
  SidebarComponent,
  type BusinessFlowMenu,
} from '@components/business-flow/sidebar.component';
import { ROUTES } from '@constants/index';
import { BasePage } from '@pages/base/base.page';

/**
 * Base for the Business Flow pages. They all share ONE URL and are switched with the left menu,
 * so a page is recognised by its title, not by its route.
 */
export abstract class BusinessFlowBasePage extends BasePage {
  protected readonly path = ROUTES.businessFlow;
  /** Menu entry that opens the page. */
  protected abstract readonly menu: BusinessFlowMenu;
  /** Title in the top bar; it can differ from the menu name. */
  protected abstract readonly title: string;

  readonly sidebar = new SidebarComponent(this.page);
  readonly header = new AppHeaderComponent(this.page);
  readonly dialog = new DialogComponent(this.page);

  /** Opens the page from the left menu. */
  async openFromMenu(): Promise<void> {
    await this.sidebar.openMenu(this.menu);
    await this.expectToBeOpen();
  }

  override async expectToBeOpen(timeout?: number): Promise<void> {
    await super.expectToBeOpen(timeout);
    await expect(this.header.pageTitle).toHaveText(this.title, { timeout });
  }
}
