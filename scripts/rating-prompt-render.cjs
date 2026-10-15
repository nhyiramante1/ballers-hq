// Local visual evidence only: starts no server and never uses a real account.
// PLAYWRIGHT_LIBRARY names an already installed playwright module; do not install one here.
const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY);
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const out = path.resolve('docs/product/assets/rating-prompts');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  try {
    for (const [name, width, height] of [['phone', 390, 844], ['laptop', 1440, 1000]]) {
      const page = await browser.newPage({ viewport: { width, height } });
      const failures = [];
      page.on('pageerror', error => failures.push(String(error)));
      await page.goto('http://localhost:8097', { waitUntil: 'domcontentloaded', timeout: 120000 });
      console.log(name, 'entry loaded');
      await page.getByRole('button', { name: 'Browse the demo app', exact: true }).click({ timeout: 120000 });
      await page.getByRole('button', { name: 'Start playing', exact: true }).click();
      console.log(name, 'role selected');
      await page.getByText('2 teammates have rated you so far', { exact: true }).waitFor({ timeout: 15000 });
      await page.getByText('2 teammates have rated you so far', { exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(out, `${name}-home.png`) });
      await page.getByText('1 more needed for your rating to count', { exact: true }).waitFor();
      // Client-side navigation preserves the in-memory fictional guest world and chosen role.
      await page.getByRole('button', { name: /Open Riverside FC vs Northgate Athletic match/ }).click();
      await page.waitForURL(/\/match\//);
      await page.getByText('2 teammates have rated you so far', { exact: true }).last().scrollIntoViewIfNeeded();
      await page.getByText('1 more needed for your rating to count', { exact: true }).last().waitFor();
      await page.screenshot({ path: path.join(out, `${name}-match.png`) });
      console.log(name, 'home and match counts/threshold rendered; errors:', failures.length);
      if (failures.length) throw new Error(failures.join('\n'));
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
