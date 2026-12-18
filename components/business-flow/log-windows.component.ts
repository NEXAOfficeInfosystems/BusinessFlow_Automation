import { expect, type Locator, type Page } from '@playwright/test';

/** Window with the output of a connection test (AI and MS Teams profiles). */
export class ConnectionTestLogsComponent {
  readonly root: Locator;
  readonly title: Locator;
  /** "Status: SUCCESS" or the failure. */
  readonly statusBanner: Locator;
  readonly lines: Locator;
  readonly copyLogsButton: Locator;
  readonly closeIcon: Locator;
  readonly closeButton: Locator;

  constructor(page: Page) {
    this.root = page
      .locator('.logs-modal-dialog')
      .filter({ has: page.locator('.console-log-box') });
    this.title = this.root.getByRole('heading');
    this.statusBanner = this.root.locator('.test-status-banner');
    this.lines = this.root.locator('.log-line');
    this.copyLogsButton = this.root.locator('.modal-footer .btn-secondary');
    this.closeIcon = this.root.locator('.close-btn');
    this.closeButton = this.root.getByRole('button', { name: 'Close' });
  }

  async close(): Promise<void> {
    await this.closeButton.click();
    await expect(this.root).toBeHidden();
  }
}

/** "Webhook Logs" window of a WhatsApp profile. */
export class WebhookLogsComponent {
  readonly root: Locator;
  readonly title: Locator;
  readonly entries: Locator;
  readonly rawPayload: Locator;
  readonly closeIcon: Locator;
  readonly closeButton: Locator;
  private readonly loadingIndicator: Locator;

  constructor(page: Page) {
    this.root = page
      .locator('.logs-modal-dialog')
      .filter({ has: page.locator('.logs-modal-body') });
    this.title = this.root.getByRole('heading', { name: 'Webhook Logs' });
    this.entries = this.root.locator('.log-entry');
    this.rawPayload = this.root.locator('.raw-payload-box');
    this.closeIcon = this.root.locator('.close-btn');
    this.closeButton = this.root.getByRole('button', { name: 'Close' });
    this.loadingIndicator = this.root.locator('.loading-state');
  }

  async waitUntilLoaded(): Promise<void> {
    await expect(this.title).toBeVisible();
    await expect(this.loadingIndicator).toBeHidden();
  }

  /** Expands the raw payload of an entry; only one is open at a time. */
  async showRawPayload(entry: Locator): Promise<void> {
    await entry.getByRole('button', { name: 'Show Raw Payload' }).click();
    await expect(this.rawPayload).toBeVisible();
  }

  async close(): Promise<void> {
    await this.closeButton.click();
    await expect(this.root).toBeHidden();
  }
}
