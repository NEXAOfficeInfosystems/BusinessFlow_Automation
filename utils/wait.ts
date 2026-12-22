import { expect, type Locator } from '@playwright/test';

export interface SettleOptions {
  /** What did not settle, for the failure message. */
  what?: string;
  /** Time between two reads; the texts must be the same on two reads in a row. Default 1 s. */
  interval?: number;
  /** Total time to wait for the texts to settle. Default 20 s. */
  timeout?: number;
}

/**
 * The trimmed inner texts of all elements matching `locator`, once they have stopped changing:
 * two reads `interval` ms apart must match. Use it for lists that load or grow after they first
 * appear (a tab that shows its empty message before the data arrives, a run timeline that is
 * still filling in), where reading allInnerTexts() once could catch them half-way.
 */
export async function settledTexts(
  locator: Locator,
  options: SettleOptions = {},
): Promise<string[]> {
  const { what = 'The list', interval = 1_000, timeout = 20_000 } = options;
  let last: string[] | undefined;
  await expect
    .poll(
      async () => {
        const now = (await locator.allInnerTexts()).map((text) => text.trim());
        const settled = JSON.stringify(now) === JSON.stringify(last);
        last = now;
        return settled;
      },
      { message: `${what} did not stop changing`, intervals: [interval], timeout },
    )
    .toBe(true);
  return last ?? [];
}

/**
 * Whether `locator` becomes visible within `timeout` ms. For elements that are only sometimes
 * shown (a captcha, an optional prompt): unlike isVisible(), it gives them time to render.
 */
export async function appears(locator: Locator, timeout: number): Promise<boolean> {
  return locator
    .first()
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false);
}
