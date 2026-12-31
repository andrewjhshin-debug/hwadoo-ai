// 큰 재일 — 음력으로 해마다 오는 다섯 날. 홈의 오늘 줄·운세·알림이 같이 본다.
// 알림 문구는 bellLines.ts 의 DAY_LINES(이름으로 잇는다). 검사: node scripts/bell-lines-check.mjs
import KoreanLunarCalendar from "korean-lunar-calendar";

export type Feast = { name: string; say: string; to: string };

const FEASTS: Record<string, Feast> = {
  "2-8": { name: "출가재일", say: "성을 나와 길에 오르신 날.", to: "/sambae" },
  "2-15": { name: "열반재일", say: "부처님이 열반에 드신 날.", to: "/candle" },
  "4-8": { name: "부처님오신날", say: "부처님이 태어나신 날.", to: "/pilgrimage" },
  "7-15": { name: "백중", say: "먼저 가신 분을 기리는 날.", to: "/candle" },
  "12-8": { name: "성도재일", say: "새벽 별을 보고 깨달으신 날.", to: "/mung" },
};

/** 「2027-01-15」 → 그날의 큰 재일. 윤달은 치지 않는다 */
export function feastOf(day: string): Feast | null {
  const [y, m, d] = day.split("-").map(Number);
  const c = new KoreanLunarCalendar();
  if (!c.setSolarDate(y, m, d)) return null;
  const l = c.getLunarCalendar();
  return l.intercalation ? null : FEASTS[`${l.month}-${l.day}`] ?? null;
}
