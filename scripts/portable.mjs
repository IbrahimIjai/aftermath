// Package the production browser bundle with verified Rust responses, without credentials.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const base = (process.env.API_URL || "http://localhost:8081").replace(
  /\/$/,
  "",
);
const snapshots = {};
for (const days of [30, 90, 180]) {
  const response = await fetch(base + "/v1/studies?days=" + days);
  assert(response.ok);
  const data = await response.json();
  assert.equal(data.length, 3);
  for (const h of data) assert.equal(h.stats.observations, days);
  snapshots[days] = data;
}
const dir = "web/dist";
const html = await readFile(dir + "/index.html", "utf8");
const js = await readFile(dir + html.match(/src="([^"]+\.js)"/)[1], "utf8");
const css = await readFile(dir + html.match(/href="([^"]+\.css)"/)[1], "utf8");
const packed = html
  .replace(
    /<script type="module".*?<\/script>/,
    () =>
      '<script id="edition" type="application/json">' +
      JSON.stringify(snapshots).replaceAll("<", "\\u003c") +
      '</script><script type="module">' +
      js.replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>");
assert(!/CG-[a-zA-Z0-9]{16}/.test(packed));
await mkdir("release", { recursive: true });
await writeFile("release/index.html", packed);
