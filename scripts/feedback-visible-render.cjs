const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY);
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const output = path.resolve('docs/product/assets/feedback-visible');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  try {
    for (const [viewport, width, height] of [['phone', 393, 852], ['wide', 1440, 1000]]) {
      for (const theme of ['light', 'dark']) {
        const context = await browser.newContext({ viewport: { width, height } });
        await context.addInitScript(value => localStorage.setItem('campus-ball.theme-preference', value), theme);
        const page = await context.newPage();
        const errors = [];
        const feedbackPosts = [];
        page.on('pageerror', error => errors.push(String(error)));
        page.on('request', request => {
          if (request.method() === 'POST' && request.url().includes('feedback')) feedbackPosts.push(request.url());
        });
        await page.goto(process.env.FEEDBACK_PREVIEW_URL || 'http://localhost:8157/', { waitUntil: 'domcontentloaded', timeout: 180000 });
        await page.getByRole('button', { name: 'Browse the demo app', exact: true }).click({ timeout: 180000 });
        await page.getByRole('button', { name: 'Start playing', exact: true }).click();
        await page.getByRole('button', { name: 'Back to app', exact: true }).click({ timeout: 60000 });
        const footer = page.getByTestId('home-feedback');
        await footer.waitFor({ timeout: 60000 });
        await footer.scrollIntoViewIfNeeded();
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(output, `home-bottom-${viewport}-${theme}.png`) });
        await footer.click();
        await page.waitForURL(/\/feedback/);
        await page.getByText('Tell us what happened', { exact: true }).waitFor();
        await page.goBack();
        await page.getByRole('link', { name: 'Profile', exact: true }).click();
        const profile = page.getByTestId('profile-feedback');
        await profile.waitFor();
        await profile.scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(600);
        const profileBox = await profile.boundingBox();
        if (!profileBox || profileBox.y > height / 2 || profileBox.height < 44) throw new Error('Profile feedback is not a visible top action');
        await page.screenshot({ path: path.join(output, `profile-top-${viewport}-${theme}.png`) });
        await profile.click();
        await page.waitForURL(/\/feedback/);
        await page.getByText('Tell us what happened', { exact: true }).waitFor();
        await page.goBack();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        if (overflow || errors.length || feedbackPosts.length) throw new Error(JSON.stringify({ overflow, errors, feedbackPosts }));
        results.push({ viewport, width, height, theme, profileBox, overflow, errors, feedbackPosts });
        await context.close();
      }
    }
    for (const width of [393, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 1000 } });
      const page = await context.newPage();
      await page.goto(process.env.FEEDBACK_PREVIEW_URL || 'http://localhost:8157/', { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.getByRole('button', { name: 'Browse the demo app', exact: true }).click({ timeout: 60000 });
      await page.getByRole('radio', { name: /^I.ll only organise/ }).click();
      await page.getByRole('button', { name: 'Start organising', exact: true }).click();
      await page.getByRole('button', { name: 'Back to app', exact: true }).click({ timeout: 60000 });
      const footer = page.getByTestId('home-feedback');
      await footer.scrollIntoViewIfNeeded();
      await footer.click();
      await page.waitForURL(/\/feedback/);
      await page.getByText('Tell us what happened', { exact: true }).waitFor();
      await page.goBack();
      await page.getByRole('link', { name: 'Account', exact: true }).click();
      const profile = page.getByTestId('profile-feedback');
      await profile.waitFor();
      await profile.click();
      await page.waitForURL(/\/feedback/);
      await page.getByText('Tell us what happened', { exact: true }).waitFor();
      results.push({ mode: 'organizing', width, homeAndAccountNavigation: 'passed' });
      await context.close();
    }
    fs.writeFileSync(path.join(output, 'browser-results.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
