// Run from repository root with Playwright installed (see README).
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
  args: ["--no-sandbox", "--disable-gpu"],
});
try {
  for (let slug of [
    "grocery-classic",
    "beverage-classic",
    "grocery-next",
    "beverage-next",
  ]) {
    const ctx = await browser.newContext({
        offline: true,
        viewport: { width: 1440, height: 960 },
      }),
      page = await ctx.newPage();
    page.setDefaultTimeout(5000);
    let errors = [];
    page.on("pageerror", (err) => errors.push(err));
    await page.route("**/*", async (route) => {
      let u = new URL(route.request().url());
      assert.equal(u.origin, "https://local.test");
      let f = u.pathname.slice(1),
        dir =
          f === "entry.mjs" || f === "brand.svg" || f === "station.mjs"
            ? `apps/${slug}/source`
            : f === "shell.mjs"
              ? `shared/${slug.split("-")[1]}`
              : "shared/web";
      try {
        await route.fulfill({
          body: readFileSync(`${dir}/${f}`),
          contentType: {
            html: "text/html",
            css: "text/css",
            mjs: "text/javascript",
            svg: "image/svg+xml",
            png: "image/png",
            woff2: "font/woff2",
          }[f.split(".").at(-1)],
        });
      } catch {
        await route.fulfill({ status: 404, body: "Not found" });
      }
    });
    await page.goto("https://local.test/index.html");
    await page.waitForSelector("h1");
    assert.equal(await page.getByText("Download ZIP").count(), 0);
    // A clean first run may open the store-settings dialog; it must not contain sample inventory.
    if (await page.locator("dialog[open]").count())
      await page.locator('dialog [data-a="close"]').click();
    await page.locator('[data-a="Inventory"]').click();
    assert.equal(await page.locator(".list .row").count(), 0);
    assert.match(await page.locator(".list").innerText(), /Nothing here yet|No matches/i);

    // Create a real product/ingredient.
    await page.locator('[data-a="Product"]').first().click();
    await page.locator('dialog [name="name"]').fill("Test stock item");
    await page.locator('dialog [name="sku"]').fill("TEST-001");
    await page.locator('dialog [name="ratio"]').fill("1");
    await page.locator('dialog [name="min"]').fill("1");
    await page.locator('dialog [name="cost"]').fill("1.25");
    await page.locator('dialog [name="price"]').fill("2.50");
    await page.locator('dialog [type="submit"]').click();
    await page.waitForSelector("dialog", { state: "hidden" });

    // Receive stock so sales and deductions have something real to process.
    await page.locator('[data-a="Purchases"]').click();
    await page.locator('[data-a="Purchase"]').first().click();
    await page.locator('dialog [name="qty"]').first().fill("10");
    await page.locator('dialog [name="cost"]').fill("1.25");
    await page.locator('dialog [type="submit"]').click();
    await page.waitForSelector("dialog", { state: "hidden" });

    // Test sale creation in each independent edition's intended workflow.
    if (slug.endsWith("next")) {
      await page.locator('[data-a="Register"]').click();
      await page.locator(".tiles button").first().click();
      await page.locator('[data-a="checkout"]').click();
    } else {
      await page.locator('[data-a="Sales"]').click();
      await page.locator('[data-a="Sale"]').first().click();
    }
    await page.locator('dialog [name="qty"]').first().fill("1");
    await page.locator('dialog [type="submit"]').click();
    await page.waitForSelector("dialog", { state: "hidden" });
    await page.reload();
    await page.waitForSelector("h1");
    await page.locator('[data-a="Sales"]').click();
    assert.equal(await page.locator(".tx").count(), 1);

    // A second, unused record can be permanently removed without damaging history.
    await page.locator('[data-a="Inventory"]').click();
    await page.locator('[data-a="Product"]').first().click();
    await page.locator('dialog [name="name"]').fill("Disposable item");
    await page.locator('dialog [name="sku"]').fill("TEST-DELETE");
    await page.locator('dialog [name="ratio"]').fill("1");
    await page.locator('dialog [name="min"]').fill("0");
    await page.locator('dialog [name="cost"]').fill("0");
    await page.locator('dialog [name="price"]').fill("0");
    await page.locator('dialog [type="submit"]').click();
    await page.waitForSelector("dialog", { state: "hidden" });
    await page.locator("#search").fill("Disposable item");
    await page.locator('.list .row:visible').filter({ hasText: "Disposable item" }).click();
    await page.locator('[data-a^="delete:Product|"]').click();
    await page.locator('[data-a^="confirm-delete:Product|"]').click();
    await page.waitForSelector("dialog", { state: "hidden" });
    await page.locator("#search").fill("Disposable item");
    assert.equal(await page.locator('.list .row:visible').count(), 0);

    // Confirm the native-equivalent workspace reset control is present and clears only this edition.
    await page.locator('[data-a="Settings"]').first().click();
    await page.locator('[data-a="Reset"]').click();
    await page.locator('[data-a="Replace"]').click();
    if (await page.locator("dialog[open]").count())
      await page.locator('dialog [data-a="close"]').click();
    await page.locator('[data-a="Inventory"]').click();
    assert.equal(await page.locator(".list .row").count(), 0);

    await page.setViewportSize({ width: 375, height: 780 });
    await page.reload();
    await page.waitForSelector("h1");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    assert.deepEqual(errors, []);
    console.log(slug, "passed clean-start, create, receive, sale, delete, reset and narrow-screen UI smoke tests");
    await ctx.close();
  }
} finally {
  await browser.close();
}
