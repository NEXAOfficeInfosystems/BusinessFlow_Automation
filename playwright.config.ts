import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import path from 'node:path';
import { config } from './utils/config';

/**
 * Allure results. Locally each run gets its own folder, and scripts/generate-allure-report.js turns
 * it into allure-reports/<run-id>/index.html. In CI the results stay directly in allure-results/,
 * where the pipeline's own Allure step expects them.
 */
const allureRunId = new Date().toISOString().replace(/[:.]/g, '-');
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
    launchOptions: { slowMo: config.slowMo },
    trace: 'on-first-retry',
    screenshot: { mode: 'on', fullPage: true },
    video: 'retain-on-failure',
  },

  projects: [
    // API tests: no browser is launched.
    { name: 'api', testDir: './tests/api', use: { baseURL: config.apiBaseUrl } },

    // Chrome and Edge use the installed browsers; Safari uses Playwright's WebKit engine.
    {
      name: 'chrome',
      testIgnore: '**/tests/api/**',
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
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
  ],
});
