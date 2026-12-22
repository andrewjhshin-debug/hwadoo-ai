// 그림을 webp 로 바꾼 뒤 — 로컬(새)과 운영(옛)을 같은 크기로 찍어 나란히 본다. 깨진 그림(naturalWidth 0)도 센다.
import { chromium } from "playwright-core";
const out = process.argv[2], pages = ["/moktak", "/tower", "/sambae", "/"];
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
for (const [tag, base] of [["new", "http://localhost:3100"], ["old", "https://www.hwa-du.com"]]) {
  for (const p of pages) {
    const pg = await b.newPage({ viewport: { width: 390, height: 844 } });
    const bad = [];
    pg.on("response", r => { if (r.status() >= 400 && /\.(png|webp)/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    await pg.goto(base + p, { waitUntil: "load", timeout: 120000 });
    await pg.waitForTimeout(5000);
    const broken = await pg.evaluate(() => [...document.images].filter(i => i.complete && i.naturalWidth === 0).map(i => i.src));
    console.log(tag, p, "bad:", bad.length, "broken:", broken.length, bad.concat(broken).slice(0, 3).join(" | "));
    await pg.screenshot({ path: `${out}/${tag}${p.replace(/\//g, "_") || "_home"}.png` });
    await pg.close();
  }
}
await b.close();
