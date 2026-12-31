// 알림이 이름을 부르는 날 — 큰 재일(feast.ts) 말고 명절·절기·다달이 재일. 서버(알림)만 쓴다: 절기 계산이 무거워 화면에 싣지 않는다
// 문구는 bellLines.ts 의 DAY_LINES(이름으로 잇는다). 겹치면 명절 > 절기 > 다달이
import KoreanLunarCalendar from "korean-lunar-calendar";
import { Solar } from "lunar-javascript";

const 명절: Record<string, string> = { "1-1": "설날", "7-7": "칠석", "8-15": "추석" };
// ponytail: 절기는 북경 시각 — 밤 11시대에 들면 한국은 다음날이다. 이 다섯은 2032년까지 그런 해가 없다(검사가 본다)
const 절기: Record<string, string> = { 立春: "입춘", 春分: "춘분", 夏至: "하지", 秋分: "추분", 冬至: "동지" };
const 다달이: Record<number, string> = { 1: "초하루", 8: "약사재일", 15: "보름", 18: "지장재일", 24: "관음재일" };

/** 「2027-01-31」 → 그날의 이름 */
export function dayNameOf(day: string): string | null {
  const [y, m, d] = day.split("-").map(Number);
  const c = new KoreanLunarCalendar();
  if (!c.setSolarDate(y, m, d)) return null;
  const l = c.getLunarCalendar();
  return (l.intercalation ? null : 명절[`${l.month}-${l.day}`]) ?? 절기[Solar.fromYmd(y, m, d).getLunar().getJieQi()] ?? 다달이[l.day] ?? null;
}
