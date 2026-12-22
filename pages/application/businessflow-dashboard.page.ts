import { expect, type Locator, type Response } from '@playwright/test';
import { ExecutionQueueComponent } from '@components/business-flow/execution-queue.component';
import { WorkflowCardComponent } from '@components/business-flow/workflow-card.component';
import { ENDPOINTS } from '@constants/index';
import { BusinessFlowBasePage } from '@pages/base/businessflow-base.page';

export type WorkflowFilter = 'All' | 'Running' | 'Active' | 'Inactive';
export type SummaryCard = 'Running Now' | 'Active' | 'Total' | 'Inactive';

/** The dashboard API can take more than 15 seconds on QA. */
const LOAD_TIMEOUT = 45_000;

/** The filter that each counter at the top switches on. */
const SUMMARY_CARD_FILTER: Record<SummaryCard, WorkflowFilter> = {
  'Running Now': 'Running',
  Active: 'Active',
  Total: 'All',
  Inactive: 'Inactive',
};

/** Business Flow dashboard: workflow counters, search, filters and one card per workflow. */
export class BusinessFlowDashboardPage extends BusinessFlowBasePage {
  protected readonly menu = 'Dashboard';
  protected readonly title = 'Dashboard';

  readonly heading = this.page.getByRole('heading', { name: 'Workflow Overview' });
  readonly searchInput = this.page.getByPlaceholder('Search workflows...');
  readonly refreshButton = this.page.locator('.btn-refresh');
  readonly importButton = this.page.getByRole('button', { name: 'Import Flow' });

  readonly workflowGrid = this.page.locator('.workflow-grid');
  readonly workflowCards = this.workflowGrid.locator('.workflow-card');
  readonly emptyState = this.workflowGrid.locator('.empty-state');
  readonly queue = new ExecutionQueueComponent(this.page);

  /** A counter at the top; clicking it filters the list. */
  summaryCard(name: SummaryCard): Locator {
    return this.page
      .locator('.summary-card')
      .filter({ has: this.page.getByText(name, { exact: true }) });
  }

  filterTab(filter: WorkflowFilter): Locator {
    return this.page.locator('.filter-tabs').getByRole('button', { name: filter, exact: true });
  }

  /** The card of a workflow, by its exact name. */
  workflow(name: string): WorkflowCardComponent {
    const heading = this.page.getByRole('heading', { name, exact: true });
    return new WorkflowCardComponent(this.page, this.workflowCards.filter({ has: heading }));
  }

  /**
   * Waits until the list is shown. A failed API call also ends here, as an empty list without any
   * error message; use refresh() to check the API status.
   */
  async waitUntilLoaded(): Promise<void> {
    await expect(this.workflowGrid).toBeVisible({ timeout: LOAD_TIMEOUT });
  }

  async summaryCount(name: SummaryCard): Promise<number> {
    return Number(await this.summaryCard(name).locator('.card-num').innerText());
  }

  async search(text: string): Promise<void> {
    await this.searchInput.fill(text);
  }

  async clearSearch(): Promise<void> {
    await this.searchInput.clear();
  }

  async filterBy(filter: WorkflowFilter): Promise<void> {
    await this.filterTab(filter).click();
    await this.expectFilterActive(filter);
  }

  /** Filters the list by clicking a counter ("Total" shows all workflows). */
  async filterBySummaryCard(name: SummaryCard): Promise<void> {
    await this.summaryCard(name).click();
    await this.expectFilterActive(SUMMARY_CARD_FILTER[name]);
  }

  /** Reloads the list and returns the API response, so a test can check its status. */
  async refresh(): Promise<Response> {
    const responsePromise = this.page.waitForResponse(
      (response) => response.url().includes(ENDPOINTS.workflow.dashboard),
      { timeout: LOAD_TIMEOUT },
    );
    await this.refreshButton.click();
    const response = await responsePromise;
    await this.waitUntilLoaded();
    return response;
  }

  async openQueue(workflowName: string): Promise<ExecutionQueueComponent> {
    await this.workflow(workflowName).queueButton.click();
    await expect(this.queue.workflowName).toHaveText(workflowName);
    await expect(this.queue.loadingIndicator).toBeHidden();
    return this.queue;
  }

  /** Picks a file in the Import Flow file chooser. The dialogs that follow are left open. */
  async chooseImportFile(filePath: string): Promise<void> {
    const fileChooser = this.page.waitForEvent('filechooser');
    await this.importButton.click();
    await (await fileChooser).setFiles(filePath);
  }

  /**
   * Imports an exported JSON file as a new workflow, even when the workflow already exists.
   * The application then opens it in the Canvas Designer.
   */
  async importAsNewWorkflow(filePath: string, name: string): Promise<void> {
    await this.chooseImportFile(filePath);
    // The "Update Existing" question is asked only when the workflow already exists.
    // Decide by the title, which has been waited for, not by whether the prompt has rendered yet.
    await this.dialog.expectOpen(/^(Update Existing Workflow\?|Import Workflow)$/);
    const title = (await this.dialog.title.innerText()).trim();
    if (title === 'Update Existing Workflow?') {
      await this.dialog.dismiss('Update Existing Workflow?');
    }
    await this.dialog.accept('Import Workflow', name);
    await this.dialog.accept('Success');
  }

  /**
   * Imports an exported JSON file over the workflow it came from, keeping its ID and webhook URL.
   * The application then opens it in the Canvas Designer.
   */
  async importOverExistingWorkflow(filePath: string): Promise<void> {
    await this.chooseImportFile(filePath);
    await this.dialog.accept('Update Existing Workflow?');
    await this.dialog.accept('Success');
  }

  private async expectFilterActive(filter: WorkflowFilter): Promise<void> {
    await expect(this.filterTab(filter)).toHaveClass(/\bactive\b/);
  }
}
