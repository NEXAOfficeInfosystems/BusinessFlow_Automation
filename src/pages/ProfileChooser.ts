import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './Basepage';

export interface ProfileContext {
  company: string;
  vertical: string;
  role: string;
}

export interface MenuBadgeState {
  menu: string;
  badge: string | null;
}

/**
 * Page object for the Profile Chooser (company / vertical / role switcher).
 *
 * The chooser lets a user switch their active company, vertical and role.
 * Switching re-scopes data, menus and badges across the CRM.
 *
 * Note: selectors are intentionally defensive because the chooser markup can
 * vary slightly by environment. Tighten a locator here if the app exposes a
 * stable test id or role.
 */
export class ProfileChooser extends BasePage {
  readonly trigger: Locator;
  readonly panel: Locator;
  readonly companyControl: Locator;
  readonly verticalControl: Locator;
  readonly roleControl: Locator;
  readonly applyButton: Locator;

  constructor(page: Page) {
    super(page);

    // The chooser is typically opened from the header profile/context area.
    this.trigger = page.locator(
      [
        '[data-testid="profile-chooser"]',
        '[class*="profile-chooser"]',
        '[class*="context-switch"]',
        '[class*="company-switch"]',
        '.umm-profile-box',
        'header [class*="profile-box"]',
      ].join(', ')
    ).first();

    this.panel = page.locator(
      [
        '[data-testid="profile-chooser-panel"]',
        '[class*="profile-chooser"]',
        '[class*="context-switcher"]',
        '[class*="switcher-panel"]',
        '.umm-profile-dropdown',
        '[role="dialog"]',
      ].join(', ')
    ).first();

    this.companyControl = this.controlByLabel(['Company', 'Select Company']);
    this.verticalControl = this.controlByLabel(['Vertical', 'Select Vertical', 'Business Vertical']);
    this.roleControl = this.controlByLabel(['Role', 'Select Role']);

    this.applyButton = this.panel.getByRole('button', { name: /apply|save|switch|confirm|update/i }).first();
  }

  private controlByLabel(labels: string[]): Locator {
    const patterns = labels.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const namePattern = new RegExp(`^(${patterns.join('|')})$`, 'i');
    const escaped = labels[0].replace(/"/g, '\\"');
    // Prefer an accessible combobox/select/button labelled by the field name.
    return this.panel
      .getByRole('combobox', { name: namePattern })
      .or(this.panel.getByRole('button', { name: namePattern }))
      .or(this.panel.getByLabel(namePattern))
      .or(this.panel.locator(`xpath=.//*[normalize-space(text())="${escaped}"]/following::*[self::select or self::button or @role="combobox"][1]`))
      .first();
  }

  /** Opens the profile chooser panel. */
  async open(): Promise<void> {
    if (await this.panel.isVisible().catch(() => false)) return;

    const candidates = [
      this.page.locator('[data-testid="profile-chooser"]').first(),
      this.page.locator('[class*="profile-chooser-trigger"]').first(),
      this.page.locator('[class*="context-switch"]').first(),
      this.page.locator('header .umm-profile-box').first(),
      this.page.locator('header [class*="profile-box"]').first(),
      this.page.locator('header [class*="avatar"]').first(),
    ];

    for (const candidate of candidates) {
      if (await candidate.isVisible().catch(() => false)) {
        await candidate.click();
        if (await this.panel.isVisible().catch(() => false)) return;
        // Some UIs need a second click on a "Switch profile" / chooser entry.
        const switchEntry = this.page.getByRole('menuitem', { name: /switch|change|chooser|company|vertical|role/i }).first();
        if (await switchEntry.isVisible().catch(() => false)) {
          await switchEntry.click();
          if (await this.panel.isVisible().catch(() => false)) return;
        }
      }
    }

    await expect(this.panel).toBeVisible({ timeout: 10_000 });
  }

  /** Returns the currently selected value of a labelled control. */
  async selectedValue(control: Locator): Promise<string> {
    if (!(await control.isVisible().catch(() => false))) return '';

    const tag = await control.evaluate((el) => el.tagName.toLowerCase()).catch(() => '');
    if (tag === 'select') {
      return (await control.inputValue().catch(() => '')).trim();
    }

    // For custom dropdowns the selected value is usually the control's text.
    const value = (await control.innerText().catch(() => '')).trim();
    return value;
  }

  async getCurrentContext(): Promise<ProfileContext> {
    return {
      company: await this.selectedValue(this.companyControl),
      vertical: await this.selectedValue(this.verticalControl),
      role: await this.selectedValue(this.roleControl),
    };
  }

  /**
   * Selects an option from a dropdown-like control.
   * Supports native <select> and custom listbox/menu dropdowns.
   */
  async selectOption(control: Locator, optionText: string): Promise<void> {
    await expect(control).toBeVisible({ timeout: 10_000 });

    const tag = await control.evaluate((el) => el.tagName.toLowerCase()).catch(() => '');
    if (tag === 'select') {
      await control.selectOption({ label: optionText }).catch(async () => {
        await control.selectOption(optionText);
      });
      return;
    }

    await control.click();
    const option = this.page
      .getByRole('option', { name: optionText, exact: true })
      .or(this.page.getByRole('menuitem', { name: optionText, exact: true }))
      .or(this.page.locator('[role="listbox"] [role="option"]').filter({ hasText: new RegExp(`^\\s*${escapeRegExp(optionText)}\\s*$`, 'i') }))
      .first();
    await expect(option).toBeVisible({ timeout: 5000 });
    await option.click();
  }

  /**
   * Picks a different option than the current value. Returns the chosen value,
   * or null when there is no alternative (single-option field).
   */
  async pickDifferentOption(control: Locator): Promise<string | null> {
    await expect(control).toBeVisible({ timeout: 10_000 });
    const current = (await this.selectedValue(control)).toLowerCase();

    const tag = await control.evaluate((el) => el.tagName.toLowerCase()).catch(() => '');
    if (tag === 'select') {
      const options = await control.locator('option').allInnerTexts();
      const alternative = options.map((o) => o.trim()).find((o) => o && o.toLowerCase() !== current);
      if (!alternative) return null;
      await this.selectOption(control, alternative);
      return alternative;
    }

    await control.click();
    const optionLocator = this.page.locator('[role="option"], [role="menuitem"]');
    await expect(optionLocator.first()).toBeVisible({ timeout: 5000 });
    const options = (await optionLocator.allInnerTexts()).map((o) => o.trim()).filter(Boolean);
    const alternative = options.find((o) => o.toLowerCase() !== current);
    if (!alternative) {
      // Close the dropdown without changing selection.
      await this.page.keyboard.press('Escape').catch(() => {});
      return null;
    }
    await optionLocator.filter({ hasText: new RegExp(`^\\s*${escapeRegExp(alternative)}\\s*$`, 'i') }).first().click();
    return alternative;
  }

  /**
   * Switches company/vertical/role. Only fields provided are changed.
   * Returns the resulting context (the values that were selected).
   */
  async switchContext(target: Partial<ProfileContext>): Promise<ProfileContext> {
    await this.open();

    const chosen: ProfileContext = await this.getCurrentContext();

    if (target.company) {
      await this.selectOption(this.companyControl, target.company);
      chosen.company = target.company;
    }
    if (target.vertical) {
      await this.selectOption(this.verticalControl, target.vertical);
      chosen.vertical = target.vertical;
    }
    if (target.role) {
      await this.selectOption(this.roleControl, target.role);
      chosen.role = target.role;
    }

    if (await this.applyButton.isVisible().catch(() => false)) {
      await this.applyButton.click();
    }

    // Switching context usually triggers a reload / navigation.
    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForTimeout(1000); // allow re-scoped data to settle
    return chosen;
  }

  /**
   * Switches to a different company/vertical/role by picking the first
   * available alternative for each field that is visible.
   * Returns the chosen values (null for a field means no alternative existed).
   */
  async switchToDifferentContext(): Promise<{
    company: string | null;
    vertical: string | null;
    role: string | null;
  }> {
    await this.open();

    const company = await this.pickDifferentOption(this.companyControl).catch(() => null);
    const vertical = await this.pickDifferentOption(this.verticalControl).catch(() => null);
    const role = await this.pickDifferentOption(this.roleControl).catch(() => null);

    if (await this.applyButton.isVisible().catch(() => false)) {
      await this.applyButton.click();
    }

    await this.page.waitForLoadState('domcontentloaded');
    await this.page.waitForTimeout(1000);
    return { company, vertical, role };
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
