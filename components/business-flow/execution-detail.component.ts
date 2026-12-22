import type { Locator, Page } from '@playwright/test';

export type OverviewItem = 'Started At' | 'Finished At' | 'Total Duration';

/** Details of the run selected in Audit Logs: overview, state variables and node timeline. */
export class ExecutionDetailComponent {
  readonly root: Locator;
  /** "No Execution Selected", shown until a run is clicked. */
  readonly placeholder: Locator;
  readonly workflowName: Locator;
  readonly status: Locator;
  /** The full execution ID. */
  readonly executionId: Locator;
  readonly refreshButton: Locator;
  readonly transId: Locator;
  readonly currentStage: Locator;
  readonly variablesSection: Locator;
  readonly timelineSection: Locator;
  /** One per node that ran, in order. */
  readonly timelineNodes: Locator;

  constructor(page: Page) {
    this.root = page.locator('app-history main.detail-panel');
    this.placeholder = this.root.getByRole('heading', { name: 'No Execution Selected' });
    this.workflowName = this.root.locator('.detail-header h2');
    this.status = this.root.locator('.detail-header .status-badge');
    this.executionId = this.root.locator('.run-id-meta code');
    this.refreshButton = this.root.getByTitle('Refresh latest logs');
    this.transId = this.root.locator('.tracking-value');
    this.currentStage = this.root.locator('.stage-name');
    this.variablesSection = this.root.locator('.variables-section');
    this.timelineSection = this.root.locator('.timeline-section');
    this.timelineNodes = this.root.locator('.timeline-item');
  }

  overview(item: OverviewItem): Locator {
    return this.root
      .locator('.overview-item')
      .filter({ has: this.root.page().locator('.label').getByText(item, { exact: true }) })
      .locator('.value');
  }

  /** Name and type of a node in the timeline, e.g. "Mail Watcher 1" / "MailWatcher". */
  timelineNode(index: number): { name: Locator; type: Locator; duration: Locator } {
    const node = this.timelineNodes.nth(index);
    return {
      name: node.locator('.node-name'),
      type: node.locator('.node-type-badge'),
      duration: node.locator('.node-duration'),
    };
  }
}
