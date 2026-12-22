import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import * as allure from 'allure-js-commons';
import { test, expect } from '@fixtures/base.fixture';
import type { AgentSettings } from '@components/business-flow/agent-config.component';
import type {
  CanvasNodeComponent,
  OutputPort,
} from '@components/business-flow/canvas-node.component';
import { BusinessFlowPages } from '@pages/app-pages';
import type { RunSummary } from '@pages/application/businessflow-auditlog.page';
import type {
  ConfigurationTab,
  ProfileData,
  ProfileTab,
} from '@pages/application/businessflow-configuration.page';
import type { AgentName, SavedWorkflow } from '@pages/application/businessflow-workflow.page';
import { config } from '@utils/config';
import { readProfileSecrets } from '@utils/profile-secrets';
import { attachScreenshot } from '@utils/screenshot';
import { readTestData } from '@utils/test-data-reader';

// ---------------------------------------------------------------------------------------------
// Test data: data/test-data/<env>/e2e.json
// ---------------------------------------------------------------------------------------------

interface ProfilePlan {
  name: string;
  create: Record<string, string | number | boolean>;
  update: Record<string, string | number | boolean>;
  secrets: string[];
}

interface AgentPlan {
  id: string;
  agent: AgentName;
  settings?: AgentSettings;
}

interface ConnectionPlan {
  from: string;
  to: string;
  port?: OutputPort;
}

interface E2EData {
  workflowName: string;
  profiles: Record<ProfileTab, ProfilePlan>;
  agents: AgentPlan[];
  connections: ConnectionPlan[];
  update: Record<string, AgentSettings>;
  run: { executed: string[]; notExecuted: string[] };
}

const DATA = readTestData<E2EData>('e2e');
const PROFILE_TABS = Object.keys(DATA.profiles) as ProfileTab[];
const ALL_TABS: ConfigurationTab[] = [...PROFILE_TABS, 'System Settings'];
/** Email templates have no connection to test. */
const TESTABLE_TABS = PROFILE_TABS.filter((tab) => tab !== 'Email Templates');
/**
 * Fields the application does not store, so they cannot be checked after reopening: the Mail form
 * derives "Requires Authentication" from whether a password is saved (shown on when there is none).
 */
const NOT_STORED = new Set(['requiresAuthentication']);
const stored = (values: Record<string, string | number | boolean>): typeof values =>
  Object.fromEntries(Object.entries(values).filter(([key]) => !NOT_STORED.has(key)));
const TRIGGERS = new Set(['FolderWatcher', 'MailWatcher', 'WhatsAppReceiver']);
/** A working connection reads e.g. "✓ Connected successfully ...". */
const CONNECTED = /^✓/;

const DESCRIPTION = [
  'New-joiner onboarding, end to end, in one session:',
  '',
  '1. **Configuration**: create, update and connection-test one profile on every tab.',
  '2. **Workflow**: build a flow with all 18 agents, configure and connect them through to End,',
  '   update it and check that everything was saved.',
  '3. **Run**: run the flow; Audit Logs must show SUCCESS with exactly the planned agents.',
  '4. **Delete and restore**: delete, restore from the Recycle Bin, run again, delete again.',
  '5. **Cleanup and Audit Logs**: delete the profiles of this run and check the recorded runs.',
  '6. **Log out**: log out of Business Flow; its tab closes and the Suite dashboard is shown.',
  '',
  'Only records named `<name>-AUTO-<run suffix>` are created, changed or deleted.',
].join('\n');

test.use({
  // The 18 agents need a canvas bigger than the default 1280 x 720 window. Local runs use the
  // maximized window instead (see playwright.config.ts).
  ...(config.isCI ? { viewport: { width: 1920, height: 1080 } } : {}),
  // Local runs have no retries, so keep the trace whenever this long test fails.
  trace: 'retain-on-failure',
});

// ---------------------------------------------------------------------------------------------
// Stage runner and execution report
// ---------------------------------------------------------------------------------------------

type Outcome = 'Passed' | 'Failed' | 'Blocked' | 'Not recorded';

interface ReportLine {
  area: string;
  item: string;
  outcome: Outcome;
  details: string;
}

/**
 * Runs the stages in order without stopping at a failure. Every stage and every item is an Allure
 * step; a failing one gets a screenshot of that moment. A stage whose prerequisite did not pass,
 * and an item that cannot run, is shown as a skipped step and reported as Blocked. The test fails
 * at the end if any stage or item failed.
 */
class E2ERun {
  readonly stages: ReportLine[] = [];
  readonly items: ReportLine[] = [];
  private readonly passed = new Set<number>();

  constructor(private readonly page: Page) {}

  async stage(
    number: number,
    title: string,
    needs: number[],
    body: () => Promise<string | void>,
  ): Promise<void> {
    const item = `${number}. ${title}`;
    const step = `Stage ${String(number).padStart(2, '0')} · ${title}`;
    const missing = needs.filter((need) => !this.passed.has(need));
    if (missing.length > 0) {
      const reason = `Needs stage ${missing.join(', ')}`;
      await this.skipped(`${step} (blocked: ${reason.toLowerCase()})`);
      this.stages.push({ area: 'Stage', item, outcome: 'Blocked', details: reason });
      return;
    }
    try {
      const details = await test.step(step, () => this.withFailureEvidence(step, body));

      this.stages.push({ area: 'Stage', item, outcome: 'Passed', details: details ?? '' });
      this.passed.add(number);
    } catch (error) {
      this.stages.push({ area: 'Stage', item, outcome: 'Failed', details: firstLine(error) });
      // A failure can leave a dialog or form open: start the next stage from a clean page.
      await this.page.reload().catch(() => undefined);
    }
  }

  /** Runs one item of a stage; a failure is recorded and the stage goes on with the next item. */
  async check(area: string, item: string, body: () => Promise<string | void>): Promise<boolean> {
    const step = `${area} · ${item}`;
    try {
      const details = await test.step(step, () => this.withFailureEvidence(step, body));

      this.record(area, item, 'Passed', details ?? '');
      return true;
    } catch (error) {
      this.record(area, item, 'Failed', firstLine(error));
      return false;
    }
  }

  /** An item that cannot run, e.g. a connection test without its secret. */
  async block(area: string, item: string, reason: string): Promise<void> {
    await this.skipped(`${area} · ${item} (blocked: ${reason})`);
    this.record(area, item, 'Blocked', reason);
  }

  /** Attaches a screenshot of the page, or of `target` only, to the running step. */
  evidence(name: string, target?: Locator): Promise<void> {
    return attachScreenshot(this.page, name, target);
  }

  record(area: string, item: string, outcome: Outcome, details = ''): void {
    this.items.push({ area, item, outcome, details });
  }

  /** Throws when an item of `area` failed, so that its stage fails too. */
  assertArea(area: string): string {
    const lines = this.items.filter((line) => line.area === area);
    const failed = lines.filter((line) => line.outcome === 'Failed');
    if (failed.length > 0) {
      throw new Error(
        `${failed.length} of ${lines.length} failed: ${failed.map((l) => l.item).join(', ')}`,
      );
    }
    const blocked = lines.filter((line) => line.outcome === 'Blocked').length;
    return `${lines.length - blocked} passed${blocked ? `, ${blocked} blocked` : ''}`;
  }

  failures(): string[] {
    return [...this.stages, ...this.items]
      .filter((line) => line.outcome === 'Failed')
      .map((line) => `${line.area} / ${line.item}: ${line.details}`);
  }

  markdown(names: Record<string, string>): string {
    const count = (outcome: Outcome): number =>
      this.stages.filter((line) => line.outcome === outcome).length;
    const table = (lines: ReportLine[]): string =>
      [
        '| Area | Item | Result | Details |',
        '| --- | --- | --- | --- |',
        ...lines.map(
          (l) => `| ${l.area} | ${l.item} | ${l.outcome} | ${l.details.replace(/\|/g, '/')} |`,
        ),
      ].join('\n');
    return [
      '# Business Flow E2E execution report',
      '',
      `Run: ${new Date().toISOString()} on ${config.env} (${config.baseUrl})`,
      '',
      '## Records created by this run',
      '',
      ...Object.entries(names).map(([what, name]) => `- ${what}: \`${name}\``),
      '',
      '## Summary',
      '',
      `Stages: ${this.stages.length} | Passed: ${count('Passed')} | Failed: ${count('Failed')} | Blocked: ${count('Blocked')}`,
      '',
      '## Stages',
      '',
      table(this.stages),
      '',
      '## Details',
      '',
      table(this.items),
      '',
      'Screenshots of every step, and the trace of a failed run, are in the Allure report.',
      '',
    ].join('\n');
  }

  /** Runs `body`; when it fails, attaches a screenshot of that moment to the step, then rethrows. */
  private async withFailureEvidence<T>(step: string, body: () => Promise<T>): Promise<T> {
    try {
      return await body();
    } catch (error) {
      await this.evidence(`FAILED · ${step}`).catch(() => undefined);
      throw error;
    }
  }

  private skipped(step: string): Promise<void> {
    return test.step(step, (info) => info.skip());
  }
}

/** Playwright colours its messages with ANSI codes; the report is plain text. */
const ANSI_COLOUR = new RegExp(`${String.fromCharCode(27)}\\[\\d+m`, 'g');

/** The first line of an error, plus its "Expected:" / "Received:" lines so the report shows why. */
function firstLine(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const lines = text.replace(ANSI_COLOUR, '').split('\n');
  const values = lines
    .map((line) => line.trim())
    .filter((line) => /^(Expected|Received):/.test(line));
  return [lines[0], ...values].join(' | ');
}

/** Why two sorted lists of profile names differ, e.g. "added: A, B; missing: C". */
function nameDifference(before: string[], after: string[]): string {
  const added = after.filter((name) => !before.includes(name));
  const missing = before.filter((name) => !after.includes(name));
  return [
    added.length > 0 && `added: ${added.join(', ')}`,
    missing.length > 0 && `missing: ${missing.join(', ')}`,
  ]
    .filter(Boolean)
    .join('; ');
}

/** One agent of each kind, so the application names it "<agent> 1". */
function nodeName(id: string): string {
  return `${DATA.agents.find((agent) => agent.id === id)?.agent} 1`;
}

/** The canvas node added for an agent of the plan; fails when it was never added. */
function requireNode(nodes: Map<string, CanvasNodeComponent>, id: string): CanvasNodeComponent {
  const found = nodes.get(id);
  if (!found) throw new Error(`Agent "${id}" is not on the canvas`);
  return found;
}

/** Report label of a connection, e.g. "Branch 1 (true) → End". */
function connectionLabel(link: ConnectionPlan): string {
  const port = link.port ? ` (${link.port})` : '';
  const target = link.to === 'end' ? 'End' : nodeName(link.to);
  return `${nodeName(link.from)}${port} → ${target}`;
}

/**
 * The connection rules the application enforces, plus: every agent but a trigger has an input.
 * Returns the problems found; an empty list means the flow is fully connected.
 */
function connectionProblems(saved: SavedWorkflow): string[] {
  const out = (id: string, port?: string): boolean =>
    saved.connections.some((c) => c.sourceNodeId === id && (!port || c.sourcePort === port));
  const problems: string[] = [];
  for (const n of saved.nodes) {
    const hasInput = saved.connections.some((c) => c.targetNodeId === n.id);
    if (!TRIGGERS.has(n.type) && !hasInput) problems.push(`${n.name} has no input`);
    if (n.type === 'WorkflowEnd') {
      if (out(n.id)) problems.push(`${n.name} must not have an output`);
    } else if (n.type === 'Branch') {
      if (!out(n.id, 'true') || !out(n.id, 'false'))
        problems.push(`${n.name} needs true and false`);
    } else if (n.type === 'WfmAgent') {
      if (!out(n.id, 'approved') || !out(n.id, 'rejected'))
        problems.push(`${n.name} needs approved and rejected`);
    } else if (n.type === 'LoopIterator') {
      if (!out(n.id, 'loop') || !out(n.id, 'done')) problems.push(`${n.name} needs loop and done`);
    } else if (!out(n.id)) {
      problems.push(`${n.name} has no output`);
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// The test
// ---------------------------------------------------------------------------------------------

test.describe('Business Flow E2E', () => {
  // Intentional environment guard, not a disabled test: runs only where data may be changed.
  // eslint-disable-next-line playwright/no-skipped-test
  test.skip(!config.allowDestructive, 'Data-changing tests are disabled for this environment');

  test(
    'Configurations, workflow with every agent, run, delete / restore, cleanup and Audit Logs',
    { tag: ['@e2e', '@smoke', '@regression'] },
    async ({ businessFlowPage: page }) => {
      test.setTimeout(45 * 60_000);
      const { configuration, workflow, recycleBin, auditLog } = new BusinessFlowPages(page);
      const run = new E2ERun(page);

      // One suffix per run, shared by every record it creates.
      const suffix = Date.now().toString(36).toUpperCase();
      const named = (base: string): string => `${base}-AUTO-${suffix}`;
      const profileName = Object.fromEntries(
        PROFILE_TABS.map((tab) => [tab, named(DATA.profiles[tab].name)]),
      ) as Record<ProfileTab, string>;
      const flowName = named(DATA.workflowName);
      const secrets = Object.fromEntries(
        PROFILE_TABS.map((tab) => [tab, readProfileSecrets(tab, DATA.profiles[tab].secrets)]),
      ) as Record<ProfileTab, ReturnType<typeof readProfileSecrets>>;
      const createdProfiles = new Set<ProfileTab>();
      const existingProfiles = new Map<ProfileTab, string[]>();

      // Allure: where the test belongs, what it covers, and which records this run created. The
      // run-specific values are excluded from Allure's history, so runs still count as one test.
      await allure.epic('Business Flow');
      await allure.feature('End-to-End');
      await allure.story('New-joiner onboarding: configurations to Audit Logs');
      await allure.owner('QA Team');
      await allure.severity(allure.Severity.CRITICAL);
      await allure.description(DESCRIPTION);
      await allure.parameter('Environment', config.env);
      await allure.parameter('Run suffix', suffix, { excluded: true });
      await allure.parameter('Workflow', flowName, { excluded: true });

      /** Replaces {mail}, {flow}, ... in agent settings by this run's names. */
      const tokens: Record<string, string> = {
        mail: profileName['Mail Accounts'],
        whatsApp: profileName['WhatsApp Profiles'],
        template: profileName['Email Templates'],
        database: profileName['Database Connections'],
        teams: profileName['MS Teams'],
        flow: flowName,
        suffix,
      };
      const resolve = (settings: AgentSettings = {}): AgentSettings =>
        Object.fromEntries(
          Object.entries(settings).map(([key, value]) => [
            key,
            typeof value === 'string'
              ? value.replace(/\{(\w+)\}/g, (all, token: string) => tokens[token] ?? all)
              : value,
          ]),
        );
      const settingsAfterUpdate = (id: string, settings?: AgentSettings): AgentSettings =>
        resolve({ ...settings, ...DATA.update[id] });

      let flowId = '';
      const nodes = new Map<string, CanvasNodeComponent>();
      const node = (id: string): CanvasNodeComponent => requireNode(nodes, id);
      const runIds: string[] = [];
      /** The runs Audit Logs lists for the flow while it is active (a deleted flow cannot be filtered). */
      let recordedRuns: RunSummary[] = [];

      const profileNamesOn = async (tab: ProfileTab): Promise<string[]> => {
        await configuration.openTab(tab);
        await configuration.waitForProfileList();
        return (
          await configuration.profileCards
            .locator('.profile-info')
            .getByRole('heading')
            .allInnerTexts()
        )
          .map((name) => name.trim())
          .sort();
      };

      /** Shows the flow on the canvas (again, if a failed stage reloaded the page). */
      const showFlow = async (): Promise<void> => {
        await workflow.openFromMenu();
        await workflow.openFlow(flowName);
      };

      /** Reloads the page and shows the flow, so that only what was saved is checked. */
      const reopenFlow = async (): Promise<void> => {
        await page.reload();
        await workflow.openFromMenu();
        await workflow.openFlow(flowName);
      };

      /** The connection rules the application enforces, plus: every agent but a trigger has an input. */
      const expectFullyConnected = (saved: SavedWorkflow): string => {
        expect(connectionProblems(saved), 'Disconnected agents or incomplete connections').toEqual(
          [],
        );
        return `${saved.nodes.length} nodes, ${saved.connections.length} connections, none disconnected`;
      };

      /** Checks the canvas, the saved structure and every agent's settings. */
      const validateFlow = async (area: string, afterUpdate: boolean): Promise<string> => {
        const structure = await test.step(`${area} · Nodes and connections`, async () => {
          await expect(workflow.agents).toHaveCount(DATA.agents.length - 1);
          await expect(workflow.endNodes).toHaveCount(1);
          await expect(workflow.connections).toHaveCount(DATA.connections.length);
          const result = expectFullyConnected(await workflow.savedFlow(flowId));
          await run.evidence(`${area}: ${result}`, workflow.canvas);
          return result;
        });

        for (const agent of DATA.agents.filter((a) => a.settings)) {
          await run.check(area, `${agent.agent} settings`, async () => {
            await workflow.expectConfigured(
              node(agent.id),
              afterUpdate ? settingsAfterUpdate(agent.id, agent.settings) : resolve(agent.settings),
            );
          });
        }
        run.assertArea(area);
        return structure;
      };

      /** Runs the flow and checks the run in Audit Logs: status and the path it took. */
      const runAndValidate = async (area: string): Promise<string> => {
        const executionId = await test.step(`${area} · Run the flow`, async () => {
          const id = await workflow.runFlow();
          await run.evidence(`${area}: flow finished (run ${id.slice(0, 8)})`);
          return id;
        });

        runIds.push(executionId);

        const timeline = await test.step(`${area} · Open the run in Audit Logs`, async () => {
          await auditLog.openFromMenu();
          await auditLog.waitUntilLoaded();
          await auditLog.filterByWorkflow(flowName);
          await expect(auditLog.executionById(executionId).status).toHaveText(/success/i);
          const nodesRun = await auditLog.openRun(executionId);
          await run.evidence(`${area}: run ${executionId.slice(0, 8)} SUCCESS with its timeline`);
          return nodesRun;
        });

        for (const id of DATA.run.executed) {
          await run.check(area, `Ran ${nodeName(id)}`, async () => {
            expect(timeline, `${nodeName(id)} ran`).toContain(nodeName(id));
          });
        }
        for (const id of DATA.run.notExecuted) {
          await run.check(area, `Did not reach ${nodeName(id)}`, async () => {
            expect(timeline, `${nodeName(id)} must not run`).not.toContain(nodeName(id));
          });
        }
        run.assertArea(area);
        const status = (await auditLog.detail.status.innerText()).trim();
        await auditLog.resetFilters();
        return `Run ${executionId.slice(0, 8)}: ${status}, ${timeline.length} timeline steps`;
      };

      /** Audit Logs lists existing workflows in its filter; a deleted one is not offered. */
      const expectInAuditFilter = async (listed: boolean): Promise<void> => {
        await auditLog.openFromMenu();
        await auditLog.waitUntilLoaded();
        await expect(auditLog.workflowOption(flowName)).toHaveCount(listed ? 1 : 0);
        await run.evidence(
          `Audit Logs: workflow ${listed ? 'offered' : 'not offered'} in the filter`,
        );
      };

      try {
        // ======================================================== Phase 1: Configuration
        await run.stage(1, 'Validate all Configuration types', [], async () => {
          await configuration.openFromMenu();
          for (const tab of ALL_TABS) await expect(configuration.tab(tab)).toBeVisible();
          await run.evidence('Configuration: all tabs');
          for (const tab of PROFILE_TABS) existingProfiles.set(tab, await profileNamesOn(tab));
          return `${ALL_TABS.length} tabs; existing profiles recorded to prove they are not changed`;
        });

        await run.stage(2, 'Add all Configurations', [1], async () => {
          for (const tab of PROFILE_TABS) {
            const plan = DATA.profiles[tab];
            const name = profileName[tab];
            await run.check('Create profile', `${tab} · ${name}`, async () => {
              // Recorded before any check, so that cleanup removes it whatever happens next.
              createdProfiles.add(tab);
              await configuration.addProfile(tab, {
                ...plan.create,
                ...secrets[tab].values,
                name,
              } as ProfileData[typeof tab] & { name: string });
              const card = configuration.profile(name).root;
              await expect(card, 'Listed on its tab').toBeVisible();
              await configuration.expectProfileSaved(tab, name, { ...stored(plan.create), name });
              await run.evidence(`${tab}: profile created`, card);
              return tab;
            });
          }
          return run.assertArea('Create profile');
        });

        await run.stage(3, 'Update all Configurations', [2], async () => {
          for (const tab of PROFILE_TABS) {
            const plan = DATA.profiles[tab];
            await run.check('Update profile', `${tab} · ${profileName[tab]}`, async () => {
              // MS Teams has no other field than its webhook URL, which is saved again.
              const changes =
                tab === 'MS Teams' ? { ...plan.update, ...secrets[tab].values } : plan.update;
              await configuration.updateProfile(
                tab,
                profileName[tab],
                changes as ProfileData[typeof tab],
              );
              await configuration.expectProfileSaved(tab, profileName[tab], {
                ...stored({ ...plan.create, ...plan.update }),
                name: profileName[tab],
              });
              await run.evidence(
                `${tab}: profile updated`,
                configuration.profile(profileName[tab]).root,
              );
              return Object.keys(changes).join(', ') || 'saved again';
            });
          }
          return run.assertArea('Update profile');
        });

        await run.stage(4, 'Test all Configuration connections', [3], async () => {
          for (const tab of TESTABLE_TABS) {
            const item = `${tab} · ${profileName[tab]}`;
            if (secrets[tab].missing.length > 0) {
              await run.block('Test connection', item, `set ${secrets[tab].missing.join(', ')}`);
              continue;
            }
            await run.check('Test connection', item, async () => {
              const result = await configuration.testConnection(tab, profileName[tab]);
              await run.evidence(
                `${tab}: connection test result`,
                configuration.profile(profileName[tab]).root,
              );
              expect(result).toMatch(CONNECTED);
              return result;
            });
          }
          return run.assertArea('Test connection');
        });

        // ======================================================== Phase 2: Workflow build and run
        await run.stage(5, 'Create a new Workflow', [], async () => {
          await workflow.openFromMenu();
          flowId = await workflow.createFlow(flowName);
          expect(await workflow.hasFlow(flowName), 'Listed in the workflow selector').toBe(true);
          await run.evidence(`Workflow created: ${flowName}`);
          return `${flowName} (${flowId})`;
        });

        await run.stage(6, 'Add all Agents', [5], async () => {
          const positions = await workflow.gridPositions(DATA.agents.length);
          for (const [index, plan] of DATA.agents.entries()) {
            await run.check('Add agent', plan.agent, async () => {
              nodes.set(plan.id, await workflow.addAgent(plan.agent, positions[index]));
              await expect(node(plan.id).title).toHaveText(
                plan.agent === 'Workflow End' ? 'End' : nodeName(plan.id),
              );
            });
          }
          await run.evidence(`Canvas: ${nodes.size} agents added`, workflow.canvas);
          return run.assertArea('Add agent');
        });

        await run.stage(7, 'Configure all Agents', [6], async () => {
          await showFlow();
          for (const plan of DATA.agents.filter((agent) => agent.settings)) {
            await run.check('Configure agent', plan.agent, async () => {
              await workflow.configure(node(plan.id), resolve(plan.settings));
            });
          }
          await run.evidence('Canvas: agents configured', workflow.canvas);
          return run.assertArea('Configure agent');
        });

        const toEnd = DATA.connections.filter((c) => c.to === 'end');
        const between = DATA.connections.filter((c) => c.to !== 'end');
        const connect = async (area: string, links: ConnectionPlan[]): Promise<string> => {
          await showFlow();
          for (const link of links) {
            await run.check(area, connectionLabel(link), async () => {
              await workflow.connect(node(link.from), node(link.to), link.port);
            });
          }
          await run.evidence(`Canvas: ${area.toLowerCase()}s made`, workflow.canvas);
          return run.assertArea(area);
        };

        await run.stage(8, 'Connect all Agents sequentially', [6], () =>
          connect('Agent connection', between),
        );

        await run.stage(9, 'Connect the final Agents to the End node', [6], () =>
          connect('End connection', toEnd),
        );

        await run.stage(10, 'Save and validate the complete Workflow', [7, 8, 9], async () => {
          await reopenFlow();
          return validateFlow('Saved workflow', false);
        });

        await run.stage(11, 'Update the Workflow and verify persistence', [10], async () => {
          for (const [id, changes] of Object.entries(DATA.update)) {
            await run.check('Update agent', nodeName(id), async () => {
              await workflow.configure(node(id), resolve(changes));
              return Object.keys(changes).join(', ');
            });
          }
          run.assertArea('Update agent');
          await reopenFlow();
          return validateFlow('Updated workflow', true);
        });

        await run.stage(12, 'Run the Workflow and validate the execution', [10], async () => {
          await workflow.openFromMenu();
          await workflow.openFlow(flowName);
          const result = await runAndValidate('First run');
          await run.check('Audit Log', 'Workflow listed in the filter after creation', () =>
            expectInAuditFilter(true),
          );
          return result;
        });

        // ======================================================== Phase 3: Delete and restore
        await run.stage(13, 'Delete the Workflow', [5], async () => {
          await workflow.openFromMenu();
          await workflow.openFlow(flowName);
          await workflow.deleteFlow(flowName);
          expect(await workflow.hasFlow(flowName), 'Removed from the workflow selector').toBe(
            false,
          );
          await run.evidence('Workflow deleted: no longer in the workflow list');
          await run.check('Audit Log', 'Deleted workflow leaves the filter', () =>
            expectInAuditFilter(false),
          );
        });

        await run.stage(14, 'Find the Workflow in the Recycle Bin', [13], async () => {
          await recycleBin.openFromMenu();
          const row = recycleBin.row(flowName);
          await expect(row.root).toBeVisible();
          await expect(row.root).toHaveCount(1);
          await expect(row.deletedDate).not.toBeEmpty();
          await run.evidence('Recycle Bin: the deleted workflow', row.root);
          return `Deleted ${(await row.deletedDate.innerText()).trim()}`;
        });

        await run.stage(15, 'Restore the Workflow', [14], async () => {
          await recycleBin.restore(flowName);
          await workflow.openFromMenu();
          expect(await workflow.hasFlow(flowName), 'Back in the workflow selector').toBe(true);
          await run.evidence('Workflow restored: back in the workflow list');
          await run.check('Audit Log', 'Restored workflow is back in the filter', () =>
            expectInAuditFilter(true),
          );
        });

        // A successful run proves the restored flow is intact: the application only runs a flow
        // whose agents and connections are complete, and the timeline must follow the plan.
        await run.stage(16, 'Run the restored Workflow', [10, 15], async () => {
          await workflow.openFromMenu();
          await workflow.openFlow(flowName);
          await run.evidence('Restored workflow on the canvas', workflow.canvas);
          const result = await runAndValidate('Run after restore');

          // Other workflows on QA run every few seconds, so the flow's runs are read by its filter.
          await test.step('Audit Logs · Read the runs of this workflow', async () => {
            await auditLog.filterByWorkflow(flowName);
            recordedRuns = await auditLog.findRuns(flowName);
            await run.evidence(`Audit Logs: ${recordedRuns.length} runs of ${flowName}`);
            await auditLog.resetFilters();
          });

          return result;
        });

        await run.stage(17, 'Delete the Workflow again', [15], async () => {
          await workflow.openFromMenu();
          await workflow.openFlow(flowName);
          await workflow.deleteFlow(flowName);
          expect(await workflow.hasFlow(flowName), 'Removed from the workflow selector').toBe(
            false,
          );
          await recycleBin.openFromMenu();
          const row = recycleBin.row(flowName).root;
          await expect(row, 'Kept in the Recycle Bin').toBeVisible();
          await run.evidence('Recycle Bin: workflow left here, as agreed', row);
          return 'Left in the Recycle Bin, as agreed';
        });

        // ======================================================== Phase 4: Cleanup and Audit Logs
        await run.stage(18, 'Delete all Configurations created by the run', [2], async () => {
          await configuration.openFromMenu();
          for (const tab of PROFILE_TABS.filter((t) => createdProfiles.has(t))) {
            const deleted = await run.check(
              'Delete profile',
              `${tab} · ${profileName[tab]}`,
              async () => {
                await configuration.deleteProfile(tab, profileName[tab]);
                await expect(configuration.profile(profileName[tab]).root).toBeHidden();
                await run.evidence(`${tab}: profile deleted`);
              },
            );
            if (deleted) createdProfiles.delete(tab);
          }
          for (const tab of PROFILE_TABS) {
            await run.check('Existing data untouched', tab, async () => {
              const before = existingProfiles.get(tab) ?? [];
              const after = await profileNamesOn(tab);
              expect(after, nameDifference(before, after)).toEqual(before);
            });
          }
          run.assertArea('Existing data untouched');
          return run.assertArea('Delete profile');
        });

        await run.stage(19, 'Validate the Audit Log', [12, 16], async () => {
          await auditLog.openFromMenu();
          await auditLog.waitUntilLoaded();
          const runs = recordedRuns;
          await run.check('Audit Log', 'Every run is recorded once', async () => {
            const recorded = runs.map((r) => r.shortId).sort();
            expect(recorded).toEqual(runIds.map((id) => id.slice(0, 8)).sort());
            return runs.map((r) => `${r.shortId} ${r.status} ${r.startDate}`).join('; ');
          });
          await run.check('Audit Log', 'Every run succeeded', async () => {
            for (const r of runs) expect(r.status, r.shortId).toMatch(/success/i);
          });
          await run.check('Audit Log', 'Deleted workflow is not offered in the filter', () =>
            expectInAuditFilter(false),
          );
          run.record(
            'Audit Log',
            'Runs of the deleted workflow',
            'Not recorded',
            'Once a workflow is deleted, Audit Logs and its history API no longer list its runs',
          );
          for (const action of [
            'Configuration created / updated / connection tested / deleted',
            'Workflow created / updated / deleted / restored',
            'Agent added / configured / connected',
            'Performed by (user) and previous / new values',
          ]) {
            run.record(
              'Audit Log',
              action,
              'Not recorded',
              'Audit Logs only lists workflow runs (Execution History)',
            );
          }
          return run.assertArea('Audit Log');
        });
      } finally {
        await test.step('Clean up what is left of this run', async () => {
          await page.reload();
          await workflow.openFromMenu();
          // The agreed end state is "in the Recycle Bin", so a leftover workflow is only deleted.
          await workflow.deleteFlowIfPresent(flowName);
          await configuration.openFromMenu();
          for (const tab of createdProfiles) {
            await configuration.openTab(tab);
            // The tab loads its list after opening, so give the card a moment to appear.
            await configuration.profile(profileName[tab]).deleteIfPresent(10_000);
          }
        });

        //Once the Logout Bug Fix is deployed, uncomment the following code to log out of Business Flow and verify that the Suite dashboard is shown.
        // Also restore the import: import { SuiteDashboardPage } from '@pages/application/suite-dashboard.page';
        // // Last, so that the cleanup above still has a signed-in session.
        // // Expected: the Business Flow tab closes and the Suite dashboard that opened it is shown.
        // await run.stage(20, 'Log out of Business Flow', [], async () => {
        //   const opener = await page.opener();
        //   expect(opener, 'Business Flow was opened from the Suite dashboard').not.toBeNull();
        //   const suiteDashboard = new SuiteDashboardPage(opener as Page);
        //   const closed = page.waitForEvent('close', { timeout: 30_000 });
        //   await workflow.header.logout();
        //   await test.step('The Business Flow application closes', async () => {
        //     await closed;
        //   });
        //   await test.step('The Suite dashboard is shown', async () => {
        //     await suiteDashboard.page.bringToFront();
        //     await suiteDashboard.expectToBeOpen(30_000);
        //     await expect(suiteDashboard.businessFlowCard).toBeVisible();
        //     await attachScreenshot(suiteDashboard.page, 'Logged out: back on the Suite dashboard');
        //   });
        //   return 'Business Flow closed; back on the Suite dashboard';
        // });

        await test.step('Execution summary', async () => {
          const report = run.markdown({ ...profileName, Workflow: flowName });
          const file = path.resolve('reports', `e2e-report-${suffix}.md`);
          fs.mkdirSync(path.dirname(file), { recursive: true });
          fs.writeFileSync(file, report);
          await allure.attachment('E2E execution summary', report, 'text/markdown');
        });
      }

      expect(run.failures(), 'Failed stages and items').toEqual([]);
    },
  );
});
