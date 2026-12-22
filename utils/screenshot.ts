import { test, type Locator, type Page } from '@playwright/test';
import { attachment } from 'allure-js-commons';
import fs from 'node:fs';
import path from 'node:path';
import { getLogger } from './logger';

const log = getLogger('screenshot');

/**
 * Saves a full-page screenshot to screenshots/<name>_<timestamp>.png and attaches it to the
 * report. Playwright already captures the end of every test; use this for steps in between.
 */
export async function takeScreenshot(page: Page, name = 'Screenshot'): Promise<string> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join('screenshots', `${name}_${timestamp}.png`);
  fs.mkdirSync('screenshots', { recursive: true });

  const body = await page.screenshot({ path: filePath, fullPage: true });
  await test.info().attach(name, { body, contentType: 'image/png' });

  log.info(`Screenshot saved: ${filePath}`);
  return filePath;
}

/**
 * Attaches a screenshot to the Allure step that is running, as evidence of what the step proves.
 * With `target` only that element is captured (a card, the canvas, a panel); when it cannot be
 * captured, the visible page is attached instead. Nothing is saved to disk.
 */
export async function attachScreenshot(page: Page, name: string, target?: Locator): Promise<void> {
  const element = target
    ? await target.screenshot({ animations: 'disabled', timeout: 5_000 }).catch(() => undefined)
    : undefined;
  const body = element ?? (await page.screenshot({ animations: 'disabled' }));
  await attachment(name, body, 'image/png');
}
