import type { Page } from '@playwright/test';
import { ENDPOINTS } from '@constants/index';

/**
 * Replaces the Turnstile widget: it reports a dummy token straight away and runs the page's
 * callback, so the login form treats the check as passed.
 */
const TURNSTILE_MOCK = `
  (function () {
    var TOKEN = 'dummy-turnstile-token';
    function setToken() {
      try {
        var input = document.querySelector('input[name="cf-turnstile-response"]');
        if (!input) {
          input = document.createElement('input');
          input.type = 'hidden';
          input.name = 'cf-turnstile-response';
          input.id = 'cf-chl-widget-mock_response';
          var container = document.querySelector('#turnstile-container, .ois-turnstile-wrapper, [class*="turnstile"]');
          (container || document.body).appendChild(input);
        }
        document
          .querySelectorAll('input[name="cf-turnstile-response"], input[id*="cf-chl-widget"]')
          .forEach(function (el) { el.value = TOKEN; });
      } catch (e) {}
    }
    window.turnstile = {
      render: function (container, opts) {
        setToken();
        setTimeout(function () {
          setToken();
          if (opts && typeof opts.callback === 'function') {
            try { opts.callback(TOKEN); } catch (e) { console.error('turnstile mock callback error', e); }
          }
        }, 50);
        return 'mock-widget-id';
      },
      reset: function () {},
      remove: function () {},
      getResponse: function () { return TOKEN; },
      execute: function () {},
      isExpired: function () { return false; }
    };
  })();
`;

/**
 * Stubs the CAPTCHA and Cloudflare Turnstile checks on the login page of the test environment.
 * Call it before navigating to the login page.
 */
export async function stubCaptcha(page: Page): Promise<void> {
  for (const endpoint of [ENDPOINTS.captcha.validate, ENDPOINTS.captcha.validateTurnstile]) {
    await page.route(`**${endpoint}`, (route) => route.fulfill({ json: { success: true } }));
  }

  await page.route('https://challenges.cloudflare.com/turnstile/**', (route) =>
    route.request().url().includes('/turnstile/v0/api.js')
      ? route.fulfill({
          contentType: 'application/javascript; charset=utf-8',
          body: TURNSTILE_MOCK,
        })
      : route.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: '<!doctype html><html><body></body></html>',
        }),
  );
}
