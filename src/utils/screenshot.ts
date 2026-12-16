import { Page, test } from '@playwright/test';
import fs from 'fs';

/**
 * Takes a full-page screenshot with a timestamp in the filename.
 * The screenshots folder is created automatically if it does not exist.
 * The image is also attached to the test report (HTML + Allure).
 */
export async function takeScreenshot(page: Page, name = 'Screenshot'): Promise<string> {
    fs.mkdirSync('screenshots', { recursive: true });

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filePath = `screenshots/${name}_${timestamp}.png`;

    const image = await page.screenshot({
        path: filePath,
        fullPage: true,
    });

    // Attach to the report when called inside a running test.
    try {
        await test.info().attach(name, { body: image, contentType: 'image/png' });
    } catch {
        // not inside a test (e.g. global setup) - file is still saved
    }

    console.log(`Screenshot saved: ${filePath}`);
    return filePath;
}
