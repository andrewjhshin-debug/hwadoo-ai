// ─────────────────────────────────────────────────────────────
// 아침 문안 — FCM 웹푸시 구독.
// · 토큰은 Firestore "push-tokens/{token}" 문서로 남는다
//   (문서 ID 자체가 토큰 — 추측할 수 없는 값이다)
// · 이 브라우저의 구독 여부는 localStorage 에 기억한다
// · VAPID 키(config.PUSH_VAPID_KEY)가 비어 있으면 조용히 접는다
// · 사이트를 보고 있는 동안 온 문안도 놓치지 않게, 포그라운드 수신도
//   서비스 워커의 알림으로 띄운다 (탭이 열려 있으면 백그라운드 수신기가
//   불리지 않아 "알림이 안 왔다"가 되기 때문)
// ─────────────────────────────────────────────────────────────

import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from "firebase/messaging";
import { deleteDoc, doc, setDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import { PUSH_VAPID_KEY } from "./config";
import { loadBellsLocal } from "./bells";

// 이 브라우저가 받은 토큰의 서랍 열쇠
const TOKEN_KEY = "hwadu.push.v1";

// ── 안드로이드 앱 — 웹뷰는 웹푸시를 못 받는다. 앱에 든 네이티브 알림 다리를 쓴다.
// 다리가 없는 옛 앱(2026-12-22 이전 빌드)이면 null → 「지원 안 함」으로 접힌다.
type 알림다리 = {
  checkPermissions(): Promise<{ receive: string }>;
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  unregister(): Promise<void>;
  addListener(ev: string, fn: (x: { value?: string; notification?: { data?: Record<string, string> } }) => void): Promise<{ remove(): Promise<void> }>;
};
function nativePush(): 알림다리 | null {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean; isPluginAvailable?: (n: string) => boolean; Plugins?: { PushNotifications?: 알림다리 } } }).Capacitor;
  if (!cap?.isNativePlatform?.() || !cap.isPluginAvailable?.("PushNotifications")) return null;
  return cap.Plugins?.PushNotifications ?? null;
}

// 앱에서 토큰 하나 받기 — register 뒤 registration 사건으로 온다
async function nativeToken(np: 알림다리): Promise<string | null> {
  return new Promise((done) => {
    let settled = false;
    const finish = (t: string | null) => { if (!settled) { settled = true; done(t); } };
    void Promise.resolve().then(() => np.addListener("registration", (x) => finish(x.value ?? null))).catch(() => finish(null));
    void Promise.resolve().then(() => np.addListener("registrationError", () => finish(null))).catch(() => finish(null));
    window.setTimeout(() => finish(null), 15000);
    void Promise.resolve().then(() => np.register()).catch(() => finish(null));
  });
}

export type PushResult = "granted" | "denied" | "unsupported" | "error";
export type PushState = "on" | "off" | "denied" | "unsupported";

// 브라우저가 웹푸시를 받을 수 있는가 — 키와 무관한 기기 능력만 본다.
// (아이폰 사파리는 홈 화면에 추가해야 serviceWorker + Notification 이 생긴다)
export async function isPushBrowserSupported(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (nativePush()) return true; // 앱은 네이티브 알림 — 웹뷰에 Notification 이 없다고 「못 받음」이라 적던 것(12-27)
  if (!("serviceWorker" in navigator)) return false;
  if (!("Notification" in window)) return false;
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

// 지금 이 자리에서 구독까지 갈 수 있는가 — 기기 능력 + VAPID 키 존재
export async function isPushSupported(): Promise<boolean> {
  if (nativePush()) return true;
  if (!PUSH_VAPID_KEY) return false;
  return isPushBrowserSupported();
}

// 아침 문안 받기 — 허락을 구하고, 토큰을 받아 도량 장부에 올린다
export async function enablePush(): Promise<PushResult> {
  if (!(await isPushSupported())) return "unsupported";
  const np = nativePush();
  if (np) {
    try {
      let p = await np.checkPermissions();
      if (p.receive !== "granted") p = await np.requestPermissions();
      if (p.receive !== "granted") return "denied";
      const token = await nativeToken(np);
      if (!token) return "error";
      await deleteDoc(doc(db, "push-tokens", token)).catch(() => {});
      await setDoc(doc(db, "push-tokens", token), {
        createdAt: Date.now(),
        uid: auth.currentUser?.uid ?? null,
        ua: navigator.userAgent.slice(0, 200),
        bells: loadBellsLocal(),
      });
      window.localStorage.setItem(TOKEN_KEY, token);
      return "granted";
    } catch {
      return "error";
    }
  }
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return "denied";

    const registration = await navigator.serviceWorker.register(
      "/firebase-messaging-sw.js"
    );
    const messaging = getMessaging(auth.app);
    const token = await getToken(messaging, {
      vapidKey: PUSH_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return "error";

    // 규칙상 이 문서는 create 만 열려 있다 — 남아 있던 옛 문서를 먼저 내려
    // 다시 구독해도 언제나 '새로 만들기'가 되게 한다
    await deleteDoc(doc(db, "push-tokens", token)).catch(() => {});
    await setDoc(doc(db, "push-tokens", token), {
      createdAt: Date.now(),
      uid: auth.currentUser?.uid ?? null,
      ua: navigator.userAgent.slice(0, 200),
      bells: loadBellsLocal(), // 전에 고른 예불 종을 새 토큰에도 이어 새긴다
    });
    try {
      window.localStorage.setItem(TOKEN_KEY, token);
    } catch {
      // 서랍에 못 적으면 화면은 '꺼짐'인데 문안만 오는 어긋난 상태가 된다 —
      // 방금 올린 문서와 토큰을 도로 내리고, 한 방향으로 실패를 알린다
      await deleteDoc(doc(db, "push-tokens", token)).catch(() => {});
      await deleteToken(messaging).catch(() => {});
      return "error";
    }
    return "granted";
  } catch {
    return "error";
  }
}

// 그만 받기 — 토큰을 지우고 장부에서도 내린다 (실패는 조용히)
export async function disablePush(): Promise<void> {
  try {
    const token = window.localStorage.getItem(TOKEN_KEY);
    // 장부 지우기와 토큰 무효화를 따로 — 한쪽이 멈춰도 다른 쪽은 끝난다.
    // (장부 지우기는 로그아웃 뒤에도 Firestore 가 마저 보낸다 — 규칙이 비로그인 delete 를 연다)
    const np = nativePush();
    await Promise.allSettled([
      token ? deleteDoc(doc(db, "push-tokens", token)) : Promise.resolve(),
      np ? np.unregister() : isPushBrowserSupported().then((ok) => (ok ? deleteToken(getMessaging(auth.app)) : false)),
    ]);
  } catch {
    // 조용히 — 어차피 서버 청소가 죽은 토큰을 걷어낸다
  } finally {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* 서랍이 없는 환경 */
    }
  }
}

// 예불 종 갱신 — 구독 중인 토큰 문서에 고른 종들을 새긴다.
// 규칙이 bells 한 칸만 고치는 update 를 허용한다 (토큰은 추측 불가한 값).
export async function updateBells(ids: string[]): Promise<boolean> {
  try {
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (!token) return false;
    await updateDoc(doc(db, "push-tokens", token), { bells: ids });
    return true;
  } catch {
    return false;
  }
}

// 지금 상태 — 화면이 무엇을 보여줄지 판별하는 헬퍼
export async function pushState(): Promise<PushState> {
  if (!(await isPushSupported())) return "unsupported";
  const np = nativePush();
  if (np) {
    const p = await np.checkPermissions().catch(() => ({ receive: "prompt" }));
    if (p.receive === "denied") return "denied";
    return p.receive === "granted" && window.localStorage.getItem(TOKEN_KEY) ? "on" : "off";
  }
  if (Notification.permission === "denied") return "denied";
  const token = window.localStorage.getItem(TOKEN_KEY);
  return token && Notification.permission === "granted" ? "on" : "off";
}

// 포그라운드 수신 — 탭이 열려 있는 동안 온 문안도 알림으로 띄운다.
// 레이아웃(VisitLedger)에서 한 번만 부른다. 실패는 전부 조용히.
let foregroundReady = false;
export async function initPushForeground(): Promise<void> {
  if (foregroundReady) return;
  const np = nativePush();
  if (np) {
    // 앱 — 알림을 눌러 들어오면 그 문안의 자리로 간다
    foregroundReady = true;
    // 일부 기기의 브리지는 Promise 가 아닌 손잡이를 돌려준다(.catch 없음 — Sentry 12-22). 감싸서 받는다
    void Promise.resolve().then(() => np.addListener("pushNotificationActionPerformed", (x) => {
      // 같은 사이트 안으로만 — 접두어 비교는 hwa-du.com.evil.com 에 속는다
      try {
        const u = new URL(x.notification?.data?.url ?? "/", window.location.origin);
        if (u.origin === window.location.origin) window.location.href = u.href;
      } catch { /* 이상한 주소면 그 자리에 둔다 */ }
    })).catch(() => { foregroundReady = false; });
    return;
  }
  try {
    if (!(await isPushSupported())) return;
    if (Notification.permission !== "granted") return;
    if (!window.localStorage.getItem(TOKEN_KEY)) return; // 구독한 브라우저만
    foregroundReady = true;
    const messaging = getMessaging(auth.app);
    onMessage(messaging, async (payload) => {
      try {
        const data = payload.data ?? {};
        const reg =
          (await navigator.serviceWorker.getRegistration(
            "/firebase-messaging-sw.js"
          )) ?? (await navigator.serviceWorker.ready);
        await reg.showNotification(data.title ?? "화두", {
          body: data.body ?? "",
          icon: "/icon.svg",
          tag: "hwadu-morning", // SW와 같은 tag — 새 문안이 옛것을 대체 (쌓이지 않음)
          renotify: true,
          data: { url: data.url ?? "/" },
        } as NotificationOptions);
      } catch {
        /* 못 띄워도 다음 문안에는 지장 없다 */
      }
    });
  } catch {
    foregroundReady = false;
  }
}
