/// <reference types="node" />
import { defineConfig } from '@playwright/test';
import { browserProjects } from './src/support/browsers';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

const isCI = !!process.env.CI;

/**
 * Slow motion: headed runs (--headed) wait 1000 ms between browser actions.
 * Set PW_SLOW_MO (milliseconds) to change the delay, or to 0 to turn it off.
 * Stored in the environment because worker processes don't receive --headed.
 */
if (process.argv.includes('--headed') && process.env.PW_SLOW_MO === undefined) {
  process.env.PW_SLOW_MO = '1000';
}
const slowMo = Number(process.env.PW_SLOW_MO || 0);

/**
 * See https://playwright.dev/docs/test-configuration.
 *
 * Cross-browser projects:
 *   Chrome  -> npm run test:chrome
 *   Edge    -> npm run test:edge
 *   Safari  -> npm run test:safari   (Playwright WebKit engine)
 *   All     -> npm test
 */
export default defineConfig({
  /* Tests live under src/tests */
  testDir: './src/tests',

  /* Run tests in files sequentially (shared CRM session/data) */
  fullyParallel: false,

  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: isCI,

  /* Retry on CI only */
  retries: isCI ? 2 : 0,

  /* Opt out of parallel tests on CI. */
  workers: 1,

  /* Per-test timeout (60s, or 180s in slow motion) and assertion timeout (10s). */
  timeout: slowMo > 0 ? 180_000 : 60_000,
  expect: {
    timeout: 10_000,
  },

  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['allure-playwright', { resultsDir: 'allure-results', detail: true, suiteTitle: true }],
  ],






  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Headless by default; pass --headed (npm run test:headed) to watch runs. */
    headless: true,

    /* Base URL to use in actions like `await page.goto('')`. */
    // baseURL: 'http://localhost:3000',

    /* Browser-independent safety nets. */
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    ignoreHTTPSErrors: true,

    launchOptions: {
      slowMo,
    },

    /* Artifacts for debugging failures. */
    trace: 'on-first-retry',
    screenshot: { mode: 'only-on-failure', fullPage: true },
    video: 'retain-on-failure',
  },

  /* Chrome, Edge and Safari (WebKit) projects. */
  projects: browserProjects,

  /* Run your local dev server before starting the tests */
  // webServer: {
  //   command: 'npm run start',
  //   url: 'http://localhost:3000',
  //   reuseExistingServer: !process.env.CI,
  // },
});
