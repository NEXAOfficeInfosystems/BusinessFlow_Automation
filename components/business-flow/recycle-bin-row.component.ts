import type { Locator } from '@playwright/test';

/** One deleted workflow in the Recycle Bin. */
export class RecycleBinRowComponent {
  readonly name: Locator;
  readonly description: Locator;
  readonly createdDate: Locator;
  readonly deletedDate: Locator;
  readonly restoreButton: Locator;
  /** Deletes the workflow permanently. */
  readonly deleteButton: Locator;

  constructor(readonly root: Locator) {
    this.name = root.locator('.wf-title-text');
    this.description = root.locator('.description-text');
    this.createdDate = root.locator('.date-text').nth(0);
    this.deletedDate = root.locator('.date-text').nth(1);
    this.restoreButton = root.locator('.btn-restore');
    this.deleteButton = root.getByTitle('Delete Permanently');
  }
}
