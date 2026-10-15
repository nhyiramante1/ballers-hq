const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY || 'playwright');

async function render() {
  const output = path.resolve(__dirname, '../../assets/reveal-podium');
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
    const failures = [];
    page.on('pageerror', error => failures.push(String(error)));
    await page.goto(`${pathToFileURL(path.join(__dirname, 'index.html')).href}?view=full`);
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => document.body.classList.add('export'));
    for (const option of ['a', 'b', 'c']) {
      for (const kind of ['podium', 'personal']) {
        await page.evaluate(({ selected, cardKind }) => {
          for (const section of document.querySelectorAll('.option')) {
            section.style.display = section.id === `option-${selected}` ? 'block' : 'none';
            for (const column of section.querySelector('.pair').children) {
              column.style.display = column.querySelector(`#${selected}-${cardKind}`) ? 'block' : 'none';
            }
          }
          window.scrollTo(0, 0);
        }, { selected: option, cardKind: kind });
        const asset = page.locator(`#${option}-${kind}`);
        const bounds = await asset.evaluate(element => {
          const footer = element.querySelector('.footer');
          const preceding = footer.previousElementSibling;
          return { contentBottom: preceding.getBoundingClientRect().bottom,
            footerTop: footer.getBoundingClientRect().top,
            overflowing: [...element.querySelectorAll('.step, .player-card')].filter(block => block.scrollHeight > block.clientHeight + 2).length };
        });
        if (bounds.contentBottom + 8 > bounds.footerTop || bounds.overflowing) {
          throw new Error(`${option}-${kind} layout overflow: ${JSON.stringify(bounds)}`);
        }
        await page.screenshot({ path: path.join(output, `${option}-${kind}.png`), fullPage: true });
      }
    }
    await page.evaluate(() => {
      document.body.className = 'phone';
      for (const column of document.querySelectorAll('.pair > div')) column.style.display = 'block';
    });
    await page.setViewportSize({ width: 800, height: 650 });
    for (const option of ['a', 'b', 'c']) {
      await page.evaluate(selected => {
        for (const section of document.querySelectorAll('.option')) {
          section.style.display = section.id === `option-${selected}` ? 'block' : 'none';
        }
        window.scrollTo(0, 0);
      }, option);
      await page.screenshot({ path: path.join(output, `${option}-phone-preview.png`), fullPage: true });
    }
    if (failures.length) throw new Error(failures.join('\n'));
    console.log('Rendered six 1080x1350 cards and three paired phone previews; no overflow or page errors.');
  } finally {
    await browser.close();
  }
}

render().catch(error => { console.error(error); process.exitCode = 1; });
