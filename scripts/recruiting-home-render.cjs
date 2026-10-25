const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY);
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
    const headerHeights = new Map();
    for (const scene of ['empty', 'busy']) for (const state of ['unseen', 'seen', 'zero']) for (const mode of ['light', 'dark']) {
      const base = path.resolve('review/recruiting-home', `home-${scene}-${state}-${mode}`);
      await page.goto(pathToFileURL(`${base}.html`).href);
      await page.evaluate(() => document.fonts.ready);
      if (await page.evaluate(() => document.documentElement.scrollWidth > 393)) throw new Error(`${state}-${mode} overflows`);
      const height = await page.locator('[data-testid="home-header"]').evaluate(element => element.getBoundingClientRect().height);
      const key = `${scene}-${mode}`;
      if (headerHeights.has(key) && Math.abs(headerHeights.get(key) - height) > 1) throw new Error(`${key} header height differs: ${headerHeights.get(key)} vs ${height}`);
      headerHeights.set(key, height);
      if (state !== 'zero') {
        const chip = await page.locator('[data-testid="recruiting-home-shortcut-surface"]').boundingBox();
        if (!chip || chip.height < 21) throw new Error(`${key} chip is too cramped`);
      }
      if (state === 'unseen') {
        const dot = await page.locator('[data-testid="recruiting-unseen-dot"]').boundingBox();
        if (!dot || dot.width < 18 || dot.height < 18) throw new Error(`${key} badge is too small`);
      }
      await page.screenshot({ path: `${base}-393.png`, fullPage: true });
      if (scene === 'busy') await page.screenshot({ path: `${base}-393-top.png`, fullPage: false });
      process.stdout.write(`${scene}-${state}-${mode}: captured at 393px\n`);
    }
  } finally { await browser.close(); }
})().catch(error => { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; });
