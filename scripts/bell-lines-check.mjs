// 알림 문구 검사 — 일곱 벌씩인가(한 주), 안 겹치나, 누르면 열릴 방이 진짜 있나, 예약 시각마다 제 종이 잡히나
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Solar } from "lunar-javascript";
import { feastOf } from "../src/lib/feast.ts";
import { dayNameOf } from "../src/lib/bellDay.ts";
import { BELL_LINES, DAY_LINES, bellLine, dayLine, holdingLine, slotNow } from "../src/lib/bellLines.ts";
const root = new URL("../", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const ids = [...read("src/lib/bells.ts").matchAll(/id: "(\d{4})"/g)].map((m) => m[1]);
assert.deepEqual([...ids, "0900"].sort(), Object.keys(BELL_LINES).sort(), "설정의 종과 문구의 종이 다르다");
assert.ok(ids.length <= 2, "넘 자주 말고 — 아침 문안까지 하루 세 번"); // 형 2027-01-02
const lanes = [...read("src/components/HipLanes.tsx").matchAll(/^  \["(\w+)", "/gm)].map((m) => m[1]);
const all = [];
for (const rows of Object.values(BELL_LINES)) assert.equal(rows.length, 7);
for (const { title, body, to } of [...Object.values(BELL_LINES).flat().map(([title, body, to]) => ({ title, body, to })), ...Object.keys(DAY_LINES).map(dayLine), holdingLine(3)]) {
  all.push(`${title} / ${body}`);
  assert.ok(title.length <= 16 && body.length <= 20, `길다: ${title} / ${body}`);
  assert.ok(!/십시오|소서|지이다|습니다|입니다|합니다|[.!]/.test(title + body), `오글거린다: ${title} / ${body}`); // 형 2027-01-02
  const u = new URL(to, "https://x.test"), lane = u.searchParams.get("lane");
  assert.ok(existsSync(new URL(`src/app${u.pathname === "/" ? "" : u.pathname}/page.tsx`, root)), `없는 방: ${to}`);
  if (lane) assert.ok(lanes.includes(lane), `없는 물건: ${lane}`);
}
assert.equal(new Set(all).size, all.length, "겹치는 문구");
// 큰 재일 — 날짜가 맞고, 이름마다 문구가 있나
const 날 = {}; for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2028, 0, 1); t += 864e5) { const d = new Date(t).toISOString().slice(0, 10), f = feastOf(d); if (f) { (날[f.name] ??= []).push(d); assert.ok(existsSync(new URL(`src/app${f.to}/page.tsx`, root)), f.to); } }
assert.deepEqual([날["성도재일"][0], 날["부처님오신날"]], ["2027-01-15", ["2027-05-13"]]);
// 그 밖의 이름 있는 날 — 여섯 해치. 문구 없는 이름도, 안 오는 이름도 없어야 한다
const 이름 = {}; for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2033, 0, 1); t += 864e5) { const d = new Date(t).toISOString().slice(0, 10), n = feastOf(d)?.name ?? dayNameOf(d); if (n) (이름[n] ??= []).push(d); }
assert.deepEqual(Object.keys(이름).sort(), Object.keys(DAY_LINES).sort());
for (const [n, d] of [["설날", "2027-02-07"], ["추석", "2027-09-15"], ["동지", "2027-12-22"], ["관음재일", "2027-01-31"]]) assert.ok(이름[n].includes(d), n + 이름[n]);
for (let y = 2027; y < 2033; y++) for (const [md, q] of [["입춘", 1], ["춘분", 2], ["하지", 5], ["추분", 8], ["동지", 11]]) {
  const d = 이름[md].filter((x) => x.startsWith(String(y))); assert.equal(d.length, 1, md + y);
  const at = Solar.fromYmd(...d[0].split("-").map(Number)).getLunar().getPrevJieQi(true).getSolar(); assert.ok(at.getHour() < 23 && at.getMonth() === q + 1, `한국 날짜와 다르다: ${md} ${d}`);
}
assert.equal(dayLine("성도재일").title, "오늘은 성도재일"); assert.equal(dayLine(null), null);
// 예약마다 그 한 시간 안 어느 때 와도 제 종이어야 한다
const crons = JSON.parse(read("vercel.json")).crons.filter((c) => c.path === "/api/push/bell").map((c) => +c.schedule.split(" ")[1]);
const hit = crons.map((h) => { const s = [0, 30, 59].map((m) => slotNow(Date.UTC(2027, 0, 1, h, m))); assert.equal(new Set(s).size, 1); return s[0]; });
assert.deepEqual(hit.sort(), ids.sort());
for (let h = 0; h < 24; h++) if (!crons.includes(h)) assert.equal(slotNow(Date.UTC(2027, 0, 1, h, 10)), null);
// 한국 요일로 센다 — 2027-01-01 은 금요일
assert.equal(bellLine("0900", Date.UTC(2027, 0, 1)).title, "이번 주말, 절");
assert.equal(bellLine("0900", Date.UTC(2027, 0, 4)).body, "월요일은 삼배로 시작");
assert.equal(bellLine("1800", Date.UTC(2027, 0, 1, 9)).to, "/hasim");
assert.equal(holdingLine(3).title, "화두 사흘째"); assert.equal(holdingLine(11).title, "화두 11일째");
console.log(`통과 — 문구 ${all.length}개, 하루 ${ids.length + 1}번`);
