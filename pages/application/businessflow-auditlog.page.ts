import { expect, type Download, type Locator } from '@playwright/test';
import { ExecutionCardComponent } from '@components/business-flow/execution-card.component';
import { ExecutionDetailComponent } from '@components/business-flow/execution-detail.component';
import { ENDPOINTS } from '@constants/index';
import { BusinessFlowBasePage } from '@pages/base/businessflow-base.page';
import { escapeRegExp } from '@utils/helpers';
import { settledTexts } from '@utils/wait';

/** A run as the list shows it. */
export interface RunSummary {
  /** The first 8 characters of the execution ID. */
  shortId: string;
  status: string;
  startDate: string;
}

/** Values of the "Run Status" filter, by their text. */
export type RunStatusFilter =
  'All Statuses' | 'Running' | 'Success' | 'Failed' | 'Waiting For Approval' | 'Queued';

/**
 * Business Flow Audit Logs ("Execution History"): the runs of all workflows, 10 per page, with
 * filters on the left and the details of the selected run on the right.
 */
export class BusinessFlowAuditLogPage extends BusinessFlowBasePage {
  protected readonly menu = 'Audit Logs';
  protected readonly title = 'Execution History';

  private readonly root = this.page.locator('app-history');

  readonly heading = this.root.getByRole('heading', { name: 'Execution History' });

  // Filters
  readonly workflowFilter = this.root.locator('#filter-workflow');
  readonly statusFilter = this.root.locator('#filter-status');
  readonly startDateInput = this.root.locator('#filter-start');
  readonly endDateInput = this.root.locator('#filter-end');
  readonly resetButton = this.root.getByTitle('Reset all filters');
  /** Downloads the filtered runs as a CSV file. */
  readonly exportButton = this.root.getByTitle('Export all filtered records to Excel (CSV)');

  // Runs
  readonly executionCards = this.root.locator('.execution-card');
  readonly emptyMessage = this.root.getByText('No executions found matching the criteria.');
  readonly previousPageButton = this.root
    .locator('.pagination-footer')
    .getByRole('button', { name: /Prev/ });
  readonly nextPageButton = this.root
    .locator('.pagination-footer')
    .getByRole('button', { name: /Next/ });
  /** "Page 1 of 5". */
  readonly pageInfo = this.root.locator('.pagination-footer .page-info');

  readonly detail = new ExecutionDetailComponent(this.page);

  /** An entry of the "Workflow Name" filter; options are not visible, so check their count. */
  workflowOption(name: string): Locator {
    return this.workflowFilter
      .locator('option')
      .filter({ hasText: new RegExp(`^\\s*${escapeRegExp(name)}\\s*$`) });
  }

  execution(index: number): ExecutionCardComponent {
    return new ExecutionCardComponent(this.executionCards.nth(index));
  }

  /** Waits until the first page of runs, or the "No executions" message, is shown. */
  async waitUntilLoaded(): Promise<void> {
    await expect(this.executionCards.first().or(this.emptyMessage)).toBeVisible();
    // The workflow list is loaded separately; "All Workflows" is always there.
    await expect(this.workflowFilter.locator('option').nth(1)).toBeAttached();
  }

  async filterByWorkflow(name: string): Promise<void> {
    await this.reload(() =>
      this.workflowFilter.selectOption({ label: name }).then(() => undefined),
    );
  }

  async filterByStatus(status: RunStatusFilter): Promise<void> {
    await this.reload(() =>
      this.statusFilter.selectOption({ label: status }).then(() => undefined),
    );
  }

  /** Dates as yyyy-mm-dd; leave one out to keep it open-ended. */
  async filterByDates(start?: string, end?: string): Promise<void> {
    if (start !== undefined) await this.reload(() => this.startDateInput.fill(start));
    if (end !== undefined) await this.reload(() => this.endDateInput.fill(end));
  }

  async resetFilters(): Promise<void> {
    await this.reload(() => this.resetButton.click());
    await expect(this.workflowFilter).toHaveValue('');
    await expect(this.statusFilter).toHaveValue('');
  }

  async nextPage(): Promise<void> {
    await this.reload(() => this.nextPageButton.click());
  }

  async previousPage(): Promise<void> {
    await this.reload(() => this.previousPageButton.click());
  }

  /** Shows the details of a run on the right. */
  async openExecution(index: number): Promise<ExecutionDetailComponent> {
    const card = this.execution(index);
    await card.root.click();
    await expect(card.root).toHaveClass(/\bactive\b/);
    await expect(this.detail.executionId).toBeVisible();
    return this.detail;
  }

  /**
   * The runs of a workflow in the first `maxPages` pages of the list as it is filtered now. Use it
   * for a deleted workflow, which can no longer be picked in the filter.
   */
  async findRuns(workflowName: string, maxPages = 10): Promise<RunSummary[]> {
    const found: RunSummary[] = [];
    for (let pageNumber = 1; pageNumber <= maxPages; pageNumber++) {
      const cards = this.executionCards.filter({
        has: this.page.locator('.workflow-title').getByText(workflowName, { exact: true }),
      });
      for (const card of await cards.all()) {
        const summary = new ExecutionCardComponent(card);
        found.push({
          shortId: (await summary.shortId.innerText()).replace(/^ID:\s*|\.+$/g, ''),
          status: (await summary.status.innerText()).trim(),
          startDate: (await summary.startDate.innerText()).trim(),
        });
      }
      if (!(await this.nextPageButton.isEnabled())) break;
      await this.nextPage();
    }
    return found;
  }

  /** The card of a run, by its execution ID (the list shows its first 8 characters). */
  executionById(executionId: string): ExecutionCardComponent {
    return new ExecutionCardComponent(
      this.executionCards.filter({ hasText: `ID: ${executionId.slice(0, 8)}` }),
    );
  }

  /** Opens a run by its execution ID and returns the names of the nodes in its timeline. */
  async openRun(executionId: string): Promise<string[]> {
    const card = this.executionById(executionId);
    await card.root.click();
    await expect(card.root).toHaveClass(/\bactive\b/);
    await expect(this.detail.executionId).toHaveText(executionId);
    await expect(this.detail.timelineNodes.first()).toBeVisible();
    // The timeline can still be filling in when its first step shows: read it once it is complete.
    return settledTexts(this.detail.timelineNodes.locator('.node-name'), {
      what: 'The run timeline',
    });
  }

  /**
   * Waits until the run shows `status` (e.g. /success/i) in the list filtered by `workflowName`.
   * The list does not refresh by itself, and choosing the workflow that is already selected does
   * not load it again, so each try reloads the page and applies the filter from scratch. Leaves
   * the list filtered by `workflowName`.
   */
  async waitForRunStatus(
    workflowName: string,
    executionId: string,
    status: string | RegExp,
    timeout = 120_000,
  ): Promise<void> {
    const card = this.executionById(executionId);
    await expect(async () => {
      await this.page.reload();
      await this.openFromMenu();
      await this.waitUntilLoaded();
      await this.filterByWorkflow(workflowName);
      await expect(card.status).toHaveText(status, { timeout: 5_000 });
    }).toPass({ intervals: [2_000, 5_000, 10_000], timeout });
  }

  async export(): Promise<Download> {
    const download = this.page.waitForEvent('download');
    await this.exportButton.click();
    return download;
  }

  /** Runs `action`, which changes the filters or the page, and waits for the new list. */
  private async reload(action: () => Promise<void>): Promise<void> {
    const response = this.page.waitForResponse((candidate) =>
      candidate.url().includes(ENDPOINTS.workflow.executionHistory),
    );
    await action();
    expect((await response).ok(), 'The runs are loaded').toBe(true);
    await expect(this.executionCards.first().or(this.emptyMessage)).toBeVisible();
  }
}
