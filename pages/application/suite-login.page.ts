import { expect } from '@playwright/test';
import { ROUTES } from '@constants/index';
import type { Credentials } from '@models/index';
import { BasePage } from '@pages/base/base.page';
import { appears } from '@utils/wait';

/** How long the captcha field gets to show up when the login form is already there. */
const CAPTCHA_RENDER_TIMEOUT = 3_000;

/** OIS single sign-on login page. */
export class LoginPage extends BasePage {
  protected readonly path = ROUTES.login;

  readonly usernameInput = this.page.getByPlaceholder('Enter Your Email Id...');
  readonly passwordInput = this.page.getByPlaceholder('Enter Your Password...');
  readonly captchaInput = this.page.getByPlaceholder('Enter Captcha Code');
  readonly continueButton = this.page.getByRole('button', { name: 'Continue' });

  async signIn(credentials: Credentials): Promise<void> {
    await this.usernameInput.fill(credentials.username);
    await this.passwordInput.fill(credentials.password);
    // The captcha check is stubbed (utils/captcha-stubs.ts), but when the field is shown the form
    // still requires a value in it. It can render after the rest of the form, so give it a moment.
    await expect(this.continueButton).toBeVisible();
    if (await appears(this.captchaInput, CAPTCHA_RENDER_TIMEOUT)) {
      await this.captchaInput.fill('123456');
    }
    await this.continueButton.click();
  }
}
