const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY);
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
    for (const name of ['transparency', 'cap-reached', 'no-losses', 'popup', 'badge']) for (const mode of ['light', 'dark']) {
      const base = path.resolve(process.env.RECRUITING_REVIEW_DIR || 'review/recruiting', `${name}-${mode}`);
      await page.goto(pathToFileURL(`${base}.html`).href);
      await page.evaluate(() => document.fonts.ready);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      if (width > 393) throw new Error(`${name}-${mode} overflows: ${width}px`);
      const clipped = await page.evaluate(() => {
        const number = document.querySelector('[data-testid="recruiting-returned-number"]');
        return number && number.scrollWidth > number.clientWidth;
      });
      if (clipped) throw new Error(`${name}-${mode} clips the returned-points number`);
      await page.screenshot({ path: `${base}-393.png`, fullPage: true });
      process.stdout.write(`${name}-${mode}: ${width}px, captured\n`);
    }
  } finally { await browser.close(); }
})().catch(error => { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; });
