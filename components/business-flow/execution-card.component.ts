import type { Locator } from '@playwright/test';

/** One workflow run in the Audit Logs list. */
export class ExecutionCardComponent {
  readonly workflowName: Locator;
  /** Running, Success, Failed, Queued, Cancelled or Waiting For Approval. */
  readonly status: Locator;
  readonly startDate: Locator;
  /** Shown once the run has finished. */
  readonly duration: Locator;
  /** "ID: " and the first 8 characters of the execution ID. */
  readonly shortId: Locator;

  constructor(readonly root: Locator) {
    this.workflowName = root.locator('.workflow-title');
    this.status = root.locator('.status-badge');
    this.startDate = root.locator('.meta-date');
    this.duration = root.locator('.meta-duration');
    this.shortId = root.locator('.meta-id');
  }
}
