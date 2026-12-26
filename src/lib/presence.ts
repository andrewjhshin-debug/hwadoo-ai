// ─────────────────────────────────────────────────────────────
// 실시간 접속 추적 — 얇은 문. 진짜 일은 presenceCore.ts 가 한다.
//
// 12-25 속도 점검: layout 의 Sidebar·MobileTabBar 가 이 파일을 물어서
// firebase/database(128KB)가 모든 화면 첫 짐에 실렸다. 접속자 수는 첫 그림에
// 필요 없다 — 화면이 한가해진 뒤에 불러온다. 부르는 쪽은 그대로다.
// ─────────────────────────────────────────────────────────────

type Core = typeof import("./presenceCore");

/** 한가할 때 core 를 불러 run 을 돌린다. 돌려받은 해제 함수는 그 전에 불려도 안전하다 */
function later(run: (m: Core) => () => void): () => void {
  if (typeof window === "undefined") return () => {};
  let off: (() => void) | null = null;
  let dead = false;
  const go = () => {
    import("./presenceCore")
      .then((m) => { if (dead) return; off = run(m); })
      .catch(() => {});
  };
  const w = window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  const idle = w.requestIdleCallback ? w.requestIdleCallback(go, { timeout: 3000 }) : null;
  const timer = idle === null ? window.setTimeout(go, 1500) : 0;
  return () => {
    dead = true;
    if (idle !== null) w.cancelIdleCallback?.(idle); else window.clearTimeout(timer);
    off?.();
  };
}

// 접속 시작 — 해제 함수를 반환한다 (useEffect cleanup에 쓴다)
export function initPresence(): () => void {
  return later((m) => m.initPresence());
}

// 전체 접속자 수 실시간 구독 — 해제 함수를 반환한다
export function watchOnlineCount(cb: (n: number) => void): () => void {
  return later((m) => m.watchOnlineCount(cb));
}
