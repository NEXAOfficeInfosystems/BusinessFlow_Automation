import { expect, type Locator, type Page } from '@playwright/test';
import { DialogComponent } from '@components/business-flow/dialog.component';
import { ExecutionHistoryComponent } from '@components/business-flow/execution-history.component';
import { DataTable } from '@components/common/data-table.component';

export type QueueStatus = 'Running' | 'Queued' | 'Failed' | 'Success' | 'Cancelled';

/** "Execution Queue" side panel, opened with the Queue button of a workflow card. */
export class ExecutionQueueComponent {
  readonly root: Locator;
  readonly workflowName: Locator;
  readonly table: DataTable;
  readonly emptyMessage: Locator;
  readonly loadingIndicator: Locator;

  readonly refreshButton: Locator;
  /** The x at the top right. */
  readonly closeIcon: Locator;
  /** The Close button in the footer. */
  readonly closeButton: Locator;
  /** Shown only when there are failed executions. */
  readonly retryAllFailedButton: Locator;
  /** Shown only when there are cancelled executions. */
  readonly resumeCancelledButton: Locator;

  readonly selectAllCheckbox: Locator;
  // The next six are shown only while something is selected. The first two also disappear once
  // enough executions are selected, so tick one row before using them.
  readonly selectAllFailedButton: Locator;
  readonly selectVisibleButton: Locator;
  readonly selectedCount: Locator;
  readonly retrySelectedButton: Locator;
  readonly footerRetrySelectedButton: Locator;
  readonly clearSelectionButton: Locator;
  // The next two are shown only while a batch retry is in progress.
  readonly batchProgress: Locator;
  readonly stopBatchRetryButton: Locator;

  private readonly dialog: DialogComponent;

  constructor(private readonly page: Page) {
    this.dialog = new DialogComponent(page);
    this.root = page.locator('.queue-overlay-panel');
    this.workflowName = this.root.locator('.qp-subtitle');
    this.table = new DataTable(this.root.locator('.qp-table'));
    this.emptyMessage = this.root.locator('.qp-empty');
    this.loadingIndicator = this.root.locator('.qp-loading');

    this.refreshButton = this.root.getByTitle('Refresh queue');
    this.closeIcon = this.root.getByTitle('Close', { exact: true });
    this.closeButton = this.root.locator('.btn-close-panel');
    this.retryAllFailedButton = this.root.getByTitle('Retry all failed executions');
    this.resumeCancelledButton = this.root.getByTitle('Resume all cancelled executions');

    this.selectAllCheckbox = this.root.getByTitle('Select / deselect all visible');
    this.selectAllFailedButton = this.root.getByRole('button', { name: 'Select All Failed' });
    this.selectVisibleButton = this.root.getByRole('button', { name: 'Select Visible' });
    this.selectedCount = this.root.locator('.batch-count-badge strong');
    this.retrySelectedButton = this.root.locator('.btn-batch-retry');
    this.footerRetrySelectedButton = this.root.locator('.btn-qp-footer-retry');
    this.clearSelectionButton = this.root.getByTitle('Deselect all', { exact: true });
    this.batchProgress = this.root.locator('.qp-batch-progress');
    this.stopBatchRetryButton = this.root.getByTitle('Stop remaining retries');
  }

  statusChip(status: QueueStatus): Locator {
    return this.root.locator(`.qp-chip.chip-${status.toLowerCase()}`);
  }

  /** The row of an execution, by its full ID (the table shows only the first 8 characters). */
  row(executionId: string): Locator {
    return this.table.rows.filter({ has: this.page.getByTitle(executionId, { exact: true }) });
  }

  rowCheckbox(executionId: string): Locator {
    return this.row(executionId).getByRole('checkbox');
  }

  rowStatus(executionId: string): Locator {
    return this.row(executionId).locator('.exec-status-badge');
  }

  copyIdButton(executionId: string): Locator {
    return this.row(executionId).locator('.btn-copy-id');
  }

  historyButton(executionId: string): Locator {
    return this.row(executionId).getByRole('button', { name: 'History' });
  }

  /** Available for failed, cancelled and successful executions. */
  rerunButton(executionId: string): Locator {
    return this.row(executionId).getByRole('button', { name: 'Re-run' });
  }

  /** Available for running and queued executions, and those waiting for approval. */
  cancelButton(executionId: string): Locator {
    return this.row(executionId).getByRole('button', { name: 'Cancel' });
  }

  async countOf(status: QueueStatus): Promise<number> {
    return Number(await this.statusChip(status).locator('strong').innerText());
  }

  async filterBy(status: QueueStatus): Promise<void> {
    const chip = this.statusChip(status);
    const active = /\bactive\b/;
    // Read the chip's state only once the queue has loaded, or it could still change.
    await expect(this.loadingIndicator).toBeHidden();
    await expect(chip).toBeVisible();
    if (!active.test((await chip.getAttribute('class')) ?? '')) await chip.click();
    await expect(chip).toHaveClass(active);
  }

  /** Shows all statuses again: clicking the active chip switches it off. */
  async clearFilter(): Promise<void> {
    const activeChip = this.root.locator('.qp-chip.active');
    await expect(this.loadingIndicator).toBeHidden();
    await expect(this.root.locator('.qp-chip').first()).toBeVisible();
    if (await activeChip.isVisible()) await activeChip.click();
    await expect(activeChip).toBeHidden();
  }

  /** Reloads the executions and waits for the API to answer. */
  async refresh(): Promise<void> {
    const response = this.page.waitForResponse(/\/workflow\/executions\?workflowId=/i);
    await this.refreshButton.click();
    await response;
    await expect(this.loadingIndicator).toBeHidden();
  }

  async openHistory(executionId: string): Promise<ExecutionHistoryComponent> {
    await this.historyButton(executionId).click();
    const history = new ExecutionHistoryComponent(this.page);
    await history.waitUntilLoaded();
    return history;
  }

  /** Re-runs one execution. The workflow must be active. */
  async rerun(executionId: string): Promise<void> {
    await this.rerunButton(executionId).click();
    await this.dialog.accept('Retry Execution');
    await this.dialog.accept('Retry');
  }

  async cancel(executionId: string): Promise<void> {
    await this.cancelButton(executionId).click();
    await this.dialog.accept('Cancel Execution');
  }

  /** Retries every failed execution and returns the result message. The workflow must be active. */
  async retryAllFailed(): Promise<string> {
    await this.retryAllFailedButton.click();
    return this.confirmBatchRetry();
  }

  /** Retries the given executions and returns the result message. The workflow must be active. */
  async retrySelected(executionIds: string[]): Promise<string> {
    for (const id of executionIds) await this.rowCheckbox(id).check();
    await this.retrySelectedButton.click();
    return this.confirmBatchRetry();
  }

  /** Requeues every cancelled execution and returns the result message. */
  async resumeCancelled(): Promise<string> {
    await this.resumeCancelledButton.click();
    await this.dialog.accept('Resume Cancelled Executions');
    return this.dialog.accept('Queue Resumed');
  }

  async close(): Promise<void> {
    await this.closeButton.click();
    await expect(this.root).toBeHidden();
  }

  private async confirmBatchRetry(): Promise<string> {
    await this.dialog.accept(/^Retry \d+ Executions$/);
    return this.dialog.accept(/^(Retry Complete|Retry Finished|Stopped)$/);
  }
}
