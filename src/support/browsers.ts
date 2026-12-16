import { devices } from '@playwright/test';
import type { Project } from '@playwright/test';

/**
 * Browsers supported by this test suite.
 * - chrome: Google Chrome (installed channel)
 * - edge:   Microsoft Edge (installed channel)
 * - safari: Safari engine, driven by Playwright's WebKit
 */
export type BrowserName = 'chrome' | 'edge' | 'safari';

export const BROWSER_NAMES: BrowserName[] = ['chrome', 'edge', 'safari'];

const deviceByBrowser = {
  chrome: devices['Desktop Chrome'],
  edge: devices['Desktop Edge'],
  safari: devices['Desktop Safari'],
} as const;

/**
 * Per-browser Playwright projects, consumed by playwright.config.ts.
 * Add or remove browsers here and the config picks them up automatically.
 */
export const browserProjects: Project[] = BROWSER_NAMES.map((name) => ({
  name,
  use: {
    ...deviceByBrowser[name],
    ...(name === 'chrome' ? { channel: 'chrome' } : {}),
    ...(name === 'edge' ? { channel: 'msedge' } : {}),
  },
  metadata: { browser: name },
}));

/**
 * True when the project is running against the Safari/WebKit engine.
 * Useful for engine-specific workarounds inside page objects.
 *
 * @example if (isWebKit(testInfo.project.name)) { ... }
 */
export function isWebKit(projectName: string | undefined): boolean {
  if (!projectName) return false;
  const normalized = projectName.toLowerCase();
  return normalized.includes('safari') || normalized.includes('webkit');
}
