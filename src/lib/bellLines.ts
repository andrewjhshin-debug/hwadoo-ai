// ─────────────────────────────────────────────────────────────
// 알림 문구 — 하루 세 번(아침 9시 · 점심 · 저녁)뿐. 제목은 핵심 말, 본문은 짧은 한 줄. 한 주로 돈다(일 → 토).
// 형(2027-01-02): 「넘 자주 말고 핵심만」「사시 유시 · 저녁 예불 · 공양 · 점심시간 포행 · 공덕 쌓기 · 회향 · 이번 주말 절 ·
// 불교가 궁금하세요 · 손잡고 절로. 불교 센스」「오글거리고 뭐 하십시오 하지 마」
// 되돌리지 말 것: ~하십시오, 기도문(~하소서), 용어 사전 풀이, 새벽 4시·아침 7시·오후 3시 종.
// 이름만 보고 잇지 말 것 — 비움(/empty)은 무지출 달력, 차 한 잔(/tea)은 후원 화면이다.
// 고치면 node scripts/bell-lines-check.mjs
// ─────────────────────────────────────────────────────────────

export type BellLine = { title: string; body: string; to: string };
type Row = readonly [title: string, body: string, to: string];

const 삼배 = "/sambae", 명상 = "/mung", 하심 = "/hasim", 절로 = "/pilgrimage", 초 = "/candle", 걷기 = "/walking", 서원 = "/wish", 집 = "/";
const 목탁 = "/moktak", 염주 = "/moktak?lane=yeomju", 종 = "/moktak?lane=bowl";

export const BELL_LINES: Record<string, readonly Row[]> = {
  // 아침 문안 — 화두가 없거나 모르는 사람
  "0900": [
    ["사시(巳時) · 마지", "지금 절에서는 부처님 밥 올리는 시간", 삼배],
    ["공덕 쌓기", "월요일은 삼배로 시작", 삼배],
    ["불교가 궁금하세요?", "하루 하나씩, 열두 개면 기초 끝", "/learn"],
    ["오늘의 화두", "하루에 물음 하나", 집],
    ["사시(巳時) · 공덕 쌓기", "염주 한 바퀴, 백팔 알", 염주],
    ["이번 주말, 절", "가까운 절 찾아보기", 절로],
    ["손잡고 절로", "같이 갈 사람 찾기", "/gathering"],
  ],
  "1130": [
    ["점심 공양", "남기지 않으면 그게 발우공양", 집],
    ["오시(午時) · 점심 공양", "밥 먹을 땐 밥만", 집],
    ["점심 포행", "밥 먹고 10분 걷기", 걷기],
    ["점심 공양", "오늘은 절밥처럼 나물로", 집],
    ["점심 포행", "커피 들고 한 바퀴", 걷기],
    ["오시(午時) · 공양", "스님들도 지금 점심시간", 집],
    ["점심 포행", "동네 한 바퀴도 수행", 걷기],
  ],
  "1800": [
    ["유시(酉時) · 저녁 예불", "절에 종 울리는 시간", 종],
    ["저녁 예불", "삼배로 하루 마무리", 삼배],
    ["회향", "오늘 쌓은 공덕 나누기", 초],
    ["유시(酉時) · 저녁 예불", "퇴근하고 5분 멍", 명상],
    ["공덕 쌓기", "하루 끝에 초 하나", 초],
    ["방하착(放下着)", "이번 주 일은 여기까지", 하심],
    ["유시(酉時) · 저녁 예불", "목탁 한 번 쳐 보기", 목탁],
  ],
};

// 이름 있는 날(feast.ts · bellDay.ts) — 아침 한 번만. 제목은 「오늘은 ○○」
export const DAY_LINES: Record<string, readonly [body: string, to: string]> = {
  "초하루": ["음력 1일, 절에 법회 있는 날", 절로],
  "약사재일": ["음력 8일, 약사여래의 날", 삼배],
  "보름": ["음력 15일, 절에 법회 있는 날", 절로],
  "지장재일": ["음력 18일, 지장보살의 날", 초],
  "관음재일": ["음력 24일, 관세음보살의 날", 염주],
  "입춘": ["봄의 첫날, 절에 입춘불공 있는 날", 절로],
  "춘분": ["낮과 밤의 길이가 같은 날", 명상],
  "하지": ["낮이 가장 긴 날", 걷기],
  "추분": ["다시 낮과 밤의 길이가 같은 날", 명상],
  "동지": ["절에서 팥죽 먹는 날", 절로],
  "설날": ["새해 복 많이 받으세요", 서원],
  "칠석": ["견우직녀 만나는 날", 서원],
  "추석": ["편안한 한가위 보내세요", 초],
  "출가재일": ["부처님이 출가한 날", 삼배],
  "열반재일": ["부처님이 열반한 날", 초],
  "부처님오신날": ["연등 보러 가는 날", 절로],
  "백중": ["조상님 생각하는 날", 초],
  "성도재일": ["부처님이 깨달은 날", 명상],
};

const 날이름 = ["하루", "이틀", "사흘", "나흘", "닷새", "엿새", "이레", "여드레", "아흐레", "열흘"];
export const 날수 = (n: number) => 날이름[n - 1] ?? `${n}일`;

const kst = (now: number) => new Date(now + 9 * 3600_000);
/** 한국 날짜 — 같은 종을 하루 두 번 안 울리는 표로도 쓴다 */
export const kstDay = (now: number) => kst(now).toISOString().slice(0, 10);

/** 이름 있는 날의 문구 — 아침 9시만 그날 말로 바뀐다 */
export function dayLine(day?: string | null): BellLine | null {
  const row = day ? DAY_LINES[day] : null;
  return row ? { title: `오늘은 ${day}`, body: row[0], to: row[1] } : null;
}
export function bellLine(slot: string, now: number): BellLine {
  const [title, body, to] = BELL_LINES[slot][kst(now).getUTCDay()];
  return { title, body, to };
}
// 화두를 들고 있는 사람
export const holdingLine = (day: number): BellLine => ({ title: `화두 ${날수(day)}째`, body: "오늘도 물음 하나", to: "/" });

/** 지금 울릴 종 — 예약은 그 시각이 든 한 시간 안에 온다(Vercel 무료). 그래서 「시」만 본다. 아침 문안(0900)은 딴 길 */
export function slotNow(now: number): string | null {
  const hh = kst(now).toISOString().slice(11, 13);
  return Object.keys(BELL_LINES).find((id) => id !== "0900" && id.startsWith(hh)) ?? null;
}
