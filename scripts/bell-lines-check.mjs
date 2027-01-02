// 알림 문구 검사 — 열네 벌씩인가(두 주), 안 겹치나, 누르면 열릴 방이 진짜 있나, 예약 시각마다 제 종이 잡히나
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { Solar } from "lunar-javascript";
import { feastOf } from "../src/lib/feast.ts";
import { dayNameOf } from "../src/lib/bellDay.ts";
import { BELL_LINES, DAY_LINES, HOLDING, bellLine, dayLine, holdingLine, slotNow } from "../src/lib/bellLines.ts";
const root = new URL("../", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const ids = [...read("src/lib/bells.ts").matchAll(/id: "(\d{4})"/g)].map((m) => m[1]);
assert.deepEqual([...ids, "0900"].sort(), Object.keys(BELL_LINES).sort(), "설정의 종과 문구의 종이 다르다");
assert.equal(HOLDING.length, 7);
const lanes = [...read("src/components/HipLanes.tsx").matchAll(/^  \["(\w+)", "/gm)].map((m) => m[1]);
const all = [];
for (const { rows } of Object.values(BELL_LINES)) assert.equal(rows.length, 14);
for (const rows of Object.values(DAY_LINES)) assert.equal(rows.length, 3);
for (const { title, rows } of [...Object.values(BELL_LINES), ...Object.entries(DAY_LINES).map(([n, rows]) => ({ title: `오늘은 ${n}입니다`, rows }))]) {
  for (const [body, to] of rows) {
    all.push(body);
    assert.ok(title.length <= 20 && body.length <= 42, `길다: ${title} / ${body}`); // 폰 알림 두 줄
    assert.ok(!body.includes("?"), `놀리듯 묻지 않는다: ${body}`); // 형 2027-01-01
    assert.ok(!/108배|죄|고통|괴로|지옥|극락|목숨|참회/.test(body), `과하다: ${body}`); // 형 2027-01-01 저녁
    const u = new URL(to, "https://x.test"), lane = u.searchParams.get("lane");
    assert.ok(existsSync(new URL(`src/app${u.pathname === "/" ? "" : u.pathname}/page.tsx`, root)), `없는 방: ${to}`);
    if (lane) assert.ok(lanes.includes(lane), `없는 물건: ${lane}`);
  }
}
// 큰 재일 — 날짜가 맞고, 이름마다 문구가 있고, 없는 종을 적지 않았나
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
assert.deepEqual(bellLine("0400", Date.UTC(2027, 0, 14, 19), "성도재일").title, "오늘은 성도재일입니다");
assert.equal(bellLine("1500", Date.UTC(2027, 0, 15, 6), "성도재일").title, "오후 정진 — 신시(申時)");
assert.equal(dayLine("0700", "동지"), null);
assert.equal(dayLine("0900", null), null);
assert.equal(new Set(all).size, all.length, "겹치는 문구");
// 예약마다 그 한 시간 안 어느 때 와도 제 종이어야 한다
const crons = JSON.parse(read("vercel.json")).crons.filter((c) => c.path === "/api/push/bell").map((c) => +c.schedule.split(" ")[1]);
assert.equal(crons.length, ids.length);
const hit = crons.map((h) => { const s = [0, 30, 59].map((m) => slotNow(Date.UTC(2027, 0, 1, h, m))); assert.equal(new Set(s).size, 1); return s[0]; });
assert.deepEqual(hit.sort(), ids.sort());
for (let h = 0; h < 24; h++) if (!crons.includes(h)) assert.equal(slotNow(Date.UTC(2027, 0, 1, h, 10)), null);
// 2027-01-01 은 금요일 — 한국 날짜로 요일을 센다(UTC 로는 아직 목요일인 새벽 종)
assert.equal(bellLine("1500", Date.UTC(2027, 0, 1, 6)).to, "/pilgrimage");
assert.equal(bellLine("0400", Date.UTC(2026, 11, 31, 19)).to, "/bae");
// 두 주 내내 다른 말, 요일은 제자리(금요일 오후 = 주말에 절)
assert.equal(new Set(Array.from({ length: 14 }, (_, i) => bellLine("1500", Date.UTC(2027, 0, 1 + i, 6)).body)).size, 14);
assert.equal(bellLine("1500", Date.UTC(2027, 0, 8, 6)).to, "/pilgrimage");
assert.equal(bellLine("0700", Date.UTC(2027, 0, 3, 22)).to, "/sambae");
assert.equal(holdingLine(3, 0).title, "물음을 든 지 사흘째입니다");
assert.equal(holdingLine(11, 0).title, "물음을 든 지 11일째입니다");
console.log(`통과 — 문구 ${all.length + HOLDING.length}개, 종 ${ids.length}개`);
