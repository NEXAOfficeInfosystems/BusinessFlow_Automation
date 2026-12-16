// Removes generated artefacts. Cross-platform replacement for `rm -rf`.
const fs = require('node:fs');
for (const dir of [
  'reports',
  'test-results',
  'allure-results',
  'allure-reports',
  'logs',
  'screenshots',
]) {
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`removed ${dir}`);
}
