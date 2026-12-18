import type { Locator } from '@playwright/test';

/**
 * Output port of an agent. Most agents have one ("out"); Condition Branch has true / false,
 * Loop / For Each has loop / done and WFM Approval has approved / rejected.
 */
export type OutputPort = 'out' | 'true' | 'false' | 'loop' | 'done' | 'approved' | 'rejected';

/** One agent on the Canvas Designer, or the End node. */
export class CanvasNodeComponent {
  /** The agent type in the header, e.g. "Mail Watcher". The End node has none. */
  readonly header: Locator;
  /** The agent name, e.g. "Mail Watcher 1", or "End". */
  readonly title: Locator;
  readonly inputPort: Locator;
  /** Disabled while the workflow is active. */
  readonly configureButton: Locator;
  readonly copyButton: Locator;
  readonly runButton: Locator;
  readonly deleteButton: Locator;

  constructor(readonly root: Locator) {
    this.header = root.locator('.node-header');
    this.title = root.locator('.node-title-row h4, .end-node-title');
    this.inputPort = root.locator('.port-input .port-circle');
    this.configureButton = root.getByTitle('Configure Agent');
    this.copyButton = root.getByTitle('Copy Agent Configuration');
    this.runButton = root.getByTitle('Run Agent Individually');
    this.deleteButton = root.getByTitle(/^Delete (Agent|End Node)$/);
  }

  outputPort(port: OutputPort = 'out'): Locator {
    return port === 'out'
      ? this.root.locator('.port-outputs .port-circle')
      : this.root.locator(`.port-outputs .${port}-port`);
  }
}
