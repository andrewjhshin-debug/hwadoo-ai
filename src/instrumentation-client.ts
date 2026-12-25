import { SENTRY_DSN } from "../sentry.dsn";

// Sentry 꾸러미(338KB)를 첫 짐에서 빼고 화면이 쉰 뒤에 부른다(12-25, 화면이 눌리기까지 0.25초 늦던 것).
// 그 사이 난 오류는 모아 두었다가 불러온 뒤 흘려보낸다. 사람이 쓴 글은 바깥으로 안 보낸다.
type S = typeof import("@sentry/nextjs");
let sentry: S | null = null;
const early: unknown[] = [];
const keep = (e: ErrorEvent) => early.push(e.error ?? e.message);
const keepR = (e: PromiseRejectionEvent) => early.push(e.reason);

if (typeof window !== "undefined" && process.env.NODE_ENV === "production") {
  window.addEventListener("error", keep);
  window.addEventListener("unhandledrejection", keepR);
  const boot = () =>
    import("@sentry/nextjs").then((m) => {
      m.init({ dsn: SENTRY_DSN, environment: process.env.NODE_ENV });
      sentry = m;
      window.removeEventListener("error", keep);
      window.removeEventListener("unhandledrejection", keepR);
      early.splice(0).forEach((e) => m.captureException(e));
    });
  if ("requestIdleCallback" in window) requestIdleCallback(() => void boot(), { timeout: 4000 });
  else setTimeout(() => void boot(), 3000);
}

export const onRouterTransitionStart = (...a: Parameters<S["captureRouterTransitionStart"]>) =>
  sentry?.captureRouterTransitionStart(...a);
