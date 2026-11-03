import { chromium } from "playwright-core"; import { EXE } from "./core/render/browser.mjs";
import http from "http"; import fs from "fs"; import path from "path";
const ROOT = "/Users/mtmgroup/rabona/promo-posts";
const types = { ".html": "text/html", ".woff2": "font/woff2" };
const srv = http.createServer((req, res) => { const f = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); } res.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res); }).listen(4567);
const b = await chromium.launch({ executablePath: EXE });
const p = await b.newPage({ viewport: { width: 1080, height: 1440 }, deviceScaleFactor: 1 });
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("requestfailed", (r) => errs.push("failed " + r.url()));
for (let n = 1; n <= 10; n++) {
  await p.goto(`http://localhost:4567/post.html?n=${n}`, { waitUntil: "networkidle" });
  await p.waitForSelector("body[data-ready='1']"); await p.waitForTimeout(300);
  const overflow = await p.evaluate(() => { const cta = document.querySelector(".cta").getBoundingClientRect(); const items = [...document.querySelectorAll(".page > *:not(.cta):not(.foot)")]; const lastBottom = Math.max(...items.map(e => e.getBoundingClientRect().bottom)); return { gapAboveCta: Math.round(cta.top - lastBottom), ctaBottom: Math.round(cta.bottom), wide: [...document.querySelectorAll("*")].filter(e => e.getBoundingClientRect().right > 1080.5).length }; });
  await p.screenshot({ path: `${ROOT}/out/rabona-day-${String(n).padStart(2, "0")}.png` });
  console.log(`day ${n}:`, JSON.stringify(overflow));
}
console.log("errors:", errs.length ? errs : "none");
await b.close(); srv.close();
