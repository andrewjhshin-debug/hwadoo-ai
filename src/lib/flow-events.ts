// 클라이언트 전용 아님 — window 가드로 서버에서는 아무것도 안 한다(merit.ts 가 서버에서도 읽힌다).
// Same Google Analytics command queue already installed by the root layout.
// Only fixed event names are sent: no account IDs, photo data or message text.
export type FlowEvent = "sign_up" | "login" | "profile_saved" | "photo_registered" | "photo_retry" | "photo_failed" | "like_sent" | "match_created" | "conversation_opened" | "first_message_sent" | "message_sent" | "lotus_viewed" | "checkout_started" | "order_submitted" | "practice_started" | "hwadu_received" | "thought_written" | "journal_saved" | "try_done" | "merit_today";
export function flowEvent(name: FlowEvent) {
  if (typeof window === "undefined" || navigator.doNotTrack === "1") return;
  try {
    const target = window as Window & { dataLayer?: unknown[] };
    const layer = target.dataLayer ??= [];
    // gtag commands use an arguments object, including before its script loads.
    // eslint-disable-next-line prefer-rest-params -- Match the existing gtag command protocol.
    (function queue(..._args: unknown[]) { layer.push(arguments); })("event", name);
  } catch { /* Metrics never block an action. */ }
}

/** 하루 한 번만 — 「오늘 수행한 사람」 세기. 날짜는 기기 시각 기준 */
export function flowEventDaily(name: FlowEvent) {
  if (typeof window === "undefined") return;
  try {
    const k = `hwadu.ev.${name}`, d = new Date().toDateString();
    if (localStorage.getItem(k) === d) return;
    localStorage.setItem(k, d);
    flowEvent(name);
  } catch { /* 저장 못 해도 수행은 계속 */ }
}
