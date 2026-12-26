import { SENTRY_DSN } from "../../sentry.dsn";

// 오류 수집(Sentry) — **첫 오류가 났을 때만** 꾸러미를 부른다.
// 쉰 뒤에 불러도 켜는 데만 느린 폰에서 2.5초를 멈췄고, error.tsx 가 정적으로 물어 첫 짐에도 실렸다(12-26 재서 앎).
// 오류가 없는 사람(거의 전부)은 이제 한 줄도 안 받는다. 사람이 쓴 글은 바깥으로 안 보낸다.
let boot: Promise<typeof import("@sentry/nextjs")> | null = null;
const onError = (e: ErrorEvent) => report(e.error ?? e.message);
const onReject = (e: PromiseRejectionEvent) => report(e.reason);

export function report(error: unknown) {
  if (typeof window === "undefined" || process.env.NODE_ENV !== "production") return;
  boot ??= import("@sentry/nextjs").then((m) => {
    m.init({ dsn: SENTRY_DSN, environment: process.env.NODE_ENV });
    // 이제부터는 Sentry 가 제 손으로 듣는다 — 두 번 보내지 않는다
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onReject);
    return m;
  });
  boot.then((m) => m.captureException(error)).catch(() => { boot = null; }); // 못 받았으면 다음 오류 때 다시
}

export function listenErrors() {
  if (typeof window === "undefined" || process.env.NODE_ENV !== "production") return;
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onReject);
}
