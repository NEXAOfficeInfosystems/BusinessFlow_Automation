import { expect, type Locator, type Page } from '@playwright/test';
import { escapeRegExp } from '@utils/helpers';

/**
 * Settings of an agent, by the label of their field, e.g. { "Delay (Seconds)": 5 }. A few fields
 * have no label (the rule of a Condition Branch, the rows of a Formula): give their placeholder.
 * Lists are set by the text of the option, checkboxes with true / false.
 */
export type AgentSettings = Record<string, string | number | boolean>;

/** The "Configure <agent>" window of the Canvas Designer. */
export class AgentConfigComponent {
  readonly root: Locator;
  /** "Configure Mail Watcher 1". */
  readonly title: Locator;
  /** The agent type, e.g. "MailWatcher". */
  readonly typeBadge: Locator;
  readonly agentNameInput: Locator;
  readonly saveButton: Locator;
  /** Closes the window without saving. */
  readonly closeButton: Locator;

  constructor(private readonly page: Page) {
    this.root = page.locator('.config-modal-dialog');
    this.title = this.root.locator('.modal-header h2');
    this.typeBadge = this.root.locator('.modal-header .node-badge');
    this.agentNameInput = this.field('Agent Name');
    this.saveButton = this.root.locator('.header-save-btn');
    this.closeButton = this.root.locator('.modal-header .close-btn');
  }

  /**
   * The controls under a label, or the control with this placeholder when no label matches. Only
   * the start of the label is compared, after an optional row number, because "*" or "ℹ️" may follow.
   */
  field(labelOrPlaceholder: string): Locator {
    const label = this.page.locator('label', {
      hasText: new RegExp(`^\\s*(\\d+\\s*)?${escapeRegExp(labelOrPlaceholder)}`),
    });
    return this.root
      .locator('.form-group')
      .filter({ has: label })
      .locator('input, select, textarea')
      .or(this.root.getByPlaceholder(labelOrPlaceholder, { exact: true }));
  }

  async fill(settings: AgentSettings): Promise<void> {
    for (const [name, value] of Object.entries(settings)) {
      const control = this.control(name, value);
      if (typeof value === 'boolean') await control.setChecked(value);
      else if (await this.isList(control)) await control.selectOption({ label: String(value) });
      else {
        await control.fill(String(value));
        // Some fields (e.g. Folder Watcher's "File Pattern Filter") only take the value on
        // "change", which the browser fires when the field loses focus.
        await control.blur();
      }
    }
  }

  async save(): Promise<void> {
    await this.saveButton.click();
    await expect(this.root).toBeHidden();
  }

  async close(): Promise<void> {
    await this.closeButton.click();
    await expect(this.root).toBeHidden();
  }

  /** Checks the fields against `settings`, using the same keys as fill(). */
  async expectValues(settings: AgentSettings): Promise<void> {
    for (const [name, value] of Object.entries(settings)) {
      const control = this.control(name, value);
      if (typeof value === 'boolean') await expect(control, name).toBeChecked({ checked: value });
      else if (await this.isList(control)) {
        await expect(control.locator('option:checked'), name).toHaveText(String(value));
      } else await expect(control, name).toHaveValue(String(value));
    }
  }

  /** A label can also hold a checkbox (e.g. "Bind to variable"), so pick the control by the value. */
  private control(name: string, value: string | number | boolean): Locator {
    const controls = this.field(name);
    return typeof value === 'boolean'
      ? controls.and(this.page.locator('input[type="checkbox"]'))
      : controls.and(this.page.locator('select, textarea, input:not([type="checkbox"])')).first();
  }

  private async isList(control: Locator): Promise<boolean> {
    return (await control.evaluate((element) => element.tagName)) === 'SELECT';
  }
}
