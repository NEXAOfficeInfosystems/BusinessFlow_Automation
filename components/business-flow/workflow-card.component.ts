import { expect, type Download, type Locator, type Page } from '@playwright/test';
import { DialogComponent } from '@components/business-flow/dialog.component';

export interface WorkflowStats {
  runs: number;
  success: number;
  failed: number;
  /** 0 when the card does not show the "Queued" counter. */
  queued: number;
}

/** One workflow on the Business Flow dashboard. */
export class WorkflowCardComponent {
  readonly name: Locator;
  readonly description: Locator;
  /** Running, Healthy, Last Failed, Idle or Inactive. */
  readonly statusLabel: Locator;
  readonly activeBadge: Locator;
  readonly inactiveBadge: Locator;
  readonly successRate: Locator;
  /** Shown only after the first run; before that the card says "Never executed". */
  readonly lastRunDate: Locator;
  readonly lastRunStatus: Locator;
  readonly neverExecutedText: Locator;

  readonly openButton: Locator;
  readonly exportButton: Locator;
  readonly queueButton: Locator;
  /** Shown only while the workflow is running. */
  readonly powerOffButton: Locator;
  /** Shown on inactive workflows. Like Deactivate, it is disabled while the workflow runs. */
  readonly activateButton: Locator;
  /** Shown on active workflows. */
  readonly deactivateButton: Locator;

  private readonly dialog: DialogComponent;

  constructor(
    private readonly page: Page,
    readonly root: Locator,
  ) {
    this.dialog = new DialogComponent(page);
    this.name = root.locator('.wf-name');
    this.description = root.locator('.wf-desc');
    this.statusLabel = root.locator('.ribbon-label');
    this.activeBadge = root.locator('.active-badge');
    this.inactiveBadge = root.locator('.inactive-badge');
    this.successRate = root.locator('.rate-pct');
    this.lastRunDate = root.locator('.last-run-val');
    this.lastRunStatus = root.locator('.last-status-chip');
    this.neverExecutedText = root.getByText('Never executed');

    this.openButton = root.getByRole('button', { name: 'Open' });
    this.exportButton = root.getByRole('button', { name: 'Export' });
    this.queueButton = root.getByRole('button', { name: 'Queue' });
    this.powerOffButton = root.getByRole('button', { name: 'Power Off' });
    this.activateButton = root.getByRole('button', { name: /\bActivate$/ });
    this.deactivateButton = root.getByRole('button', { name: /\bDeactivate$/ });
  }

  statValue(label: '7-day runs' | 'Success' | 'Failed' | 'Queued'): Locator {
    return this.root.locator('.stat-pill').filter({ hasText: label }).locator('.stat-val');
  }

  async readStats(): Promise<WorkflowStats> {
    const queued = this.statValue('Queued');
    // The stats load after the card: read them (and whether "Queued" is shown) once they are numbers.
    await expect(this.statValue('7-day runs')).toHaveText(/^\s*\d+\s*$/);
    return {
      runs: Number(await this.statValue('7-day runs').innerText()),
      success: Number(await this.statValue('Success').innerText()),
      failed: Number(await this.statValue('Failed').innerText()),
      queued: (await queued.isVisible()) ? Number(await queued.innerText()) : 0,
    };
  }

  /** Opens the workflow in the Canvas Designer. */
  async open(): Promise<void> {
    await this.openButton.click();
  }

  /** Same result as open(), through the workflow name. */
  async openByName(): Promise<void> {
    await this.name.click();
  }

  /** Exports the workflow and returns the downloaded JSON file. */
  async export(): Promise<Download> {
    const download = this.page.waitForEvent('download');
    await this.exportButton.click();
    return download;
  }

  /** Activates the workflow and confirms. */
  async activate(): Promise<void> {
    await this.activateButton.click();
    await this.dialog.accept('Activate Workflow');
  }

  /** Deactivates the workflow and confirms. */
  async deactivate(): Promise<void> {
    await this.deactivateButton.click();
    await this.dialog.accept('Deactivate Workflow');
  }

  /** Stops the running execution, confirms, and closes the "Stopped" message. */
  async powerOff(): Promise<void> {
    await this.powerOffButton.click();
    await this.dialog.accept('Cancel Execution');
    await this.dialog.accept('Stopped');
  }
}
