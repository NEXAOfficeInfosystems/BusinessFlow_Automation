const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const reportsDir = path.resolve('allure-reports');
if (!fs.existsSync(reportsDir)) {
  throw new Error('No generated Allure reports found. Run the test suite first.');
}

const latestReport = fs
  .readdirSync(reportsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()
  .pop();

if (!latestReport) {
  throw new Error('No generated Allure reports found. Run the test suite first.');
}

const reportPath = path.join(reportsDir, latestReport);
const allureCli = require.resolve('allure-commandline/bin/allure');
const result = spawnSync(process.execPath, [allureCli, 'open', reportPath], { stdio: 'inherit' });
if (result.error) {
  throw result.error;
}
if (result.status !== 0) {
  throw new Error(`Opening the Allure report failed with exit code ${result.status}.`);
}
