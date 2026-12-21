import { test, expect } from '@fixtures/base.fixture';
import type { AgentSettings } from '@components/business-flow/agent-config.component';
import type {
  CanvasNodeComponent,
  OutputPort,
} from '@components/business-flow/canvas-node.component';
import { BusinessFlowPages } from '@pages/app-pages';
import type {
  AgentName,
  BusinessFlowWorkflowPage,
  CanvasPosition,
} from '@pages/application/businessflow-workflow.page';
import { config } from '@utils/config';
import { uniqueName } from '@utils/data-factory';
import { readTestData } from '@utils/test-data-reader';

interface AgentStep {
  /** Name used by `connections`. */
  id: string;
  agent: AgentName;
  settings?: AgentSettings;
}

interface ConnectionStep {
  from: string;
  to: string;
  port?: OutputPort;
}

/** data/test-data/<env>/workflow.json */
interface WorkflowData {
  agents: AgentStep[];
  connections: ConnectionStep[];
  update: { agents: AgentStep[]; connections: ConnectionStep[] };
}

const DATA = readTestData<WorkflowData>('workflow');

/**
 * The 16 agents need a canvas bigger than the default 1280 x 720 window. Local runs use the
 * maximized window instead (see playwright.config.ts).
 */
if (config.isCI) test.use({ viewport: { width: 1920, height: 1080 } });

/** Builds a workflow on the canvas, keeping the nodes by their id in the test data. */
class FlowBuilder {
  readonly nodes = new Map<string, CanvasNodeComponent>();
  private positions: CanvasPosition[] = [];

  constructor(
    private readonly workflow: BusinessFlowWorkflowPage,
    private readonly flowName: string,
  ) {}

  /** Lays out a grid that fits `count` agents on the visible canvas. */
  async measureCanvas(count: number): Promise<void> {
    this.positions = await this.workflow.gridPositions(count);
  }

  /** Adds each agent, configures it, and connects it to the agents already on the canvas. */
  async add(agents: AgentStep[], connections: ConnectionStep[]): Promise<void> {
    for (const step of agents) {
      await test.step(`Add ${step.agent}`, async () => {
        const node = await this.workflow.addAgent(step.agent, this.slot(this.nodes.size));
        this.nodes.set(step.id, node);
      });

      if (step.settings) {
        await test.step(`Configure ${step.agent}`, async () => {
          await this.workflow.configure(this.node(step.id), this.settings(step.settings ?? {}));
        });
      }
      for (const link of connections.filter(
        (c) => this.nodes.has(c.from) && this.nodes.has(c.to),
      )) {
        if (link.from !== step.id && link.to !== step.id) continue;

        await test.step(`Connect ${link.from}${link.port ? ` (${link.port})` : ''} to ${link.to}`, async () => {
          await this.workflow.connect(this.node(link.from), this.node(link.to), link.port);
        });
      }
    }
  }

  /** Checks the number of agents and connections, and every agent's saved settings. */
  async expectShape(agents: AgentStep[], connections: number): Promise<void> {
    const steps = agents.filter((step) => step.agent !== 'Workflow End');
    await expect(this.workflow.agents).toHaveCount(steps.length);
    await expect(this.workflow.endNodes).toHaveCount(agents.length - steps.length);
    await expect(this.workflow.connections).toHaveCount(connections);
    for (const step of steps.filter((s) => s.settings)) {
      await test.step(`${step.agent} settings were saved`, async () => {
        await this.workflow.expectConfigured(
          this.node(step.id),
          this.settings(step.settings ?? {}),
        );
      });
    }
  }

  node(id: string): CanvasNodeComponent {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`No node "${id}" on the canvas yet`);
    return node;
  }

  private slot(index: number): CanvasPosition {
    const position = this.positions[index];
    if (!position) throw new Error(`No place on the canvas for agent ${index + 1}`);
    return position;
  }

  private settings(settings: AgentSettings): AgentSettings {
    return Object.fromEntries(
      Object.entries(settings).map(([key, value]) => [
        key,
        value === '$flowName' ? this.flowName : value,
      ]),
    );
  }
}

test.describe('Workflow and Recycle Bin', () => {
  // Intentional environment guard, not a disabled test: runs only where data may be changed.
  // eslint-disable-next-line playwright/no-skipped-test
  test.skip(!config.allowDestructive, 'Data-changing tests are disabled for this environment');

  test(
    'Build a flow with every agent, update, delete, restore and delete it permanently',
    { tag: '@regression' },
    async ({ businessFlowPage }) => {
      test.setTimeout(15 * 60_000);
      const { workflow, recycleBin, auditLog } = new BusinessFlowPages(businessFlowPage);
      const flowName = uniqueName('auto-wf');
      const builder = new FlowBuilder(workflow, flowName);
      const created = DATA.agents;
      const updated = [...DATA.agents, ...DATA.update.agents];
      const createdConnections = DATA.connections.length;
      const updatedConnections = createdConnections + DATA.update.connections.length;

      /** Reloads the page and shows the flow again, so that only saved data is checked. */
      const reopen = async (): Promise<void> => {
        await businessFlowPage.reload();
        await workflow.openFromMenu();
        await workflow.openFlow(flowName);
      };

      /**
       * Audit Logs lists the runs of a workflow. The flow is never run, so when it exists it must be
       * in the "Workflow Name" filter with no runs; once deleted it must leave the filter.
       */
      const openAuditLogs = async (): Promise<void> => {
        await auditLog.openFromMenu();
        await auditLog.waitUntilLoaded();
      };
      const expectNotInAuditLogs = async (): Promise<void> => {
        await openAuditLogs();
        await expect(auditLog.workflowOption(flowName)).toHaveCount(0);
      };
      const expectListedInAuditLogs = async (): Promise<void> => {
        await openAuditLogs();
        await expect(auditLog.workflowOption(flowName)).toHaveCount(1);
        await auditLog.filterByWorkflow(flowName);
        await expect(auditLog.emptyMessage).toBeVisible();
        await expect(auditLog.executionCards).toHaveCount(0);
        await auditLog.resetFilters();
      };

      try {
        await test.step('Open the Workflow menu', async () => {
          await workflow.openFromMenu();
          // The update adds agents to the same canvas, so leave room for them too.
          await builder.measureCanvas(DATA.agents.length + DATA.update.agents.length);
        });

        await test.step('Create a new flow', async () => {
          await workflow.createFlow(flowName);
        });

        await test.step('Add, configure and connect every agent, ending with End', async () => {
          await builder.add(DATA.agents, DATA.connections);
        });

        await test.step('Validate the created flow', async () => {
          await reopen();
          await builder.expectShape(created, createdConnections);
        });

        await test.step('Audit Logs: the flow is listed, with no runs', async () => {
          await expectListedInAuditLogs();
          await workflow.openFromMenu();
          await workflow.openFlow(flowName);
        });

        await test.step('Update the flow: add one more agent', async () => {
          await builder.add(DATA.update.agents, DATA.update.connections);
        });

        await test.step('Validate the updated flow', async () => {
          await reopen();
          await builder.expectShape(updated, updatedConnections);
        });

        await test.step('Delete the flow', async () => {
          await workflow.deleteFlow(flowName);
          expect(await workflow.hasFlow(flowName), 'The flow is no longer in the selector').toBe(
            false,
          );
        });

        await test.step('Audit Logs: the deleted flow is no longer listed', async () => {
          await expectNotInAuditLogs();
        });

        await test.step('Restore it from the Recycle Bin', async () => {
          await recycleBin.openFromMenu();
          await expect(recycleBin.row(flowName).root).toBeVisible();
          await recycleBin.restore(flowName);
        });

        await test.step('Validate the restored flow', async () => {
          await workflow.openFromMenu();
          await workflow.openFlow(flowName);
          await expect(workflow.agents).toHaveCount(updated.length - 1);
          await expect(workflow.endNodes).toHaveCount(1);
          await expect(workflow.connections).toHaveCount(updatedConnections);
        });

        await test.step('Audit Logs: the restored flow is listed again, with no runs', async () => {
          await expectListedInAuditLogs();
          await workflow.openFromMenu();
          await workflow.openFlow(flowName);
        });

        await test.step('Delete the flow again', async () => {
          await workflow.deleteFlow(flowName);
        });

        await test.step('Delete it permanently from the Recycle Bin', async () => {
          await recycleBin.openFromMenu();
          await recycleBin.deletePermanently(flowName);
          await workflow.openFromMenu();
          expect(await workflow.hasFlow(flowName), 'The flow is gone for good').toBe(false);
          await expectNotInAuditLogs();
        });
      } finally {
        await test.step('Clean up', async () => {
          // A failed step can leave a window open; reloading closes it.
          await businessFlowPage.reload();
          await workflow.openFromMenu();
          await workflow.deleteFlowIfPresent(flowName);
          await recycleBin.openFromMenu();
          await recycleBin.deletePermanentlyIfPresent(flowName);
        });
      }
    },
  );
});
