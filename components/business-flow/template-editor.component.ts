import { expect, type Locator, type Page } from '@playwright/test';

export type EditorTool =
  | 'Bold'
  | 'Italic'
  | 'Underline'
  | 'Strikethrough'
  | 'Align Left'
  | 'Align Center'
  | 'Align Right'
  | 'Justify'
  | 'Bullet List'
  | 'Numbered List';

export type EditorBlock = 'Paragraph' | 'Header 1' | 'Header 2' | 'Header 3' | 'Code Block';

/** Rich text editor for the body of an email template. */
export class TemplateEditorComponent {
  readonly root: Locator;
  readonly body: Locator;
  readonly blockSelect: Locator;
  readonly textColorButton: Locator;
  readonly highlightColorButton: Locator;
  /** Shown only while one of the two colour pickers is open. */
  readonly colorSwatches: Locator;
  readonly imageButton: Locator;
  readonly placeholderButton: Locator;
  /** Shown only while the placeholder list is open. */
  readonly placeholderItems: Locator;

  constructor(private readonly page: Page) {
    this.root = page.locator('app-wysiwyg-editor');
    this.body = this.root.locator('.editor-body');
    this.blockSelect = this.root.getByTitle('Paragraph/Headers');
    this.textColorButton = this.root.getByTitle('Text Color');
    this.highlightColorButton = this.root.getByTitle('Highlight Color');
    this.colorSwatches = this.root.locator('.color-swatch');
    this.imageButton = this.root.getByTitle('Insert Image / Logo');
    this.placeholderButton = this.root.getByTitle('Insert Dynamic Placeholder');
    this.placeholderItems = this.root.locator('.placeholder-item');
  }

  toolButton(tool: EditorTool): Locator {
    return this.root.getByTitle(tool, { exact: true });
  }

  /** Replaces the whole body with plain text. */
  async setText(text: string): Promise<void> {
    await this.body.fill(text);
  }

  async selectAll(): Promise<void> {
    await this.body.press('ControlOrMeta+A');
  }

  /** Applies a tool to the current selection; call selectAll() first to format the whole body. */
  async apply(tool: EditorTool): Promise<void> {
    await this.toolButton(tool).click();
  }

  async applyBlock(block: EditorBlock): Promise<void> {
    await this.blockSelect.selectOption({ label: block });
  }

  /** `index` is the position of the colour in the picker, starting at 0. */
  async setTextColor(index: number): Promise<void> {
    await this.textColorButton.click();
    await this.colorSwatches.nth(index).click();
  }

  /** `index` is the position of the colour in the picker, starting at 0. */
  async setHighlightColor(index: number): Promise<void> {
    await this.highlightColorButton.click();
    await this.colorSwatches.nth(index).click();
  }

  /** Inserts a placeholder by its value, e.g. "{{nodes.MailWatcher.subject}}". */
  async insertPlaceholder(value: string): Promise<void> {
    await this.placeholderButton.click();
    await this.placeholderItems
      .filter({ has: this.page.getByText(value, { exact: true }) })
      .click();
    await expect(this.body).toContainText(value);
  }

  async insertImage(filePath: string): Promise<void> {
    const images = this.body.locator('img');
    const before = await images.count();
    const fileChooser = this.page.waitForEvent('filechooser');
    await this.imageButton.click();
    await (await fileChooser).setFiles(filePath);
    await expect(images).toHaveCount(before + 1);
  }
}
