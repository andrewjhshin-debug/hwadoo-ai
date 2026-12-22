// 숫자 보기 이벤트가 실제로 dataLayer 에 남는지 — node scripts/flow-ev-check.mjs (next start -p 3100 띄운 뒤)
import { chromium } from "playwright-core";
const now = Date.now();
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ev = (pg) => pg.evaluate(() => (window.dataLayer || []).filter(a => a[0] === "event").map(a => a[1]));
// 1) 사유의 방 — 한 줄 쓰기
let pg = await b.newPage({ viewport: { width: 390, height: 844 } });
await pg.addInitScript(s => localStorage.setItem("hwadoo-store-v1", s), JSON.stringify({ current: { hwaduId: "mu", receivedAt: now - 86400000, durationDays: 7 }, history: [], received: 1 }));
await pg.goto("http://localhost:3100/room", { waitUntil: "load", timeout: 120000 });
await pg.waitForTimeout(4000);
await pg.getByPlaceholder("떠오르는 것을 적어 두세요").fill("시험 한 줄");
await pg.keyboard.press("Enter");
await pg.waitForTimeout(1500);
const room = await ev(pg); console.log("room:", room.join(","));
if (!room.includes("thought_written")) throw new Error("thought_written 없음");
await pg.close();
// 2) 홈 — 새 화두 받기
pg = await b.newPage({ viewport: { width: 390, height: 844 } });
await pg.goto("http://localhost:3100/", { waitUntil: "load", timeout: 120000 });
await pg.waitForTimeout(4000);
await pg.getByText("새 화두 받기").first().click();
await pg.waitForTimeout(2000);
const home = await ev(pg); console.log("home:", home.join(","));
if (!home.includes("hwadu_received")) throw new Error("hwadu_received 없음");
await b.close();
console.log("OK");
