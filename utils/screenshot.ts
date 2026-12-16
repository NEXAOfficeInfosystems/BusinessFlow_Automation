import { test, type Page } from '@playwright/test';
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
