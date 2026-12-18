import { expect, type Locator, type Page } from '@playwright/test';

export type HistoryTab = 'Step Executions' | 'Audit Logs' | 'Input Variables Context';

/** "Transaction Audit History" window of one execution, opened from the execution queue. */
export class ExecutionHistoryComponent {
  readonly root: Locator;
  readonly executionId: Locator;
  readonly copyIdButton: Locator;
  readonly status: Locator;
  /** The x at the top right. */
  readonly closeIcon: Locator;
  readonly closeButton: Locator;
  readonly steps: Locator;
  readonly logLines: Locator;
  readonly variables: Locator;
  readonly emptyMessage: Locator;
  private readonly loadingIndicator: Locator;

  constructor(private readonly page: Page) {
    this.root = page.locator('.txn-history-modal');
    this.executionId = this.root.locator('.thm-subtitle > span');
    this.copyIdButton = this.root.locator('.btn-copy-id-sm');
    this.status = this.root.locator('.thm-header .exec-status-badge');
    this.closeIcon = this.root.getByTitle('Close', { exact: true });
    this.closeButton = this.root.getByRole('button', { name: 'Close History' });
    this.steps = this.root.locator('.thm-step-card');
    this.logLines = this.root.locator('.thm-log-line');
    this.variables = this.root.locator('.thm-tab-content pre');
    this.emptyMessage = this.root.locator('.thm-empty');
    this.loadingIndicator = this.root.locator('.thm-loading');
  }

  tab(name: HistoryTab): Locator {
    return this.root.locator('.thm-tab-btn').filter({ hasText: name });
  }

  step(nodeName: string): Locator {
    return this.steps.filter({ has: this.page.getByText(nodeName, { exact: true }) });
  }

  async waitUntilLoaded(): Promise<void> {
    await expect(this.root).toBeVisible();
    await expect(this.loadingIndicator).toBeHidden();
  }

  async openTab(name: HistoryTab): Promise<void> {
    await this.tab(name).click();
    await expect(this.tab(name)).toHaveClass(/\bactive\b/);
  }

  /** Expands a step to show its input and output; only one step is open at a time. */
  async expandStep(nodeName: string): Promise<void> {
    const step = this.step(nodeName);
    const expanded = /\bexpanded\b/;
    if (!expanded.test((await step.getAttribute('class')) ?? '')) {
      await step.getByText(nodeName, { exact: true }).click();
    }
    await expect(step).toHaveClass(expanded);
  }

  async close(): Promise<void> {
    await this.closeButton.click();
    await expect(this.root).toBeHidden();
  }
}
