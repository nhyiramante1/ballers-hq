const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY);
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const phase = process.env.PROFILE_CAPTURE_PHASE || 'after';
  const output = path.resolve('docs/product/assets/profile-compact');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const width of [393, 320]) for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width, height: 852 } });
      await context.addInitScript(value => localStorage.setItem('campus-ball.theme-preference', value), theme);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error)));
      await page.goto(process.env.PROFILE_PREVIEW_URL || 'http://localhost:8158/', { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.getByRole('button', { name: 'Browse the demo app', exact: true }).click({ timeout: 120000 });
      await page.getByRole('button', { name: 'Start playing', exact: true }).click();
      await page.getByRole('button', { name: 'Back to app', exact: true }).click({ timeout: 60000 });
      await page.getByRole('link', { name: 'Profile', exact: true }).click();
      await page.getByRole('button', { name: 'Got it: Your player card', exact: true }).click();
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(600);
      const account = page.getByRole('button', { name: 'Account', exact: true });
      const feedback = phase === 'after'
        ? page.getByRole('button', { name: 'Send feedback', exact: true }) : page.getByTestId('profile-feedback');
      const toggle = page.getByRole('button', { name: /^Theme:/ });
      const accountBox = await account.boundingBox();
      const feedbackBox = await feedback.boundingBox();
      const toggleBox = await toggle.boundingBox();
      const statsBox = await page.getByLabel(/^MVP awards:/).boundingBox();
      const badge = page.locator('[aria-label="Reliability: Always there"]:visible');
      const badgeBox = await badge.boundingBox();
      const positionBox = phase === 'after' ? await badge.locator('..').getByText('MID', { exact: true }).boundingBox() : null;
      const handleBox = phase === 'after' ? await badge.locator('..').getByText('@marcush', { exact: true }).boundingBox() : null;
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      const screenshot = `${phase}-${width}-${theme}.png`;
      await page.screenshot({ path: path.join(output, screenshot) });
      if (phase === 'after') {
        if (!accountBox || !feedbackBox || !toggleBox || feedbackBox.height < 44
          || accountBox.x + accountBox.width > feedbackBox.x + 1
          || feedbackBox.x + feedbackBox.width > toggleBox.x + 1
          || Math.abs(accountBox.y - feedbackBox.y) > 1) throw new Error('Profile header wraps or overlaps');
        if (width === 393 && (!statsBox || statsBox.y + statsBox.height > 852)) throw new Error('MVP awards is below the fold');
        if (!badgeBox || !positionBox || !handleBox || badgeBox.height > 24 || handleBox.height > 21
          || Math.abs(badgeBox.x - positionBox.x) > 1
          || badgeBox.y + badgeBox.height > positionBox.y) throw new Error('Badge or handle is cramped or misaligned');
        await feedback.click();
        await page.waitForURL(/\/feedback/);
        await page.getByText('Tell us what happened', { exact: true }).waitFor();
        await page.goBack();
        await page.getByRole('button', { name: 'Account', exact: true }).click();
        await page.waitForURL(/\/account/);
      }
      if (overflow || errors.length) throw new Error(JSON.stringify({ overflow, errors }));
      results.push({ phase, width, theme, accountBox, feedbackBox, toggleBox, statsBox, badgeBox, positionBox, handleBox, overflow, errors });
      await context.close();
    }
    fs.writeFileSync(path.join(output, `${phase}-results.json`), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
