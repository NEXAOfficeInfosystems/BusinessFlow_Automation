import type { APIRequestContext, PlaywrightWorkerArgs } from '@playwright/test';
import { config } from '@utils/config';

export type PlaywrightRunner = PlaywrightWorkerArgs['playwright'];

/**
 * Creates an isolated APIRequestContext. When `token` is given every request carries
 * `Authorization: Bearer <token>`. Callers own the context and must dispose() it.
 */
export async function createApiContext(
  playwright: PlaywrightRunner,
  token?: string,
): Promise<APIRequestContext> {
  return playwright.request.newContext({
    baseURL: config.apiBaseUrl,
    timeout: config.timeouts.api,
    extraHTTPHeaders: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
}
