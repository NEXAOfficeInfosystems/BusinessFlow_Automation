import { expect, type Locator, type Response } from '@playwright/test';
import {
  AgentConfigComponent,
  type AgentSettings,
} from '@components/business-flow/agent-config.component';
import {
  CanvasNodeComponent,
  type OutputPort,
} from '@components/business-flow/canvas-node.component';
import { BusinessFlowBasePage } from '@pages/base/businessflow-base.page';

/** The entries of the Agent Palette. */
const AUTOSAVE_TIMEOUT = 30_000;
/** How long a palette click may take to put its node on the canvas before it is clicked again. */
const PALETTE_ADD_TIMEOUT = 5_000;
/** At most this long, over all clicks, for a palette agent to appear on the canvas. */
const PALETTE_RETRY_TIMEOUT = 20_000;

export type AgentName =
  | 'Folder Watcher'
  | 'Mail Watcher'
  | 'WhatsApp Receiver'
  | 'AI Text Generator'
  | 'HTTP Client'
  | 'Excel Reader'
  | 'Excel / CSV Writer'
  | 'SQL Agent'
  | 'Mail Sender'
  | 'WhatsApp Sender'
  | 'MS Teams'
  | 'WFM Approval'
  | 'Delay Step'
  | 'Condition Branch'
  | 'Loop / For Each'
  | 'Code / Script Agent'
  | 'Workflow End'
  | 'Formula';

/** A place on the canvas, in pixels from its top left corner. */
export interface CanvasPosition {
  x: number;
  y: number;
}

/** A workflow as the application saved it (GET /api/workflow/<id>). */
export interface SavedWorkflow {
  id: string;
  name: string;
  isActive: boolean;
  nodes: { id: string; name: string; type: string; configJson: string }[];
  connections: { sourceNodeId: string; sourcePort: string; targetNodeId: string }[];
}

/** Every change on the canvas is saved at once with PUT /api/workflow/<id>. */
const WORKFLOW_SAVED = /\/api\/workflow\/[0-9a-f-]{36}$/i;

/**
 * Grid for laying agents out. Nodes are 200 px wide and about 100 px high; the gaps leave room for
 * the connections. The canvas snaps positions to its grid of 20 px.
 */
const GRID = {
  margin: 20,
  columnWidth: 240,
  nodeHeight: 100,
  minRowHeight: 120,
  maxRowHeight: 200,
};
const snap = (value: number): number => Math.floor(value / 20) * 20;

/** Time for configuring one agent, including a retry when the server did not keep a value. */
const CONFIGURE_TIMEOUT = 90_000;
/** Pause before reading a saved configuration the second time. */
const STORED_RECHECK_DELAY = 2_000;

/** Every value in an agent's saved configJson, as text, however deeply nested (rules, rows). */
function configValues(configJson: string | undefined): string[] {
  const leaves = (value: unknown): string[] =>
    value !== null && typeof value === 'object'
      ? Object.values(value).flatMap(leaves)
      : [String(value)];
  try {
    return leaves(JSON.parse(configJson ?? '{}'));
  } catch {
    return [];
  }
}

/**
 * Business Flow Canvas Designer: the workflow selector, the toolbar, the Agent Palette and the
 * canvas. The application saves every change by itself; there is no Save button.
 */
export class BusinessFlowWorkflowPage extends BusinessFlowBasePage {
  protected readonly menu = 'Workflow';
  protected readonly title = 'Canvas Designer';

  // Workflow selector and name
  readonly flowSelector = this.page.locator('.custom-wf-dropdown');
  readonly selectedFlowName = this.flowSelector.locator('.dropdown-selected-label');
  /** Shown while the selector is open. */
  readonly flowOptions = this.flowSelector.locator('.dropdown-list-item');
  readonly flowNameInput = this.page.locator('.wf-title-input');

  // Toolbar
  readonly newFlowButton = this.page.locator('#btn-new-flow');
  readonly hubStatus = this.page.locator('.connection-status-badge');
  /** "Flow: IDLE", "Flow: RUNNING", ... */
  readonly executionStatus = this.page.locator('.execution-status-badge');
  /** Activates or deactivates the workflow's trigger. */
  readonly activeToggle = this.page.locator('#btn-toggle-active');
  readonly webhookButton = this.page.locator('#btn-webhook-trigger');
  readonly scheduleButton = this.page.locator('#btn-workflow-schedule');
  readonly runButton = this.page.locator('#btn-run-flow');
  readonly stopButton = this.page.locator('#btn-stop-flow');
  readonly duplicateButton = this.page.locator('#btn-duplicate-flow');
  readonly exportButton = this.page.locator('#btn-export-flow');
  readonly importButton = this.page.locator('#btn-import-flow');
  readonly deleteFlowButton = this.page.locator('#btn-delete-flow');
  readonly fullScreenButton = this.page.locator('#btn-toggle-fullscreen');

  // Agent Palette
  readonly palette = this.page.locator('aside.node-palette');
  readonly paletteSearch = this.palette.getByPlaceholder('Search agents...');
  readonly paletteListViewButton = this.palette.getByTitle('List view with details');
  readonly paletteIconViewButton = this.palette.getByTitle('Grid view with icons');
  readonly paletteCollapseButton = this.page.locator('.palette-collapse-edge-btn');

  // Canvas
  readonly canvas = this.page.locator('main.canvas-workspace');
  /** Agents, without the End node. */
  readonly agents = this.canvas.locator('.node-card:not(.node-card-end)');
  readonly endNodes = this.canvas.locator('.node-card-end');
  readonly connections = this.canvas.locator('.connection-group');
  readonly config = new AgentConfigComponent(this.page);

  // Execution console at the bottom
  readonly logsDrawer = this.page.locator('footer.logs-drawer');
  readonly logsToggle = this.logsDrawer.locator('.logs-toggle-btn');
  readonly logs = this.logsDrawer.locator('.logs-content pre');

  paletteItem(agent: AgentName): Locator {
    return this.palette
      .locator('.palette-item')
      .filter({ has: this.page.getByRole('heading', { name: agent, exact: true }) });
  }

  flowOption(name: string): Locator {
    return this.flowOptions.filter({
      has: this.page.locator('.dropdown-item-text').getByText(name, { exact: true }),
    });
  }

  /** An agent or End node, by the name shown on it. */
  node(name: string): CanvasNodeComponent {
    return new CanvasNodeComponent(
      this.canvas
        .locator('.node-card')
        .filter({ has: this.page.locator('h4, .end-node-title').getByText(name, { exact: true }) }),
    );
  }

  /**
   * Creates an empty workflow and gives it a name. The application creates it as soon as
   * "New Flow" is clicked, as "My Automation Flow", and then saves the new name. Returns its ID.
   */
  async createFlow(name: string): Promise<string> {
    const created = this.page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' && /\/api\/workflow$/i.test(response.url()),
    );
    await this.newFlowButton.click();
    const response = await created;
    expect(response.ok(), 'The new workflow is created').toBe(true);
    // Rename only once the new workflow is shown, or the default name is kept in front of the new one.
    const { id, name: defaultName } = (await response.json()) as { id: string; name: string };
    await expect(this.flowNameInput).toHaveValue(defaultName);
    await expect(this.selectedFlowName).toHaveText(defaultName);
    await this.rename(name);
    await expect(this.agents).toHaveCount(0);
    return id;
  }

  /** Reads the workflow as saved on the server, with its nodes and connections. */
  async savedFlow(id: string): Promise<SavedWorkflow> {
    const response = await this.page.request.get(this.apiUrl(`workflow/${id}`));
    expect(response.ok(), `Workflow ${id} can be read`).toBe(true);
    return (await response.json()) as SavedWorkflow;
  }

  /**
   * Runs the workflow shown on the canvas once, by hand ("Run Flow"), and waits until it has
   * finished. Returns the execution ID, to find the run in Audit Logs. The workflow does not have
   * to be active.
   */
  async runFlow(timeout = 180_000): Promise<string> {
    const started = this.page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        /\/api\/workflow\/[0-9a-f-]{36}\/execute$/i.test(response.url()),
    );
    await this.runButton.click();
    const response = await started;
    expect(response.ok(), 'The run is started').toBe(true);
    const { executionId } = (await response.json()) as { executionId: string };
    // The badge still says IDLE right after the click, so first wait for it to show the run. A
    // very short run can be over before that is seen: then the badge is already IDLE again.
    await expect(this.executionStatus)
      .not.toContainText('IDLE', { ignoreCase: true, timeout: 10_000 })
      .catch(() => undefined);
    await expect(this.executionStatus).toContainText('IDLE', { ignoreCase: true, timeout });
    return executionId;
  }

  async rename(name: string): Promise<void> {
    await this.saved(async () => {
      await this.flowNameInput.fill(name);
      await this.flowNameInput.press('Enter');
    });
    await expect(this.selectedFlowName).toHaveText(name);
  }

  /** Shows a workflow on the canvas. */
  async openFlow(name: string): Promise<void> {
    await this.flowSelector.click();
    await this.flowOption(name).click();
    await expect(this.selectedFlowName).toHaveText(name);
    await expect(this.flowNameInput).toHaveValue(name);
  }

  /** Whether the workflow is in the selector; closes the selector again. */
  async hasFlow(name: string): Promise<boolean> {
    await this.flowSelector.click();
    await expect(this.flowOptions.first()).toBeVisible();
    const found = (await this.flowOption(name).count()) > 0;
    await this.flowSelector.click();
    await expect(this.flowOptions.first()).toBeHidden();
    return found;
  }

  /**
   * Checks that the workflow is (or, with `listed` false, is no longer) in the selector. The list
   * can lag behind a create, delete or restore, so it is opened again until it agrees.
   */
  async expectFlowListed(name: string, listed = true, timeout = 30_000): Promise<void> {
    await expect
      .poll(() => this.hasFlow(name), {
        message: `"${name}" is ${listed ? '' : 'not '}in the workflow selector`,
        intervals: [1_000, 2_000, 5_000],
        timeout,
      })
      .toBe(listed);
  }

  /**
   * Adds an agent from the palette and drags it to `position`. The palette works by clicking, not
   * by dragging: a clicked agent always appears at the same place, so it is then moved.
   */
  async addAgent(agent: AgentName, position: CanvasPosition): Promise<CanvasNodeComponent> {
    const nodes = this.canvas.locator('.node-card');
    const before = await nodes.evaluateAll((all) =>
      all.map((node) => node.getAttribute('data-node-id')),
    );
    // The canvas sometimes ignores a palette click that comes right after a drag: no node appears
    // and nothing is saved. So click again, but only while no new node is on the canvas, so that
    // an agent is never added twice. An ignored click saves nothing, so the next save is the add.
    const saved = this.nextSave(AUTOSAVE_TIMEOUT + PALETTE_RETRY_TIMEOUT);
    await expect(async () => {
      if ((await nodes.count()) === before.length) await this.paletteItem(agent).click();
      await expect(nodes).toHaveCount(before.length + 1, { timeout: PALETTE_ADD_TIMEOUT });
    }, `${agent} is added to the canvas`).toPass({ timeout: PALETTE_RETRY_TIMEOUT });
    expect((await saved).ok(), 'The workflow is saved').toBe(true);
    const ids = await nodes.evaluateAll((all) =>
      all.map((node) => node.getAttribute('data-node-id')),
    );
    const id = ids.find((nodeId) => !before.includes(nodeId));
    const node = new CanvasNodeComponent(this.canvas.locator(`.node-card[data-node-id="${id}"]`));
    await this.moveNode(node, position);
    return node;
  }

  /**
   * Places for `count` agents in a grid that fits the visible canvas: as many columns as its width
   * allows, and rows spaced to fit its height. A connection can only be drawn between ports in
   * view, so the agents must not need the canvas to scroll (e.g. in a maximized window on a
   * scaled display, where the canvas is lower).
   */
  async gridPositions(count: number): Promise<CanvasPosition[]> {
    const { width, height } = await this.box(this.canvas);
    const columns = Math.max(1, Math.floor((width - GRID.margin) / GRID.columnWidth));
    const rows = Math.ceil(count / columns);
    const fit = rows > 1 ? snap((height - 2 * GRID.margin - GRID.nodeHeight) / (rows - 1)) : 0;
    const rowHeight = Math.min(GRID.maxRowHeight, Math.max(GRID.minRowHeight, fit));
    return Array.from({ length: count }, (_, index) => ({
      x: GRID.margin + (index % columns) * GRID.columnWidth,
      y: GRID.margin + Math.floor(index / columns) * rowHeight,
    }));
  }

  /**
   * Drags a node by its header, so that its top left corner lands on `position`. The canvas snaps
   * nodes to its grid, so use multiples of 20.
   */
  async moveNode(node: CanvasNodeComponent, position: CanvasPosition): Promise<void> {
    const handle = node.root.locator('.node-header, .end-node-content').first();
    const [nodeBox, handleBox, canvasBox] = await Promise.all([
      this.box(node.root),
      this.box(handle),
      this.box(this.canvas),
    ]);
    const grab = { x: handleBox.x + 10, y: handleBox.y + handleBox.height / 2 };
    await this.page.mouse.move(grab.x, grab.y);
    await this.page.mouse.down();
    await this.saved(async () => {
      await this.page.mouse.move(
        canvasBox.x + position.x + (grab.x - nodeBox.x),
        canvasBox.y + position.y + (grab.y - nodeBox.y),
        { steps: 10 },
      );
      await this.page.mouse.up();
    });
    await expect(node.root).toHaveCSS('left', `${position.x}px`);
    await expect(node.root).toHaveCSS('top', `${position.y}px`);
  }

  /** Draws a connection from an output port of `from` to the input of `to`. */
  async connect(
    from: CanvasNodeComponent,
    to: CanvasNodeComponent,
    port: OutputPort = 'out',
  ): Promise<void> {
    const before = await this.connections.count();
    const source = this.centre(await this.box(from.outputPort(port)));
    const target = this.centre(await this.box(to.inputPort));
    const drag = async (release: 'mouse' | 'port'): Promise<void> => {
      await this.page.mouse.move(source.x, source.y);
      await this.page.mouse.down();
      await this.page.mouse.move(target.x, target.y, { steps: 12 });
      // The canvas only connects when the button is released on the input port itself.
      if (release === 'port') await to.inputPort.dispatchEvent('mouseup');
      await this.page.mouse.up();
    };
    await this.saved(async () => {
      await drag('mouse');
      // A connection line drawn over the input port catches the release. Then release on the
      // port element itself.
      const drawn = await expect(this.connections)
        .toHaveCount(before + 1, { timeout: 5_000 })
        .then(() => true)
        .catch(() => false);
      if (!drawn) await drag('port');
    });
    await expect(this.connections).toHaveCount(before + 1);
  }

  /**
   * Opens the Configure window of an agent, applies the settings, saves them and checks that the
   * server stored them. A form can show a value that the application never took (Folder Watcher's
   * "File Pattern Filter" was saved as "*.*" in CI while the form showed "*.csv"), so the saved
   * workflow is read back. If a value is missing, the agent is configured again, typing key by key.
   */
  async configure(node: CanvasNodeComponent, settings: AgentSettings): Promise<void> {
    let attempt = 0;
    await expect(async () => {
      attempt++;
      await this.closeConfigIfOpen();
      await this.openConfig(node);
      const typed = await this.config.fill(settings, { typeKeys: attempt > 1 });
      // The window can apply its defaults after opening: check nothing was reset before saving.
      await this.config.expectValues(settings);
      const saved = await this.saved(() => this.config.save());
      await this.expectStoredOnServer(saved, node, typed);
    }).toPass({ intervals: [2_000], timeout: CONFIGURE_TIMEOUT });
  }

  /**
   * Checks that the agent's saved configuration holds every typed value. Reads it twice, a moment
   * apart: an older save that is still on its way could otherwise overwrite it unseen.
   */
  private async expectStoredOnServer(
    saved: Response,
    node: CanvasNodeComponent,
    typed: string[],
  ): Promise<void> {
    if (typed.length === 0) return;
    const flowId = new URL(saved.url()).pathname.split('/').pop() ?? '';
    const nodeId = await node.root.getAttribute('data-node-id');
    for (const pause of [0, STORED_RECHECK_DELAY]) {
      await new Promise((settle) => setTimeout(settle, pause));
      const stored = (await this.savedFlow(flowId)).nodes.find((n) => n.id === nodeId);
      const values = configValues(stored?.configJson);
      const missing = typed.filter((value) => !values.includes(value));
      expect(
        missing,
        `${stored?.name ?? nodeId} as saved on the server: ${stored?.configJson ?? 'not found'}`,
      ).toEqual([]);
    }
  }

  /** Closes a Configure window left open by a failed attempt. */
  private async closeConfigIfOpen(): Promise<void> {
    if (await this.config.root.isVisible()) await this.config.close();
  }

  /** Opens the Configure window of an agent, checks the settings and closes it unchanged. */
  async expectConfigured(node: CanvasNodeComponent, settings: AgentSettings): Promise<void> {
    await this.openConfig(node);
    try {
      await this.config.expectValues(settings);
    } finally {
      // Close even when a value is wrong: an open window covers the canvas, and every later
      // click on it would time out.
      await this.config.close();
    }
  }

  async openConfig(node: CanvasNodeComponent): Promise<AgentConfigComponent> {
    await node.configureButton.click();
    await expect(this.config.root).toBeVisible();
    // The agent name is filled in with the rest of the form: once it shows, the form is loaded.
    await expect(this.config.agentNameInput).not.toHaveValue('');
    return this.config;
  }

  /** Deletes the workflow shown on the canvas, after checking its name; it goes to the Recycle Bin. */
  async deleteFlow(name: string): Promise<void> {
    await expect(this.flowNameInput).toHaveValue(name);
    await this.deleteFlowButton.click();
    await this.dialog.accept('Delete Workflow');
    await expect(this.selectedFlowName).not.toHaveText(name);
  }

  /** Cleanup: moves the workflow to the Recycle Bin if it still exists. */
  async deleteFlowIfPresent(name: string): Promise<void> {
    if (!(await this.hasFlow(name))) return;
    await this.openFlow(name);
    await this.deleteFlow(name);
  }

  /**
   * The next workflow save. Start waiting before the action that saves. If the caller fails before
   * awaiting it, its timeout is not reported as a second, unhandled error.
   */
  private nextSave(timeout: number): Promise<Response> {
    const response = this.page.waitForResponse(
      (candidate) => candidate.request().method() === 'PUT' && WORKFLOW_SAVED.test(candidate.url()),
      { timeout },
    );
    response.catch(() => undefined);
    return response;
  }

  private apiUrl(path: string): string {
    return `${new URL(this.page.url()).origin}/OISBusinessFlow/api/${path}`;
  }

  /** Runs `action` and waits until the application has saved the workflow. */
  /** The autosave of a busy canvas on QA can take well over the usual 15 s. */
  private async saved(action: () => Promise<void>, timeout = AUTOSAVE_TIMEOUT): Promise<Response> {
    const response = this.nextSave(timeout);
    await action();
    const saved = await response;
    expect(saved.ok(), 'The workflow is saved').toBe(true);
    return saved;
  }

  private async box(
    locator: Locator,
  ): Promise<{ x: number; y: number; width: number; height: number }> {
    const box = await locator.boundingBox();
    if (!box) throw new Error(`Not visible on the canvas: ${locator}`);
    return box;
  }

  private centre(box: { x: number; y: number; width: number; height: number }): CanvasPosition {
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }
}
