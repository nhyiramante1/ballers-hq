const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require(process.env.PLAYWRIGHT_LIBRARY || "playwright");

async function main() {
  const output = path.resolve(process.argv[2]);
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
    await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { configurable: true, value: () => false }));
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(output, "reveal-playground.html")).href);
    await page.getByRole("heading", { name: "Try the three reveals." }).waitFor();
    for (const [design, label] of [["a", "Matchday podium"], ["b", "Player cards"], ["c", "Floodlit stats"]]) {
      await page.getByRole("button", { name: new RegExp(`^${design.toUpperCase()}.*${label}`) }).click();
      assert.equal(await page.locator(".rp-poster img").count(), 2);
      assert.equal(await page.locator(".rp-poster img").evaluateAll(images => images.every(image => image.complete && image.naturalWidth === 1080 && image.naturalHeight === 1350)), true);
      await page.locator(".rp-device").screenshot({ path: path.join(output, `${design}-match-build.png`) });
      await page.getByRole("button", { name: "Open podium image full size" }).click();
      await page.getByRole("dialog").waitFor();
      const exportDownload = page.waitForEvent("download");
      await page.getByRole("link", { name: "Download PNG" }).click();
      assert.equal((await exportDownload).suggestedFilename(), `ballers-${design}-podium.png`);
      await page.keyboard.press("Escape");
      assert.equal(await page.getByRole("dialog").count(), 0);
      await page.getByRole("button", { name: "Share my rating", exact: true }).scrollIntoViewIfNeeded();
      const download = page.waitForEvent("download");
      await page.getByRole("button", { name: "Share my rating", exact: true }).click();
      assert.equal((await download).suggestedFilename(), `ballers-${design}-personal.png`);
    }
    await page.evaluate(() => {
      Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
      Object.defineProperty(navigator, "share", { configurable: true, value: async payload => { window.sharedPreview = { keys: Object.keys(payload), names: payload.files.map(file => file.name), types: payload.files.map(file => file.type) }; } });
    });
    await page.getByRole("button", { name: "Share my rating", exact: true }).click();
    await page.getByRole("status").filter({ hasText: "Image shared." }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.sharedPreview), { keys: ["files"], names: ["ballers-c-personal.png"], types: ["image/png"] });
    await page.getByRole("button", { name: "See who rated you" }).click();
    assert.equal(await page.locator(".rp-person").count(), 4);
    assert.equal(await page.locator(".rp-person").filter({ hasText: /[0-9]\.[0-9]/ }).count(), 0);
    await page.getByLabel("Reveal state").selectOption("pending");
    assert.equal(await page.locator(".rp-person").count(), 5);
    assert.equal(await page.locator(".rp-poster").count(), 0);
    await page.getByLabel("Reveal state").selectOption("short");
    await page.getByText("Not enough teammates rated you this time (2 of 3 needed)", { exact: true }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Share my rating" }).count(), 0);
    await page.getByRole("group", { name: "Preview screen" }).getByRole("button", { name: "Home", exact: true }).click();
    await page.getByRole("heading", { name: "The match reveal is in" }).waitFor();
    await page.getByLabel("Reveal state").selectOption("revealed");
    await page.getByRole("heading", { name: "Your rating is in" }).waitFor();
    await page.locator(".rp-device").screenshot({ path: path.join(output, "home-build.png") });
    await page.getByRole("button", { name: "View reveal" }).click();
    assert.equal(await page.locator(".rp-poster").count(), 2);
    await page.getByLabel("Reveal state").selectOption("expired");
    await page.getByRole("group", { name: "Preview screen" }).getByRole("button", { name: "Home", exact: true }).click();
    assert.equal(await page.locator(".rp-home-notice").count(), 0);
    await page.getByLabel("Reveal state").selectOption("revealed");
    await page.getByLabel("App appearance").selectOption("light");
    assert.equal(await page.locator(".rp-device").getAttribute("data-theme"), "light");
    await page.getByLabel("Personal card").selectOption("b");
    await page.getByRole("group", { name: "Preview screen" }).getByRole("button", { name: "Finished match" }).click();
    await page.getByRole("button", { name: "Open personal image full size" }).getByRole("img", { name: /^B personal/ }).waitFor();
    await page.getByLabel("Viewport").selectOption("wide");
    assert.equal(await page.locator(".rp-device").evaluate(element => element.getBoundingClientRect().width), 760);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel("Viewport").selectOption("phone");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: path.join(output, "mobile-playground.png"), fullPage: true });
    assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(output, "playground-checks.json"), JSON.stringify({ passed: true, designs: 3, exports: 6, states: 4, pageErrors: errors, mobileOverflow: false }, null, 2));
    process.stdout.write("All three designs, six image downloads, Home/match navigation, private aggregate view, reveal states, light/wide/mobile layout and browser-error checks passed.\n");
  } finally {
    await browser.close();
  }
}

main().catch(error => { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; });
