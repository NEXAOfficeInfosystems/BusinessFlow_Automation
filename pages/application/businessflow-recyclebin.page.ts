import { expect } from '@playwright/test';
import { RecycleBinRowComponent } from '@components/business-flow/recycle-bin-row.component';
import { BusinessFlowBasePage } from '@pages/base/businessflow-base.page';

/** Business Flow Recycle Bin: deleted workflows, which can be restored or deleted permanently. */
export class BusinessFlowRecycleBinPage extends BusinessFlowBasePage {
  protected readonly menu = 'Recycle Bin';
  protected readonly title = 'Recycle Bin';

  private readonly root = this.page.locator('app-recycle-bin');

  readonly heading = this.root.getByRole('heading', { name: /Recycle Bin/ });
  readonly refreshButton = this.root.getByRole('button', { name: 'Refresh' });
  readonly columnHeaders = this.root.locator('.list-header .header-col');
  readonly rows = this.root.locator('.recycle-row');

  /** The row of a deleted workflow, by its exact name. */
  row(name: string): RecycleBinRowComponent {
    return new RecycleBinRowComponent(
      this.rows.filter({
        has: this.page.locator('.wf-title-text').getByText(name, { exact: true }),
      }),
    );
  }

  /** Restores the workflow to the Canvas Designer and the Dashboard. */
  async restore(name: string): Promise<void> {
    const row = this.row(name);
    await row.restoreButton.click();
    await this.dialog.accept('Restore Workflow');
    await this.dialog.accept('Success');
    await expect(row.root).toBeHidden();
  }

  /** Deletes the workflow for good, with its nodes, connections and execution logs. */
  async deletePermanently(name: string): Promise<void> {
    const row = this.row(name);
    await row.deleteButton.click();
    await this.dialog.accept('Permanently Delete Workflow');
    await this.dialog.accept('Deleted');
    await expect(row.root).toBeHidden();
  }

  /**
   * Cleanup: deletes the workflow for good if it is in the Recycle Bin. The list loads after the
   * page opens, so the row is given `timeout` ms to appear.
   */
  async deletePermanentlyIfPresent(name: string, timeout = 10_000): Promise<void> {
    const inBin = await this.row(name)
      .root.waitFor({ timeout })
      .then(() => true)
      .catch(() => false);
    if (inBin) await this.deletePermanently(name);
  }
}
