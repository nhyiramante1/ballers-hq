const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY);
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const output = path.resolve('docs/product/assets/ranking-profile');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const [width, theme] of [[393, 'light'], [393, 'dark'], [1440, 'dark']]) {
      const context = await browser.newContext({ viewport: { width, height: 852 } });
      await context.addInitScript(value => localStorage.setItem('campus-ball.theme-preference', value), theme);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error)));
      await page.goto(process.env.RANKING_PREVIEW_URL || 'http://localhost:8159/', { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.getByRole('button', { name: 'Browse the demo app', exact: true }).click({ timeout: 120000 });
      await page.getByRole('button', { name: 'Start playing', exact: true }).click();
      await page.getByRole('button', { name: 'Back to app', exact: true }).click({ timeout: 60000 });
      await page.getByRole('button', { name: 'Ranking preview', exact: true }).click();
      const guest = page.getByTestId('day-ranking-preview-guest');
      await guest.waitFor();
      if (await guest.getAttribute('role') === 'link' || await guest.locator('[data-testid^="day-ranking-chevron-"]').count()) throw new Error('Guest has profile affordances');
      const beforeGuestTap = page.url();
      await guest.click();
      if (page.url() !== beforeGuestTap) throw new Error('Guest navigated');
      const expand = page.getByRole('button', { name: /^Show all / });
      if (await expand.count()) {
        await expand.click();
        await page.getByRole('button', { name: 'Show less', exact: true }).click();
      }
      const row = page.getByRole('link', { name: /^View Marcus Hale's profile,/ });
      await row.scrollIntoViewIfNeeded();
      const box = await row.boundingBox();
      if (!box || box.height < 44) throw new Error('Profile target too small');
      const idleOpacity = await row.evaluate(node => getComputedStyle(node).opacity);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(100);
      const pressedOpacity = await row.evaluate(node => getComputedStyle(node).opacity);
      if (Number(pressedOpacity) >= Number(idleOpacity)) throw new Error('Missing pressed treatment');
      await page.screenshot({ path: path.join(output, `pressed-${width}-${theme}.png`) });
      await page.mouse.up();
      await page.waitForURL(/\/player\//);
      await page.getByLabel(/Marcus Hale's shirt/).waitFor();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      if (errors.length || overflow) throw new Error(JSON.stringify({ errors, overflow }));
      results.push({ width, theme, box, idleOpacity, pressedOpacity, destination: new URL(page.url()).pathname, guestInert: true, errors, overflow });
      await context.close();
    }
    fs.writeFileSync(path.join(output, 'browser-results.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
