import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Business Flow's own alert / confirm / prompt box. It is HTML, not a browser dialog, so
 * BasePage.handleDialog does not apply to it.
 */
export class DialogComponent {
  readonly root: Locator;
  readonly title: Locator;
  readonly message: Locator;
  readonly promptInput: Locator;
  /** "OK" on alerts and prompts, "Yes" on confirmations. */
  readonly confirmButton: Locator;
  /** "No" on confirmations, "Cancel" on prompts; alerts do not have it. */
  readonly cancelButton: Locator;

  constructor(page: Page) {
    this.root = page.locator('.dialog-box');
    this.title = this.root.getByRole('heading');
    this.message = this.root.locator('.dialog-body > p');
    this.promptInput = this.root.locator('.dialog-prompt-input');
    this.confirmButton = this.root.locator('.btn-dialog-confirm');
    this.cancelButton = this.root.locator('.btn-dialog-cancel');
  }

  /** Waits for the dialog with this title and returns its message. */
  async expectOpen(title: string | RegExp): Promise<string> {
    await expect(this.title).toHaveText(title);
    return (await this.message.innerText()).trim();
  }

  /** Confirms the dialog with this title, after typing `value` into a prompt; returns its message. */
  async accept(title: string | RegExp, value?: string): Promise<string> {
    const message = await this.expectOpen(title);
    if (value !== undefined) await this.promptInput.fill(value);
    await this.confirmButton.click();
    return message;
  }

  /** Declines the confirmation or prompt with this title and returns its message. */
  async dismiss(title: string | RegExp): Promise<string> {
    const message = await this.expectOpen(title);
    await this.cancelButton.click();
    return message;
  }
}
