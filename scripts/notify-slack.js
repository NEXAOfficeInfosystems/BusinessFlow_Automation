// Posts a pass/fail summary to Slack. Never fails the pipeline itself.
// Reads reports/results.json (Playwright JSON reporter) and SLACK_WEBHOOK_URL (secret).
const fs = require('node:fs');

const webhook = process.env.SLACK_WEBHOOK_URL;
if (!webhook) {
  console.log('SLACK_WEBHOOK_URL not set - skipping notification.');
  process.exit(0);
}

let stats = {};
try {
  stats = JSON.parse(fs.readFileSync('reports/results.json', 'utf-8')).stats ?? {};
} catch {
  console.log('No reports/results.json found - sending a generic message.');
}

const env = process.env;
const buildUrl =
  env.BUILD_URL ||
  (env.GITHUB_RUN_ID &&
    `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`) ||
  (env.BUILD_BUILDID &&
    `${env.SYSTEM_COLLECTIONURI}${env.SYSTEM_TEAMPROJECT}/_build/results?buildId=${env.BUILD_BUILDID}`) ||
  'n/a';

const text = [
  `:x: Playwright run failed (env: ${env.ENV || 'qa'})`,
  `Passed: ${stats.expected ?? '?'} | Failed: ${stats.unexpected ?? '?'} | Flaky: ${stats.flaky ?? '?'} | Skipped: ${stats.skipped ?? '?'}`,
  `Duration: ${stats.duration ? Math.round(stats.duration / 1000) + 's' : '?'}`,
  `Build: ${buildUrl}`,
].join('\n');

fetch(webhook, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ text }),
})
  .then((r) => console.log(`Slack responded with ${r.status}`))
  .catch((e) => console.error(`Slack notification failed: ${e.message}`))
  .finally(() => process.exit(0));
