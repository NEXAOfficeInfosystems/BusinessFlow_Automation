import type { Locator } from '@playwright/test';

/**
 * Generic accessible-table helper: works with any <table> that has column headers.
 * Reading values by header name keeps tests independent of column order.
 */
export class DataTable {
  readonly rows: Locator;
  private readonly headers: Locator;

  constructor(table: Locator) {
    this.rows = table.locator('tbody tr');
    this.headers = table.getByRole('columnheader');
  }

  headerTexts(): Promise<string[]> {
    return this.headers.allInnerTexts();
  }

  rowContaining(text: string | RegExp): Locator {
    return this.rows.filter({ hasText: text });
  }

  async readRows(): Promise<Record<string, string>[]> {
    const headers = await this.headerTexts();
    const rows = await this.rows.all();
    return Promise.all(
      rows.map(async (row) => {
        const cells = await row.getByRole('cell').allInnerTexts();
        return Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? '']));
      }),
    );
  }

  async cellText(row: Locator, column: string): Promise<string> {
    const index = (await this.headerTexts()).indexOf(column);
    if (index < 0) throw new Error(`Column "${column}" not found in table`);
    return row.getByRole('cell').nth(index).innerText();
  }
}
