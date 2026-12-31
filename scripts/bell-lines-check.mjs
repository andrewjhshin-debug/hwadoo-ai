// 알림 문구 검사 — 일곱 벌씩인가, 안 겹치나, 누르면 열릴 방이 진짜 있나, 예약 시각마다 제 종이 잡히나
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { BELL_LINES, HOLDING, bellLine, holdingLine, slotNow } from "../src/lib/bellLines.ts";
const root = new URL("../", import.meta.url), read = (p) => readFileSync(new URL(p, root), "utf8");
const ids = [...read("src/lib/bells.ts").matchAll(/id: "(\d{4})"/g)].map((m) => m[1]);
assert.deepEqual([...ids, "0900"].sort(), Object.keys(BELL_LINES).sort(), "설정의 종과 문구의 종이 다르다");
assert.equal(HOLDING.length, 7);
const lanes = [...read("src/components/HipLanes.tsx").matchAll(/^  \["(\w+)", "/gm)].map((m) => m[1]);
const all = [];
for (const [id, rows] of Object.entries(BELL_LINES)) {
  assert.equal(rows.length, 7, id);
  for (const [title, body, to] of rows) {
    all.push(title + body);
    assert.ok(title.length <= 20 && body.length <= 24, `길다: ${title} / ${body}`);
    const u = new URL(to, "https://x.test"), lane = u.searchParams.get("lane");
    assert.ok(existsSync(new URL(`src/app${u.pathname === "/" ? "" : u.pathname}/page.tsx`, root)), `없는 방: ${to}`);
    if (lane) assert.ok(lanes.includes(lane), `없는 물건: ${lane}`);
  }
}
assert.equal(new Set(all).size, all.length, "겹치는 문구");
// 예약마다 그 한 시간 안 어느 때 와도 제 종이어야 한다
const crons = JSON.parse(read("vercel.json")).crons.filter((c) => c.path === "/api/push/bell").map((c) => +c.schedule.split(" ")[1]);
assert.equal(crons.length, ids.length);
const hit = crons.map((h) => { const s = [0, 30, 59].map((m) => slotNow(Date.UTC(2027, 0, 1, h, m))); assert.equal(new Set(s).size, 1); return s[0]; });
assert.deepEqual(hit.sort(), ids.sort());
for (let h = 0; h < 24; h++) if (!crons.includes(h)) assert.equal(slotNow(Date.UTC(2027, 0, 1, h, 10)), null);
// 2027-01-01 은 금요일 — 한국 날짜로 요일을 센다(UTC 로는 아직 목요일인 새벽 종)
assert.equal(bellLine("1500", Date.UTC(2027, 0, 1, 6)).to, "/pilgrimage");
assert.equal(bellLine("0400", Date.UTC(2026, 11, 31, 19)).title, "도량석 도는 시간입니다");
assert.equal(holdingLine(3, 0).title, "물음을 든 지 사흘째입니다");
assert.equal(holdingLine(11, 0).title, "물음을 든 지 11일째입니다");
console.log(`통과 — 문구 ${all.length + HOLDING.length}개, 종 ${ids.length}개`);
