const portable = process.env.PORTABLE === "1";
const { chromium } = require("playwright-core"),
  assert = require("node:assert");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/google-chrome",
  });
  try {
    for (const width of [1440, 390]) {
      const p = await browser.newPage({
        viewport: { width, height: 900 },
        reducedMotion: "reduce",
      });
      p.setDefaultTimeout(45000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      if (portable) {
        await p.context().setOffline(true);
        p.on("request", (r) => {
          if (r.url().startsWith("http")) errors.push(r.url());
        });
      }
      let button = (name) =>
          p.getByRole("button", { name, exact: true }).first().click(),
        link = (name) => p.getByRole("link", { name }).first().click(),
        select = (name, value) => p.getByLabel(name).selectOption(value);
      async function shot(name) {
        await p.waitForTimeout(200);
        console.log(
          width,
          name,
          await p.evaluate(() => document.body.scrollWidth),
        );
        if (process.env.SCREENSHOTS)
          await p.screenshot({
            path: "docs/" + name + width + ".png",
            fullPage: true,
          });
        assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
      }
      await p.goto(
        portable
          ? require("node:url").pathToFileURL(
              require("node:path").resolve("release/index.html"),
            ).href
          : process.env.WEB_URL || "http://localhost:5173",
      );
      await p.waitForSelector(".chart");
      await shot("home");
      await select("Featured pool", "0");
      await p.locator(".chart").hover();
      await p.locator(".range").press("ArrowLeft");
      await link("Explore");
      await p.waitForSelector("article");
      await shot("archive");
      await select("Sort pools", "Volume");
      await p.locator("[type=checkbox]").check();
      assert.equal(await p.locator("article").count(), 1);
      await link("Investigate");
      await p.reload();
      await p.waitForSelector(".chart");
      await shot("pool");
      for (const d of ["30", "90", "180"]) {
        await select("History window", d);
        await p.waitForSelector(".chart");
      }
      await button("Copy link");
      await button("Restart");
      await button("Play");
      await p.waitForTimeout(300);
      await button("Pause");
      await button("Peak");
      await button("Trough");
      await p.locator(".range").press("Home");
      for (const name of [
        "Export evidence JSON",
        "Export comparison evidence",
      ]) {
        if (name.includes("comparison")) {
          await link("Lab");
          await p.waitForSelector("article");
          for (let i = 0; i < 3; i++)
            await p.getByText("Add", { exact: true }).first().click();
          await button("Analyze 3 pools");
          await select("Drawdown threshold", "70");
          await p.getByText("1 / 3", { exact: true }).waitFor();
          await shot("lab");
        }
        const [dl] = await Promise.all([
          p.waitForEvent("download"),
          button(name),
        ]);
        const json = JSON.parse(require("fs").readFileSync(await dl.path()));
        assert(json.results?.length === 3 || json.candles.length === 180);
      }
      await link("Method");
      await p.waitForSelector(".prose");
      await link("Archive");
      await p.getByLabel("Search Solana pools").fill("WIF");
      if (portable) {
        assert.equal(await p.locator("article").count(), 1);
        assert.deepEqual(errors, []);
        await p.close();
        continue;
      }
      await button("Search");
      await p.getByText("Live results").waitFor();
      await button("Measure next 3");
      await p.getByText(/3 checked/).waitFor();
      await select("Sort pools", "Drawdown");
      await link("Investigate");
      await p.waitForSelector(".chart");
      console.log("Live", await p.locator("h1").innerText());
      await link("Archive");
      await button("Recent pools");
      await p.getByText("Live results").waitFor();
      await button("Case studies");
      await p.route("**/v1/pools?**", (route) =>
        route.fulfill({ json: { pools: [] } }),
      );
      await button("Search");
      await p.getByText(/No matching pools/).waitFor();
      await p.route("**/v1/pools?**", (route) =>
        route.fulfill({ status: 429, json: { error: "Retry in one minute." } }),
      );
      await button("Search");
      await p.getByRole("alert").waitFor();
      assert.deepEqual(errors, []);
      await p.close();
    }
  } finally {
    await browser.close();
  }
})();
