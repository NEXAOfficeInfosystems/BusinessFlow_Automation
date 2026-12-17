import { expect, type Locator, type Page } from '@playwright/test';

export interface UserProfile {
  name: string;
  role: string;
}

/** OIS Suite header: the profile box at the top right and its dropdown. */
export class HeaderComponent {
  readonly profileBox: Locator;
  readonly profileDropdown: Locator;
  readonly profileName: Locator;
  readonly profileRole: Locator;

  constructor(page: Page) {
    this.profileBox = page.locator('.umm-profile-box');
    this.profileDropdown = page.locator('.umm-profile-dropdown');
    this.profileName = page.locator('.umm-dropdown-name');
    this.profileRole = page.locator('.umm-dropdown-role');
  }

  /** Opens the profile dropdown and returns the signed-in user's name and role. */
  async readProfile(): Promise<UserProfile> {
    await this.profileBox.click();
    await expect(this.profileDropdown).toBeVisible();
    return {
      name: (await this.profileName.innerText()).trim(),
      role: (await this.profileRole.innerText()).trim(),
    };
  }
}
