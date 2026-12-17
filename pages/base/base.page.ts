import { expect, type Page, type Response } from '@playwright/test';
import { escapeRegExp } from '@utils/helpers';

export interface ResponseMatcher {
  url: string | RegExp;
  method?: string;
}

/**
 * Base for every page object. It contains only behaviour shared by all pages and is deliberately
 * NOT a wrapper around Playwright's API: tests/pages use locators and actions directly.
 */
export abstract class BasePage {
  /** Route of the page, relative to baseURL. */
  protected abstract readonly path: string;

  constructor(public readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto(this.path, { waitUntil: 'domcontentloaded' });
  }

  /** Waits until the browser is on this page's route (sub-routes and query strings included). */
  async expectToBeOpen(timeout?: number): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${escapeRegExp(this.path)}([/?#]|$)`), {
      timeout,
    });
  }

  /** Runs `action` and returns the first response matching `matcher` (register-then-act, no race). */
  async performAndWaitForResponse(
    action: () => Promise<void>,
    matcher: ResponseMatcher,
  ): Promise<Response> {
    const responsePromise = this.page.waitForResponse((response) => {
      const urlMatches =
        typeof matcher.url === 'string'
          ? response.url().includes(matcher.url)
          : matcher.url.test(response.url());
      const methodMatches = !matcher.method || response.request().method() === matcher.method;
      return urlMatches && methodMatches;
    });
    await action();
    return responsePromise;
  }

  /**
   * Handles the next JavaScript dialog (alert/confirm/prompt) raised while `action` runs and
   * returns its message. The handler is registered first because the triggering click blocks
   * until the dialog is dealt with.
   */
  protected async handleDialog(action: () => Promise<void>, accept = true): Promise<string> {
    let message = '';
    this.page.once('dialog', async (dialog) => {
      message = dialog.message();
      await (accept ? dialog.accept() : dialog.dismiss());
    });
    await action();
    return message;
  }
}
