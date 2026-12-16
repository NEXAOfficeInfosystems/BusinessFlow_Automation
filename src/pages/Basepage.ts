import { Page, Locator, expect } from '@playwright/test';

/**
 * Shared base for all page objects.
 * Keeps browser-specific concerns (Chrome / Edge / Safari-WebKit) in one place
 * so individual page objects stay small and cross-browser safe.
 */
export class BasePage {
    constructor(public page: Page) { }

    /** Name reported by the running browser engine, e.g. "chromium" or "webkit". */
    get browserName(): string {
        return this.page.context().browser()?.browserType().name() ?? 'unknown';
    }

    /** True when tests run on the Safari/WebKit engine. */
    get isWebKit(): boolean {
        return this.browserName === 'webkit';
    }

    async navigate(url: string) {
        await this.page.goto(url, { waitUntil: 'domcontentloaded' });
    }

    async click(locator: Locator) {
        try {
            await locator.click({ timeout: 10_000 });
        } catch {
            // WebKit occasionally reports the element as covered during a transition.
            await locator.click({ force: true });
        }
    }

    async fill(locator: Locator, value: string) {
        await locator.fill(value);
    }

    async type(locator: Locator, value: string) {
        await locator.pressSequentially(value);
    }

    async press(locator: Locator, key: string) {
        await locator.press(key);
    }

    async verifyVisible(locator: Locator) {
        await expect(locator).toBeVisible();
    }

    async verifyUrl(pattern: string | RegExp, timeout = 15_000) {
        await expect(this.page).toHaveURL(pattern, { timeout });
    }

    async text(locator: Locator): Promise<string> {
        return (await locator.innerText().catch(() => '')).trim();
    }

    async isVisible(locator: Locator): Promise<boolean> {
        return locator.isVisible().catch(() => false);
    }
}
