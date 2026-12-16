// Playwright globalTeardown for local runs: turns this run's Allure results into one self-contained
// file, allure-reports/<run-id>/index.html. A report problem (e.g. Java missing) is only a warning,
// so it can never turn a passing test run into a failed one.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function globalTeardown() {
  const runId = process.env.ALLURE_RUN_ID;
  const resultsDir = path.resolve('allure-results', runId ?? '');
  if (!runId || !fs.existsSync(resultsDir)) {
    console.warn('Allure report skipped: this run produced no Allure results.');
    return;
  }

  const reportDir = path.resolve('allure-reports', runId);
  const result = spawnSync(
    process.execPath,
    [
      require.resolve('allure-commandline/bin/allure'),
      'generate',
      resultsDir,
      '--single-file',
      '--clean',
      '--output',
      reportDir,
    ],
    { encoding: 'utf-8' },
  );

  const reportFile = path.join(reportDir, 'index.html');
  if (result.status !== 0 || !fs.existsSync(reportFile)) {
    const reason = result.error?.message || result.stderr || result.stdout || 'unknown error';
    console.warn(`Allure report was not generated (Allure needs Java): ${reason}`);
    return;
  }
  console.log(`\nAllure report: ${reportFile}`);
};
