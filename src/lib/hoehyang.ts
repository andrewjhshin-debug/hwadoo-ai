// 회향 게이지 — 오늘 몫(21,600)을 다 채운 뒤 넘치는 공덕이 여기 찬다.
// 한 바퀴 차면 0 으로 돌아가고 「보낼 것」이 하나 는다. 보내는 일은 HoehyangPop 이 한다.
import { DAILY_TOTAL_CAP } from "./merit";
import { visitDayKey } from "@/components/VisitLedger";

export const HOE_EVENT = "hwadu-hoe-updated";
export const HOE_CAP = 5; // 서버 SEND_CAP 과 같아야 한다
const KEY = "hwadu.hoe.v1";

export type Hoe = { day: string; fill: number; made: number; queue: number };

export function loadHoe(): Hoe {
  const day = visitDayKey();
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || "null") as Hoe | null;
    if (p && p.day === day) return p;
    // 날이 바뀌면 게이지는 0 — 못 보낸 것(queue)은 들고 간다
    return { day, fill: 0, made: 0, queue: p?.queue ?? 0 };
  } catch {
    return { day, fill: 0, made: 0, queue: 0 };
  }
}

function save(h: Hoe) {
  try { localStorage.setItem(KEY, JSON.stringify(h)); } catch { /* 서랍이 막혀도 수행은 된다 */ }
  try { window.dispatchEvent(new CustomEvent(HOE_EVENT)); } catch { /* 서버 */ }
}

/** 넘친 공덕을 붓는다 */
export function pourHoe(n: number) {
  if (typeof window === "undefined" || n <= 0) return;
  const h = loadHoe();
  if (h.made >= HOE_CAP) return;
  h.fill += n;
  while (h.fill >= DAILY_TOTAL_CAP && h.made < HOE_CAP) {
    h.fill -= DAILY_TOTAL_CAP;
    h.made += 1;
    h.queue += 1;
  }
  if (h.made >= HOE_CAP) h.fill = 0;
  save(h);
}

// 오늘 몫을 다 보낸 계정은 내일(KST)까지 보내기를 쉰다 — 받기 확인은 계속한다
const WAIT = "hwadu.hoe.wait";
export const hoeWaiting = (uid: string, day: string) => {
  try { return localStorage.getItem(WAIT) === `${uid}:${day}`; } catch { return false; }
};
export const hoeWait = (uid: string, day: string) => {
  try { localStorage.setItem(WAIT, `${uid}:${day}`); } catch { /* 막혀도 그만 */ }
};

export function takeQueued() {
  const h = loadHoe();
  if (h.queue > 0) { h.queue -= 1; save(h); }
}
