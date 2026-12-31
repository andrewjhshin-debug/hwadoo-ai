// 메뉴 찾기 검사 — 길이 다 있나, 형이 칠 법한 말로 제 방이 맨 앞에 오나
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { MENU, findRooms } from "../src/lib/menu.ts";
const root = new URL("../", import.meta.url);
const all = [...MENU.flatMap((g) => g.rooms), ...["ㅇ", "공덕", "약관", "내 정보", "법당", "인연"].flatMap(findRooms)];
for (const [href] of all) { const p = new URL(href, "https://x.test").pathname; assert.ok(existsSync(new URL(`src/app${p === "/" ? "" : p}/page.tsx`, root)), `없는 길 ${href}`); }
const first = { "백팔배": "/bae", "108": "/bae", "ㅂㅍㅂ": "/bae", "ㅅㅈㄱㅈㄹ": "/pilgrimage", "템플": "/pilgrimage", "환불": "/lotus", "알림": "/settings/preferences", "탈퇴": "/settings", "로그아웃": "/settings", "목탁": "/moktak?lane=moktak", "사주": "/saju", "강아지": "/pet", "걷기": "/walking", "불교공부": "/learn", "쪽지": "/letters", "약관": "/terms", "멍": "/mung", "반야심경": "/sutra", "緣": "/gathering", " 연꽃 ": "/lotus", "북": "/moktak?lane=drum" };
for (const [q, href] of Object.entries(first)) assert.equal(findRooms(q)[0]?.[0], href, `「${q}」 → ${findRooms(q).map((r) => r[1])}`);
assert.deepEqual(findRooms(""), []); assert.deepEqual(findRooms("없는메뉴"), []); assert.deepEqual(findRooms("절운"), []);
console.log(`통과 — 방 ${new Set(all.map((r) => r[0])).size}곳, 찾는 말 ${Object.keys(first).length}개`);
