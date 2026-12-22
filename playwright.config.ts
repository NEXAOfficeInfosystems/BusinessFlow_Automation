import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import path from 'node:path';
import { config } from './utils/config';

/**
 * Allure results. Locally each run gets its own folder, and scripts/generate-allure-report.js turns
 * it into allure-reports/<run-id>/index.html. In CI the results stay directly in allure-results/,
 * where the pipeline's own Allure step expects them.
 * The run id is the local start time, e.g. 2026-12-17_12-43-04.
 */
const now = new Date();
const allureRunId = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  .toISOString()
  .slice(0, 19)
  .replace('T', '_')
  .replace(/:/g, '-');
process.env.ALLURE_RUN_ID = allureRunId;

const reporters: ReporterDescription[] = [
  ['list'],
  [
    'allure-playwright',
    {
      resultsDir: config.isCI ? 'allure-results' : path.join('allure-results', allureRunId),
      environmentInfo: { ENV: config.env, BASE_URL: config.baseUrl },
    },
  ],
  ['html', { outputFolder: 'reports/html', open: 'never' }],
  ['json', { outputFile: 'reports/results.json' }],
  ['junit', { outputFile: 'reports/junit.xml' }],
];
if (process.env.GITHUB_ACTIONS) reporters.push(['github']);

export default defineConfig({
  testDir: './tests',
  outputDir: 'test-results',
  timeout: config.timeouts.test,
  expect: { timeout: config.timeouts.expect },
  // Tests share one QA account, so they run one at a time unless WORKERS says otherwise.
  fullyParallel: false,
  workers: config.workers,
  forbidOnly: config.isCI,
  retries: config.retries,
  reporter: reporters,
  globalTeardown: config.isCI ? undefined : './scripts/generate-allure-report.js',

  use: {
    baseURL: config.baseUrl,
    actionTimeout: config.timeouts.action,
    navigationTimeout: config.timeouts.navigation,
    ignoreHTTPSErrors: true,
    // Local runs show the browser; CI agents have no display.
    headless: config.isCI,
    launchOptions: { slowMo: config.slowMo },
    trace: 'retain-on-failure',
    screenshot: { mode: 'on', fullPage: true },
    //video: 'retain-on-failure',
  },

  projects: [
    // API tests: no browser is launched.
    { name: 'api', testDir: './tests/api', use: { baseURL: config.apiBaseUrl } },

    // Chrome and Edge use the installed browsers; Safari uses Playwright's WebKit engine.
    // Local runs open Chrome maximized at 100% zoom, whatever the Windows display scaling, and the
    // page fills the window (no fixed viewport). CI uses a fixed 1920x1080 viewport.
    {
      name: 'chrome',
      testIgnore: '**/tests/api/**',
      // CI: a full-HD viewport, closer to a maximized local window, so that every agent of the
      // E2E flow fits on the canvas without scrolling (ports must be in view to be connected).
      use: config.isCI
        ? {
            ...devices['Desktop Chrome'],
            channel: 'chrome',
            viewport: { width: 1920, height: 1080 },
          }
        : {
            channel: 'chrome',
            viewport: null,
            launchOptions: {
              slowMo: config.slowMo,
              args: ['--start-maximized', '--force-device-scale-factor=1'],
            },
          },
    },
    // Local runs use Chrome only; Edge and Safari run in CI.
    ...(config.isCI
      ? [
          {
            name: 'edge',
            testIgnore: '**/tests/api/**',
            use: { ...devices['Desktop Edge'], channel: 'msedge' },
          },
          {
            name: 'safari',
            testIgnore: '**/tests/api/**',
            use: { ...devices['Desktop Safari'] },
          },
        ]
      : []),
  ],
});
