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

Passwords are masked in logs and API attachments, but **not** in Playwright's step names, traces and
videos, which record what was typed. Share reports only with people who may see the test account.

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
