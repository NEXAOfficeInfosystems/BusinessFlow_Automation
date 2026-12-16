import { Page, Locator, expect } from '@playwright/test';
import { testData } from '../Config/env/env.config';

/**
 * Bypasses the CAPTCHA validation endpoint so a test can log in
 * deterministically on every browser.
 */
export async function bypassCaptcha(page: Page): Promise<void> {
  await page.route('**/api/Captcha/validate', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true }),
    })
  );
}

/**
 * Mocks Cloudflare Turnstile so it auto-solves in automated runs.
 * Must be called before navigating to the login page.
 *
 * The mock renders a successful token and invokes the widget callback,
 * which lets the app treat Turnstile as verified. It also stubs the
 * backend Turnstile validation endpoint so the dummy token is accepted.
 */
export async function bypassCloudflareTurnstile(page: Page): Promise<void> {
  // Accept the dummy token on the backend.
  await page.route('**/api/Captcha/validate-turnstile', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, message: 'Turnstile verified (mocked).' }),
    })
  );

  // Mock the Turnstile client widget.
  await page.route('https://challenges.cloudflare.com/turnstile/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/turnstile/v0/api.js')) {
      const mockScript = `
        (function () {
          function ensureInput() {
            var input = document.querySelector('input[name="cf-turnstile-response"]');
            if (!input) {
              input = document.createElement('input');
              input.type = 'hidden';
              input.name = 'cf-turnstile-response';
              input.id = 'cf-chl-widget-mock_response';
              var container = document.querySelector('#turnstile-container, .ois-turnstile-wrapper, [class*="turnstile"]');
              (container || document.body).appendChild(input);
            }
            return input;
          }
          function setToken(value) {
            try {
              ensureInput().value = value;
              var inputs = document.querySelectorAll('input[name="cf-turnstile-response"], input[id*="cf-chl-widget"]');
              inputs.forEach(function (input) { input.value = value; });
              window.__turnstileToken = value;
            } catch (e) {}
          }
          window.turnstile = {
            render: function (container, opts) {
              window.__turnstileOpts = opts || {};
              window.__turnstileRendered = true;
              var token = 'dummy-turnstile-token';
              setToken(token);
              setTimeout(function () {
                setToken(token);
                if (opts && typeof opts.callback === 'function') {
                  try { opts.callback(token); } catch (e) { console.error('turnstile mock callback error', e); }
                }
              }, 50);
              return 'mock-widget-id';
            },
            reset: function () {},
            remove: function () {},
            getResponse: function () { return window.__turnstileToken || 'dummy-turnstile-token'; },
            execute: function () {},
            isExpired: function () { return false; }
          };
        })();
      `;
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: mockScript,
      });
    }

    // Block Turnstile iframe/assets; not needed when mocked.
    return route.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><html><body></body></html>',
    });
  });
}

/**
 * Verifies Cloudflare Turnstile was "solved" (mock token present).
 */
export async function expectCloudflareTurnstileSuccess(page: Page): Promise<void> {
  const tokenInput = page.locator('input[name="cf-turnstile-response"]').first();
  await expect
    .poll(
      async () => {
        const token = await tokenInput.inputValue().catch(() => '');
        if (token === 'dummy-turnstile-token') return token;
        return page.evaluate(() => (window as any).__turnstileToken || '').catch(() => '');
      },
      { timeout: 15_000, message: 'Expected Cloudflare Turnstile mock token to be set' }
    )
    .toBe('dummy-turnstile-token');
}

/**
 * Waits for an in-app page (CRM, Accounts, ...) to render.
 *
 * The CRM app occasionally shows a transient "Access Restricted" overlay and
 * persists that state in sessionStorage for the tab. Clearing the flag and
 * reloading recovers the session, so retry until the ready marker appears.
 */
export async function waitForAppReady(page: Page, ready: Locator, attempts = 4): Promise<void> {
  const restricted = page.locator('.unauthorized-overlay');

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const deadline = Date.now() + 8_000;
    while (Date.now() < deadline) {
      if (await ready.isVisible().catch(() => false)) return;
      if (await restricted.isVisible().catch(() => false)) break;
      await page.waitForTimeout(1_000);
    }

    if (await ready.isVisible().catch(() => false)) return;

    await page.evaluate(() => sessionStorage.removeItem('ois_crm_unauthorized'));
    await page.reload({ waitUntil: 'domcontentloaded' });
  }

  throw new Error('Application did not become available (Access Restricted).');
}

/**
 * Opens the OIS SSO login page and waits until the form is usable.
 * Works identically on Chrome, Edge and Safari/WebKit.
 */
export async function openLoginPage(page: Page): Promise<void> {
  await page.goto(testData.url, { waitUntil: 'domcontentloaded' });
  await expect(page.getByPlaceholder('Enter Your Email Id...')).toBeVisible({
    timeout: 15_000,
  });
}

/**
 * Platform-independent click helper.
 * Re-tries once with a forced click if the element is covered by an
 * overlay/transition that behaves differently on WebKit.
 */
export async function safeClick(locator: import('@playwright/test').Locator): Promise<void> {
  try {
    await locator.click({ timeout: 10_000 });
  } catch {
    await locator.click({ force: true });
  }
}

/**
 * Reads trimmed inner text, returning an empty string when the element
 * is not attached/visible instead of throwing.
 */
export async function safeText(locator: import('@playwright/test').Locator): Promise<string> {
  return (await locator.innerText().catch(() => '')).trim();
}
