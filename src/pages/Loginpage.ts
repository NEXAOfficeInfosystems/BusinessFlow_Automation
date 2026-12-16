import { Page, Locator } from '@playwright/test';
import { BasePage } from './Basepage';
import { takeScreenshot } from '../utils/screenshot';

export class LoginPage extends BasePage {
    readonly username: Locator;
    readonly password: Locator;
    readonly continueBtn: Locator;
    readonly captchaInput: Locator;

    constructor(page: Page) {
        super(page);

        this.username = page.getByPlaceholder('Enter Your Email Id...');
        this.password = page.getByPlaceholder('Enter Your Password...');
        this.captchaInput = page.getByPlaceholder('Enter Captcha Code');
        this.continueBtn = page.getByRole('button', { name: 'Continue' });
    }

    async enterUsername(user: string) {
        await this.username.fill(user);
    }

    async enterPassword(pass: string) {
        await this.password.fill(pass);
    }

    async enterCaptcha(code: string) {
        await this.captchaInput.fill(code);
    }

    /** Fills the username and password fields. */
    async fillCredentials(user: string, pass: string) {
        await this.enterUsername(user);
        await this.enterPassword(pass);
    }

    /**
     * Clicks Continue.
     *
     * CAPTCHA solving is out of scope: the validation API is stubbed in the
     * tests (see bypassCaptcha). A dummy value is filled only when the field is
     * rendered, so the form does not block on its own "required" check.
     */
    async clickContinue() {
        if (await this.captchaInput.isVisible().catch(() => false)) {
            const value = await this.captchaInput.inputValue().catch(() => '');
            if (!value) await this.enterCaptcha('123456');
        }
        await this.continueBtn.click();
    }

    async login(user: string, pass: string) {
        await this.fillCredentials(user, pass);
        await this.clickContinue();
    }

    async takeScreenshot(name = 'Login'): Promise<string> {
        return takeScreenshot(this.page, name);
    }
}
