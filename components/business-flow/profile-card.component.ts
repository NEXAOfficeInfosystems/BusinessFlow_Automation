import { expect, type Locator, type Page } from '@playwright/test';
import { DialogComponent } from '@components/business-flow/dialog.component';

/** One saved profile (or email template) on the Configuration page. */
export class ProfileCardComponent {
  readonly name: Locator;
  /** Authentication type or provider, e.g. "SMTP Auth". */
  readonly typeBadge: Locator;
  /** News Feed and MS Teams profiles do not have it. */
  readonly copyButton: Locator;
  readonly editButton: Locator;
  readonly deleteButton: Locator;
  /** Email templates do not have it. */
  readonly testButton: Locator;
  readonly testResult: Locator;
  /** WhatsApp only. */
  readonly viewLogsButton: Locator;
  /** WhatsApp only. */
  readonly copyWebhookUrlButton: Locator;
  /** Email templates only. */
  readonly templatePreview: Locator;

  private readonly dialog: DialogComponent;

  constructor(
    private readonly page: Page,
    readonly root: Locator,
  ) {
    this.dialog = new DialogComponent(page);
    this.name = root.locator('.profile-info').getByRole('heading');
    this.typeBadge = root.locator('.profile-info .auth-badge');
    this.copyButton = root.getByTitle(/^Copy (Profile|Template)$/);
    this.editButton = root.getByTitle(/^Edit( Profile)?$/);
    this.deleteButton = root.getByTitle(/^Delete (Profile|Template)$/);
    this.testButton = root.locator('.btn-test');
    this.testResult = root.locator('.test-result');
    this.viewLogsButton = root.getByRole('button', { name: 'View Logs' });
    this.copyWebhookUrlButton = root.getByTitle('Copy Webhook URL');
    this.templatePreview = root.locator('.preview-body');
  }

  /** Value of a line on the card, e.g. "SMTP", "IMAP" or "Username". */
  detail(label: string): Locator {
    return this.root.locator('.detail-row').filter({ hasText: label }).locator('.detail-value');
  }

  /** Deletes the profile and confirms. */
  async delete(): Promise<void> {
    await this.deleteButton.click();
    await this.dialog.accept('Delete Profile');
    await expect(this.root).toBeHidden();
  }

  /**
   * Cleanup: deletes the profile if it is listed. With `timeout` the card is given that many ms to
   * appear (a freshly opened tab loads its list late); without it, only the current state counts.
   */
  async deleteIfPresent(timeout?: number): Promise<void> {
    const listed = timeout
      ? await this.root
          .waitFor({ timeout })
          .then(() => true)
          .catch(() => false)
      : await this.root.isVisible();
    if (listed) await this.delete();
  }

  /**
   * Runs the connection test and returns the result shown on the card. For AI and MS Teams profiles
   * a log window opens as well: close it with BusinessFlowConfigurationPage.testLogs.
   */
  async testConnection(timeout = 60_000): Promise<string> {
    // The result of an earlier test stays on the card, so wait for this test's answer before reading.
    const answer = this.page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && /\/api\/.+\btest/i.test(response.url()),
      { timeout },
    );
    await this.testButton.click();
    await answer;
    await expect(this.testResult).toHaveText(/^(?!.*Testing\.\.\.).+/, { timeout });
    return (await this.testResult.innerText()).trim();
  }

  /** Copies the webhook URL of a WhatsApp profile and closes the message that confirms it. */
  async copyWebhookUrl(): Promise<void> {
    await this.copyWebhookUrlButton.click();
    await this.dialog.accept('Success');
  }
}
