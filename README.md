# Business Flow Automation

UI + API tests for OIS Business Flow, built on Playwright Test + TypeScript and structured like
`Common_Automation_Framework`.

## Setup

Requires Node.js 20+, Google Chrome, Microsoft Edge, and Java (only for Allure reports).

```bash
npm ci
npm run install:browsers      # WebKit, used by the safari project
npm run test:login            # after creating .env, see below
```

Create a file named `.env` in the project root. Git ignores it, so never commit it or share it in chat:

```ini
ENV=qa
USER_USERNAME="name@example.com"
USER_PASSWORD="your-password"
LOG_LEVEL=info
```

## Structure

| Path                 | Responsibility                                                                    |
| -------------------- | --------------------------------------------------------------------------------- |
| `tests/ui/`          | Browser specs: intent and assertions only, no locators or URLs                    |
| `tests/api/`         | API specs (no browser)                                                            |
| `fixtures/`          | `base.fixture.ts`: the `test` and `expect` every spec imports                     |
| `pages/application/` | One class per page: locators and user-level actions                               |
| `pages/app-pages.ts` | Registry of the page objects, available in specs as `app`                         |
| `components/`        | UI parts shared by pages: header, generic `DataTable`                             |
| `api/clients/`       | `BaseApiClient` (typed results, masked logging) and the request context           |
| `constants/`         | Page routes and API paths                                                         |
| `types/`             | Shared TypeScript types                                                           |
| `data/environments/` | One JSON file per environment: URLs and the `allowDestructive` flag               |
| `utils/`             | Config, logger, masking, schema validation, test data, screenshots, captcha stubs |
| `scripts/`           | Report generation, cleanup, Slack notification                                    |

## Fixtures

| Fixture            | Gives the test                                              |
| ------------------ | ----------------------------------------------------------- |
| `app`              | Page objects, not signed in, with the login captcha stubbed |
| `signedInApp`      | Page objects, signed in and on the OIS Suite dashboard      |
| `businessFlowPage` | The Business Flow tab, opened from the dashboard            |
| `anonApiContext`   | An API request context without authentication               |

`signedInApp` logs in through the UI for every test. The common framework instead saves a session
once and reuses it; that is not used here because it has not been tried against OIS SSO.

## Running tests

| Command                                   | Runs                                        |
| ----------------------------------------- | ------------------------------------------- |
| `npm test`                                | Everything, on every project                |
| `npm run test:login`                      | The login spec on Chrome                    |
| `npm run test:ui` / `test:api`            | UI specs on Chrome / API specs              |
| `npm run test:smoke` / `test:regression`  | Tests tagged `@smoke` / `@regression`       |
| `npm run test:chrome` / `edge` / `safari` | One browser                                 |
| `npm run test:headed`                     | Visible browser, 1 s between actions        |
| `npm run test:debug` / `test:ui-mode`     | Playwright Inspector / UI mode              |
| `npm run report` / `report:html`          | Latest Allure report / Playwright report    |
| `npm run lint` / `typecheck` / `format`   | Code quality                                |
| `npm run clean`                           | Deletes reports, results, logs, screenshots |

## Configuration

Real environment variables win over `.env.<ENV>`, then `.env`, then `data/environments/<ENV>.json`.
`ENV` defaults to `qa`, the only environment set up so far: to add one, create
`data/environments/<dev|uat|prod>.json`.

| Variable                            | Purpose                                | Default                       |
| ----------------------------------- | -------------------------------------- | ----------------------------- |
| `USER_USERNAME`, `USER_PASSWORD`    | Test account                           | required                      |
| `BASE_URL`, `API_BASE_URL`          | Override the environment file's URLs   | from JSON                     |
| `RETRIES`                           | Retries per test                       | 0 (2 in CI)                   |
| `WORKERS`                           | Parallel workers, number or percentage | 1                             |
| `PW_SLOW_MO`                        | Delay between browser actions, ms      | 0 (1000 when headed)          |
| `TEST_TIMEOUT`                      | Whole test, ms                         | 60000 (180000 in slow motion) |
| `EXPECT_TIMEOUT`, `ACTION_TIMEOUT`  | Assertion / action, ms                 | 10000 / 15000                 |
| `NAVIGATION_TIMEOUT`, `API_TIMEOUT` | Page load / API call, ms               | 30000 / 15000                 |
| `LOG_LEVEL`                         | `error`, `warn`, `info` or `debug`     | info                          |
| `SLACK_WEBHOOK_URL`                 | Failure notifications in CI            | none                          |

Specs that change data should start with
`test.skip(!config.allowDestructive, 'Data-changing tests are disabled for this environment')`.

## Reports

Each local run writes `allure-reports/<run-id>/index.html`, a single file you can open or send.
Playwright's own report is in `reports/html`.

Passwords are masked in logs and API attachments, but **not** in Playwright's step names and traces,
which record what was typed. Share reports only with people who may see the test account.

## Business Flow E2E test

`tests/ui/e2e.spec.ts` goes through the whole business process in one test and one login: it
creates configuration profiles, builds and runs a workflow with every agent, deletes and restores
it, then cleans up and checks Audit Logs. It takes about 8–9 minutes.

```bash
npm run test:e2e           # Chrome, no window
npm run test:e2e:headed    # Chrome, visible, 1 s between actions (much slower)
npm run report             # then open the Allure report
```

The modules also have their own specs: `configuration.spec.ts` (each Configuration tab, then
logout) and `workflow.spec.ts` (build, update, delete, restore and purge a workflow; it never runs
the flow).

### How the application works

```
OIS Suite login ──► Suite dashboard ──► "OISBusiness..." tile ──► Business Flow opens in a new tab
                                                                     │
        ┌───────────────┬───────────────┬──────────────┬─────────────┴──┐
     Dashboard       Workflow       Audit Logs      Configuration     Recycle Bin
   (flow cards)  (Canvas Designer) (Execution     (connection      (deleted
                                    History)       profiles)        workflows)
```

- **Configuration** holds reusable connection profiles, one tab per type: Mail Accounts, AI
  Models, WhatsApp Profiles, Email Templates, Payment Gateways, Database Connections, News Feed
  Profiles and MS Teams (plus System Settings). Agents pick a profile from a dropdown instead of
  holding their own credentials.
- **Workflow (Canvas Designer)**: clicking an agent in the palette places it on the canvas (the
  palette has no drag and drop); the agent is then dragged into place. Dragging from an output port
  to an input port connects two agents. Every change is saved at once: there is no Save button.
- **Run Flow** runs a flow once by hand, even when it is not activated. Each trigger in the flow
  starts its own pass through the agents after it.
- **Audit Logs** is the Execution History: workflow runs with their status, times and a timeline
  of the agents that ran. It does not record creating, changing or deleting things.
- **Recycle Bin**: a deleted workflow moves here, to be restored or deleted permanently.

Before a flow can run, the application requires an End node with no outgoing connection, and both
outputs connected on Condition Branch (true / false), Loop / For Each (loop / done) and WFM
Approval (approved / rejected).

### Stages

Each stage is reported as Passed, Failed or Blocked (a stage it needs did not pass, or a secret is
missing). A failed stage does not stop the run; the test fails at the end if anything failed.

| #     | Stage              | What the test does                                                                                                                                                                                        |
| ----- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Configuration      | Checks all 9 tabs exist and records the existing profiles, to prove later that they were not changed                                                                                                      |
| 2–4   | Profiles           | Creates one profile per tab, updates it, reopens Edit to check the saved values, and runs Test Connection                                                                                                 |
| 5–9   | Build              | Creates the workflow, adds all 18 agents, configures them and connects them through to End                                                                                                                |
| 10    | Validate           | Reloads; checks node and connection counts, that no agent is left unconnected, and every agent's settings                                                                                                 |
| 11    | Update             | Changes 3 agents, reloads, and checks the changes were kept and the connections unchanged                                                                                                                 |
| 12    | Run                | Runs the flow; in Audit Logs the run must be SUCCESS, with exactly the planned agents in its timeline                                                                                                     |
| 13–17 | Delete and restore | Deletes the flow, finds it in the Recycle Bin, restores it, runs it again (a successful run proves the restore kept every agent and connection), then deletes it again; it is **left in the Recycle Bin** |
| 18    | Cleanup            | Deletes the profiles the run created and checks every other profile is untouched                                                                                                                          |
| 19    | Audit Logs         | Both runs recorded once and successful; the deleted flow is no longer offered in the filter                                                                                                               |

### The scenario: new-joiner onboarding

To give every agent a believable job, the workflow (`Get Employee-AUTO-<suffix>`) models an HR
onboarding process:

```
INTAKE (3 ways a new joiner arrives)
  Folder Watcher ──► Excel / CSV Writer ──────────────┐
  Mail Watcher ────► AI Text Generator ──► Formula ───┼──► Condition Branch
  WhatsApp Receiver ► Code / Script Agent ────────────┘        │
                                                        true   │   false
                        ┌──────────────────────────────────────┴──────────────┐
            STANDARD ONBOARDING (runs)                       REVIEW PATH (built, never runs)
            Loop / For Each (joining documents)              SQL Agent (look up employee)
              ├─ loop ──► Delay Step ──► End                 └► HTTP Client (send to HR system)
              └─ done ──► Mail Sender (welcome) ──► End         └► Excel Reader (payroll sheet)
                                                                   └► WFM Approval (manager)
                                                                       ├─ approved ► WhatsApp Sender ► MS Teams ► End
                                                                       └─ rejected ► End
```

**Why each agent is where it is**

| Agent                                | Role in the scenario                                | Why it is placed there                                                                                                             |
| ------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Folder Watcher                       | A joiner file is dropped in a folder                | Trigger. The folder path is empty, so the application simulates a file event                                                       |
| Mail Watcher                         | A joiner's details arrive by email                  | Trigger. Uses this run's Mail profile, which has no IMAP server: the application's mock mode, no real mailbox is read              |
| WhatsApp Receiver                    | The joiner contacts HR on WhatsApp                  | Trigger. It only receives; nothing is sent                                                                                         |
| Excel / CSV Writer                   | Records the joiner in `new-joiners-<suffix>.csv`    | On one channel only: when several channels wrote the same file at once, Windows locked it and the run failed                       |
| AI Text Generator, then Formula      | Summarises the email, then calculates a value       | The AI agent has no API key, so the application uses its built-in mock AI; no AI service is called                                 |
| Code / Script Agent                  | Cleans up the WhatsApp message                      | Runs locally                                                                                                                       |
| Condition Branch                     | Decides standard onboarding or manager review       | Its rule ("Standard" equals "Standard") is always true, so every run takes the same path and the test can predict which agents run |
| Loop / For Each, Delay Step          | Goes through the joining documents, pausing on each | Covers the loop and done outputs. The update adds "Tax Declaration" to the list and changes the delay to 2 seconds                 |
| Mail Sender                          | Sends the welcome email when the loop is done       | Uses this run's Mail profile and Email Template; with no SMTP server the application's mock mode is used and no email is sent      |
| SQL Agent, HTTP Client, Excel Reader | Look up, send on and read the joiner's records      | On the path never taken: they would query the QA database, call an external URL and read a file the server does not have           |
| WFM Approval                         | Manager approval                                    | On the path never taken: it would wait for a person, so the run would never finish                                                 |
| WhatsApp Sender, MS Teams            | Notify the joiner and the HR channel                | On the path never taken: they would send real messages                                                                             |
| Workflow End                         | Four paths finish here                              | Meets the application's rules for loops, branches and approvals                                                                    |

The agents on the path never taken are still added, configured with this run's profiles, connected
and checked after the reload, the update and the restore; the run check also confirms that they did
**not** run. So every agent is covered, both runs end SUCCESS without any real message, mailbox,
AI call or database query, and the timeline must show exactly 12 agents.

The flow, the agent settings and the connections are in `data/test-data/qa/e2e.json`; change the
scenario there, not in the spec. `{mail}`, `{database}`, `{flow}`, `{suffix}` and similar tokens in
agent settings are replaced by this run's names.

### Names and data

- Every record gets the same run suffix: `<business name>-AUTO-<suffix>`, e.g.
  `Employee Records DB-AUTO-MXSKRWGR` and `Get Employee-AUTO-MXSKRWGR`.
- Only records with this run's suffix are changed or deleted. If the test stops part way, its
  clean-up step deletes the profiles it created and moves the workflow to the Recycle Bin.
- Each run's workflow stays in the Recycle Bin, and each run writes one
  `D:\Automation\Onboarding\new-joiners-<suffix>.csv` on the Business Flow server.

### Secrets for Test Connection

Secrets are never stored in test data. Mail Accounts (mock mode) and News Feed Profiles are always
tested. For the other tabs, add the values to `.env`; without them, Test Connection is reported as
Blocked and the profile is saved with a placeholder, so no wrong password reaches a real server.

| Tab                  | Variables                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------- |
| AI Models            | `CONFIG_AI_MODELS_API_KEY`                                                               |
| WhatsApp Profiles    | `CONFIG_WHATSAPP_PROFILES_ACCESS_TOKEN`, `CONFIG_WHATSAPP_PROFILES_WEBHOOK_VERIFY_TOKEN` |
| Payment Gateways     | `CONFIG_PAYMENT_GATEWAYS_STRIPE_SECRET_KEY`                                              |
| Database Connections | `CONFIG_DATABASE_CONNECTIONS_PASSWORD`                                                   |
| MS Teams             | `CONFIG_MS_TEAMS_WEBHOOK_URL` (each test posts a message to that channel)                |

### Report

Open it with `npm run report`. In Allure the test has:

- **Labels**: Epic "Business Flow", Feature "End-to-End", Story, Owner, Severity Critical, the
  `e2e` and `regression` tags and a description of the scenario; parameters show the
  environment, run suffix and workflow name (the run-specific ones are kept out of Allure's
  history).
- **Steps**: `Stage 01 · …` to `Stage 19 · …`, each with a step per item, such as
  `Create profile · Mail Accounts · …` or `Agent connection · SQL Agent 1 → HTTP Client 1`.
  Blocked stages and items are shown as skipped steps with the reason.
- **Screenshots** inside the step they prove (about 50 per run): each profile card after create,
  update and connection test, the canvas after each build stage, every run's SUCCESS timeline in
  Audit Logs, and the Recycle Bin rows. Screenshots are attached with `attachScreenshot` in
  `utils/screenshot.ts`.
- **Failures**: a `FAILED · …` screenshot on the failed step at that moment, plus the trace of the
  failed run (video recording is off). After a failed stage the page is reloaded, so the next stage starts clean.
- **E2E execution summary**: the same table as `reports/e2e-report-<suffix>.md`: the records
  created, and the result of every stage and item.

### Known application behaviour

- Audit Logs records only workflow runs, so configuration and workflow changes are reported as
  "Not recorded".
- Once a workflow is deleted, Audit Logs and its history API no longer list its runs. The test
  therefore reads the runs while the restored flow is active.
- Other QA workflows add runs every few seconds, so a flow's runs are found through the workflow
  filter, not by paging through the list.
- The Mail profile's "Requires Authentication" is not saved: on reopening it shows on unless a
  password is saved, so the test does not check it.
- Business Flow's Logout asks for confirmation, then closes the Business Flow tab and returns to
  the Suite dashboard that opened it. The E2E test checks this at stage 20 (Log out).
  `configuration.spec.ts` still expects the OIS login page at its logout step.

## Adding tests

**A page**

1. Create `pages/application/<name>.page.ts` extending `BasePage`, with `path` and the locators.
2. Add its route to `constants/index.ts`.
3. Register it in `pages/app-pages.ts`.

Business Flow opens in its own tab, so bind its page objects to `businessFlowPage`, not to `app`.

**A spec**

```ts
import { test, expect } from '@fixtures/base.fixture';

test('shows the user name', { tag: '@regression' }, async ({ signedInApp }) => {
  const profile = await signedInApp.suiteDashboard.header.readProfile();
  expect(profile.name).not.toBe('');
});
```

**An API endpoint**

1. Add the path to `ENDPOINTS` in `constants/index.ts` and the types to `types/index.ts`.
2. Create `api/clients/<name>.client.ts` extending `BaseApiClient`.
3. Use it in `tests/api/<name>.api.spec.ts` with `anonApiContext`, or pass a bearer token to
   `createApiContext`.

## Guidelines

- Prefer `getByRole`, `getByLabel`, `getByPlaceholder` and `getByText` over CSS; no XPath.
- No `waitForTimeout` and no forced clicks; use web-first assertions.
- No `any`, no hard-coded URLs or credentials.
- Each test is independent and creates its own data (`uniqueName` in `utils/data-factory.ts`).

## CI

| System         | File                               | Needs                                            |
| -------------- | ---------------------------------- | ------------------------------------------------ |
| GitHub Actions | `.github/workflows/playwright.yml` | Secrets `USER_USERNAME`, `USER_PASSWORD`         |
| Jenkins        | `Jenkinsfile`                      | Credentials `businessflow-user`, `slack-webhook` |
| Azure DevOps   | `azure-pipelines.yml`              | Variable group `playwright-secrets`              |

`SLACK_WEBHOOK_URL` is optional on GitHub and Azure. The CI agents must be able to reach the QA site.
When you upgrade `@playwright/test`, update the image tag in the `Jenkinsfile` too.
