// ─────────────────────────────────────────────────────────────
// 동기화 — 로그인하면 기록이 계정에 모인다.
// · 로그인 순간: 이 브라우저의 기록이 이 계정의 것일 때만 합친다
//   (다른 계정의 기록이 남아 있으면 합치지 않고 계정의 기록으로 갈아끼운다)
// · 그 후: 기록이 바뀔 때마다 조용히 계정으로 올린다 (0.8초 디바운스)
// · 로그아웃: 못 올린 변화를 마저 올린 뒤, 계정에 모인 기록은 이 기기에서 비운다
//   (로그인 전의 기록은 주인이 없으므로 그대로 둔다)
//
// 오르내리는 것은 둘이다 —
//   store : 화두 서랍(참구 중인 것 · 회향한 것)
//   me    : 법명과 얼굴
//   장부  : 공덕과 하루치 — 이 앱이 **쌓는다고 말하는 바로 그것**.
//           여태 브라우저에만 있어서 폰을 바꾸면 0 부터였다.
// 법명은 장부와 따로 흐른다. 한 줄에 태웠더니 글 한 자 고칠 때마다
// 이름까지 오갔고, 반대로 이름만 고친 날은 장부 잠금에 걸려 영영
// 안 올라갔다. 폰에서 법명을 고쳤는데 노트북은 옛 이름이던 까닭이다.
// ─────────────────────────────────────────────────────────────

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithCustomToken,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  getAdditionalUserInfo,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signOut,
  type User,
  type UserCredential,
} from "firebase/auth";
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { kvAdopt, kvClear, kvFlush, kvStart, kvStop } from "./kvSync";
import { flowEvent } from "./flow-events";
import { mergeSavedSentences, normalizeSavedSentences } from "./savedSentences";
import {
  applyRemoteStore,
  cleanupHistory,
  clearStore,
  emptyStore,
  loadStore,
  sessionKey,
  type Session,
  type Store,
} from "./store";
import { decrementHolding } from "./holding";
import { resetVisits } from "@/components/VisitLedger";
import { resetMeditations } from "./meditation";
import { isAdminAccount } from "./config";
import {
  applyRemoteMerit,
  mergeMerit,
  peekMerit,
  setMeritAccount,
  setOwner,
  MERIT_EVENT,
  type MeritLedger,
} from "./merit";
import {
  mergeSil,
  set실주인,
  실읽기,
  실쓰기,
  SIL_EVENT,
  type 실,
} from "./sil";
import {
  applyRemoteDaily,
  mergeDaily,
  peekDaily,
  setDailyAccount,
  DAILY_EVENT,
  type DailyBook,
} from "./daily";
import {
  applyRemoteMe,
  ME_EVENT,
  mergeMe,
  normalizeMe,
  peekMe,
  pickMe,
  resetMe,
  sameMe,
  type Me,
} from "./me";

// Firestore는 undefined 값을 거부한다 — JSON 왕복으로 걷어낸다
function clean<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

// 키 순서에 흔들리지 않는 직렬화.
// (Firestore 는 맵 필드를 알파벳순으로 돌려주므로 그냥 stringify 로 견주면
//  내용이 같아도 늘 다르게 보인다)
function canon(value: unknown): string {
  return JSON.stringify(value, (_key, val) => {
    if (val && typeof val === "object" && !Array.isArray(val)) {
      return Object.fromEntries(
        Object.entries(val as Record<string, unknown>).sort(([a], [b]) =>
          a < b ? -1 : a > b ? 1 : 0
        )
      );
    }
    return val;
  });
}

// 서버에서 온 것의 모양은 믿을 수 없다 — 최소한만 다듬는다
function normalize(raw: Store | null | undefined): Store | null {
  if (!raw || typeof raw !== "object") return null;
  return {
    ...raw,
    current: raw.current ?? null,
    history: Array.isArray(raw.history) ? raw.history : [],
    received: typeof raw.received === "number" ? raw.received : 0,
    savedSentences: normalizeSavedSentences(raw.savedSentences),
  };
}

// 회향 기록은 합집합 — 어느 쪽에만 있는 글도 잃지 않는다 (로그인 순간에만 쓴다)
function mergeHistory(older: Session[], newer: Session[]): Session[] {
  const map = new Map<string, Session>();
  for (const s of [...older, ...newer]) map.set(sessionKey(s), s);
  return [...map.values()].sort((a, b) => a.receivedAt - b.receivedAt);
}

// 두 기록을 합친다 — 회향 기록은 합집합, 진행 중인 화두는 이 기기 우선.
// 합친 뒤 청소를 지나므로, 어느 쪽에 쌓였던 중복·체험 기록도 되살아나지 않는다.
function mergeStores(local: Store, cloud: Store | null): Store {
  if (!cloud) return local;
  const history = cleanupHistory(mergeHistory(cloud.history, local.history));
  return {
    current: local.current ?? cloud.current ?? null,
    history,
    savedSentences: mergeSavedSentences(local.savedSentences, cloud.savedSentences),
    received: Math.max(local.received, cloud.received, history.length),
    defaultDays: local.defaultDays ?? cloud.defaultDays,
    audience: local.audience ?? cloud.audience,
    gender: local.gender ?? cloud.gender,
  };
}

// 다른 기기의 기록을 받아들인다 — 회향 기록은 원격을 그대로 따른다.
// 합집합이 아니다: 합치면 지운 기록이 스냅샷마다 부활한다 — 삭제가 이겨야 한다.
// (pendingLocal 가드가 있어 내 변화가 서버에 확정되기 전에는 이 함수까지
//  오지 않으므로, 이 기기에만 있던 회향이 유실될 걱정은 없다)
function adoptRemote(remote: Store, local: Store): Store {
  const next: Store = {
    ...remote,
    history: cleanupHistory(remote.history),
    savedSentences: mergeSavedSentences(local.savedSentences, remote.savedSentences),
  };
  const r = remote.current;
  const l = local.current;
  // 같은 화두를 양쪽에서 보고 있다면, 쓰던 글이 짧아지는 일은 없게 한다
  if (r && l && sessionKey(r) === sessionKey(l)) {
    next.current = {
      ...r,
      notes: (l.notes?.length ?? 0) > (r.notes?.length ?? 0) ? l.notes : r.notes,
      journal: r.journal ?? l.journal,
      journalAt: r.journalAt ?? l.journalAt,
    };
  }
  next.received = Math.max(remote.received, local.received, next.history.length);
  return next;
}

// 텅 비고 주인도 없는 기록 — 로그아웃으로 비운 자리다.
// 이런 것은 계정으로 올리지 않는다 (다른 탭을 타고 계정의 기록을 지우지 않도록)
function isBlank(s: Store): boolean {
  return (
    !s.current &&
    s.history.length === 0 &&
    !s.savedSentences?.length &&
    s.received === 0 &&
    s.ownerUid === undefined
  );
}

// 들고 있던 화두가 갈리면 참구 인원을 맞춘다
// (이 기기가 센 화두만 빠진다 — holding.ts 의 장부가 지켜 준다)
function releaseHolding(before: Store, after: Store) {
  const prev = before.current?.hwaduId;
  if (prev && prev !== after.current?.hwaduId) decrementHolding(prev);
}

let stopPush: (() => void) | null = null;
let flushPush: (() => Promise<void>) | null = null;
let syncingUid: string | null = null;
let generation = 0;

async function startSync(uid: string) {
  if (syncingUid === uid) return; // 이미 이 계정을 지켜보고 있다
  syncingUid = uid;
  const gen = ++generation;

  // 앞 계정의 못 올린 변화를 마저 올리고 나서 손을 뗀다
  await flushPush?.();
  if (gen !== generation) return; // 그사이 또 계정이 바뀌었다
  stopPushing();

  const ref = doc(db, "users", uid);

  // 1) 합치기 — 이 브라우저의 기록이 이 계정의 것일 때만
  const snap = await getDoc(ref);
  if (gen !== generation) return;
  const cloud = normalize(snap.exists() ? (snap.data().store as Store) : null);
  const local = loadStore();
  const mine = local.ownerUid === undefined || local.ownerUid === uid;
  const merged: Store = mine
    ? { ...mergeStores(local, cloud), ownerUid: uid }
    : // 앞사람의 기록이다 — 합치지 않고 이 계정의 것으로 갈아끼운다
      { ...(cloud ?? emptyStore()), ownerUid: uid };
  // 공덕·하루 장부를 **이 계정의 칸으로 옮긴다.**
  // 지우지 않는다 — 장부는 아직 서버로 안 올라가니 서랍이 유일본이다.
  // mine 이면 로그인 전에 쌓던 것을 그대로 물려받고, 아니면(앞사람의
  // 브라우저면) 손대지 않고 이 계정의 빈 칸에서 새로 시작한다.
  // 앞사람 것은 그 사람 칸에 그대로 남아, 다시 들어오면 되찾는다.
  setMeritAccount(uid, mine);
  setDailyAccount(uid, mine);
  set실주인(uid);
  if (!mine) {
    releaseHolding(local, merged);
    resetVisits(); // 앞사람의 발자국(함께한 날)도 이 계정에 새지 않게
    resetMeditations(); // 앞사람의 명상 기록도 함께
  }
  // remote 로 알린다 — 열려 있는 화면들이 합쳐진 기록을 곧바로 다시 읽게.
  // (화면이 옛 기록을 쥔 채로 있으면 다음 저장 때 합친 것이 되돌아간다)
  applyRemoteStore(merged);

  // 1-1) 공덕·하루 장부 — 계정 칸으로 옮긴 **뒤에** 구름과 합친다.
  // 순서가 거꾸로면 앞 계정 칸을 읽어 남의 공덕을 물려받는다.
  const 구름장부 = snap.exists()
    ? ((snap.data().ledger ?? null) as {
        merit?: MeritLedger;
        daily?: DailyBook;
        sil?: 실 | null;
      } | null)
    : null;
  const 합친공덕 = mergeMerit(peekMerit(), 구름장부?.merit ?? null);
  const 합친하루 = mergeDaily(peekDaily(), 구름장부?.daily ?? null);
  applyRemoteMerit(합친공덕);
  applyRemoteDaily(합친하루);
  // 오색실도 같은 길로 — 한 달 기른 실이 폰을 바꾼다고 날아갈 수는 없다
  const 합친실 = mergeSil(실읽기(), 구름장부?.sil ?? null);
  if (합친실) 실쓰기(합친실);

  // 1-1-1) 나머지 서랍 — 염주 살갗·돌탑·만다라·경·불심투자… 고르지 않고 화두 칸 전부(kvSync.ts)
  kvAdopt(snap.exists() ? snap.data().kv : null, mine);
  kvStart(ref);

  // 1-2) 법명과 얼굴 — 앞사람의 브라우저면 이 기기의 이름은 물려받지 않는다
  if (!mine) resetMe();
  const mergedMe: Me =
    mergeMe(peekMe(), normalizeMe(snap.exists() ? snap.data().me : null)) ?? pickMe();
  applyRemoteMe(mergedMe);

  // 2) 합친 기록과 이후의 변화를 계정으로 (디바운스)
  //    — 다른 기기에서 온 변화(remote)는 다시 올리지 않는다 (메아리 방지)
  //    — 내 변화가 아직 서버에 반영되기 전에는 원격 갱신을 막는다 (경쟁 상태 방지)
  let timer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingLocal = false; // 내 변화가 서버에 확정될 때까지 true
  let inFlight: Promise<void> | null = null;
  let pushSeq = 0;

  const push = (store: Store): Promise<void> => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (isBlank(store)) {
      pendingLocal = false;
      return Promise.resolve();
    }
    pendingLocal = true;
    const seq = ++pushSeq;
    inFlight = (async () => {
      let ok = false;
      try {
        await setDoc(
          ref,
          { store: clean(store), updatedAt: serverTimestamp() },
          { merge: true }
        );
        ok = true;
      } catch {
        /* 실패 — 아래에서 5초 뒤 다시 올린다 */
      }
      if (seq !== pushSeq) return; // 그새 더 새 push 가 나갔다 — 그쪽에 맡긴다
      inFlight = null;
      if (ok) {
        // 성공했을 때만 잠금을 푼다 — 실패한 채 풀면 다음 원격 스냅샷이
        // 아직 안 올라간 로컬 기록을 덮어써 유실된다
        pendingLocal = false;
      } else if (gen === generation) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (seq === pushSeq && gen === generation) void push(loadStore());
        }, 5000);
      }
    })();
    return inFlight;
  };

  // 2-2) 법명은 제 발로 오간다 — 장부의 잠금(pendingLocal)에 걸리지 않는다
  let meTimer: ReturnType<typeof setTimeout> | null = null;
  let meRetry: ReturnType<typeof setTimeout> | null = null;
  let pendingMe = false;
  let meInFlight: Promise<void> | null = null;
  let meSeq = 0;

  const pushMe = (me: Me): Promise<void> => {
    if (meTimer) {
      clearTimeout(meTimer);
      meTimer = null;
    }
    if (meRetry) {
      clearTimeout(meRetry);
      meRetry = null;
    }
    pendingMe = true;
    const seq = ++meSeq;
    meInFlight = (async () => {
      let ok = false;
      try {
        await setDoc(ref, { me: clean(me), updatedAt: serverTimestamp() }, { merge: true });
        ok = true;
      } catch {
        /* 실패 — 아래에서 5초 뒤 다시 올린다 */
      }
      if (seq !== meSeq) return;
      meInFlight = null;
      if (ok) {
        pendingMe = false;
      } else if (gen === generation) {
        meRetry = setTimeout(() => {
          meRetry = null;
          const now = peekMe();
          if (now && seq === meSeq && gen === generation) void pushMe(now);
        }, 5000);
      }
    })();
    return meInFlight;
  };

  // 2-3) 장부도 제 발로 오간다 — 공덕은 자주 움직이니 길을 따로 낸다
  let ledTimer: ReturnType<typeof setTimeout> | null = null;
  let ledRetry: ReturnType<typeof setTimeout> | null = null;
  let pendingLed = false;
  let ledInFlight: Promise<void> | null = null;
  let ledSeq = 0;

  const pushLedger = (): Promise<void> => {
    if (ledTimer) { clearTimeout(ledTimer); ledTimer = null; }
    if (ledRetry) { clearTimeout(ledRetry); ledRetry = null; }
    pendingLed = true;
    const seq = ++ledSeq;
    const 몸 = { merit: peekMerit(), daily: peekDaily(), sil: 실읽기() };
    ledInFlight = (async () => {
      let ok = false;
      try {
        await setDoc(ref, { ledger: clean(몸), updatedAt: serverTimestamp() }, { merge: true });
        ok = true;
      } catch {
        /* 실패 — 아래에서 5초 뒤 다시 */
      }
      if (seq !== ledSeq) return;
      ledInFlight = null;
      if (ok) pendingLed = false;
      else if (gen === generation) {
        ledRetry = setTimeout(() => {
          ledRetry = null;
          if (seq === ledSeq && gen === generation) void pushLedger();
        }, 5000);
      }
    })();
    return ledInFlight;
  };

  // 목탁 한 번에 한 번씩 올리면 안 된다 — 2.5초 모았다 한 번에 보낸다
  const ledHandler = (e: Event) => {
    if ((e as CustomEvent).detail?.source === "remote") return;
    pendingLed = true;
    if (ledTimer) clearTimeout(ledTimer);
    ledTimer = setTimeout(() => { ledTimer = null; void pushLedger(); }, 2500);
  };
  window.addEventListener(MERIT_EVENT, ledHandler);
  window.addEventListener(DAILY_EVENT, ledHandler);
  window.addEventListener(SIL_EVENT, ledHandler);

  const meHandler = (e: Event) => {
    if ((e as CustomEvent).detail?.source === "remote") return;
    pendingMe = true;
    if (meTimer) clearTimeout(meTimer);
    meTimer = setTimeout(() => {
      meTimer = null;
      const now = peekMe();
      if (now) void pushMe(now);
      else pendingMe = false;
    }, 600);
  };
  window.addEventListener(ME_EVENT, meHandler);

  // 합친 기록을 계정에 올린다 — 기다리지 않는다
  // (연결이 없으면 Firestore 가 쥐고 있다가 이어질 때 올린다)
  void push(merged);
  void pushMe(mergedMe);
  void pushLedger();

  const handler = (e: Event) => {
    const source = (e as CustomEvent).detail?.source;
    if (source === "remote") return;
    pendingLocal = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void push(loadStore());
    }, 800);
  };
  window.addEventListener("hwadoo-store-updated", handler);

  // 3) 다른 기기의 변화를 실시간으로 받는다
  //    (폰에서 화두를 받으면, PC 화면에도 곧바로 나타난다)
  const unsubscribeSnapshot = onSnapshot(ref, (snap) => {
    if (snap.metadata.hasPendingWrites) return; // 내가 방금 쓴 것의 메아리
    const data = snap.exists() ? snap.data() : null;

    // 법명 — 장부보다 먼저, 그리고 장부의 잠금과 상관없이.
    // (폰에서 이름만 고친 날에도 이 문이 열려 있어야 노트북이 알아챈다)
    if (!pendingMe) {
      const remoteMe = normalizeMe(data?.me);
      if (remoteMe) {
        const here = peekMe();
        const win = mergeMe(here, remoteMe);
        if (win) {
          if (!sameMe(here, win)) applyRemoteMe(win);
          // 이 기기에만 있던 이름이 이겼다면 계정에도 적어 둔다
          if (!sameMe(win, remoteMe)) void pushMe(win);
        }
      }
    }

    // 장부 — 큰 쪽을 남기는 합치기라 덮어쓸 위험이 없다. 그래서
    // store 의 잠금과 상관없이 늘 받는다(폰에서 친 목탁이 노트북에 바로 뜬다)
    if (!pendingLed) {
      const 원격장부 = (data?.ledger ?? null) as
        | { merit?: MeritLedger; daily?: DailyBook; sil?: 실 | null }
        | null;
      if (원격장부) {
        const 이곳공덕 = peekMerit();
        const 이곳하루 = peekDaily();
        const 새공덕 = mergeMerit(이곳공덕, 원격장부.merit ?? null);
        const 새하루 = mergeDaily(이곳하루, 원격장부.daily ?? null);
        if (canon(새공덕) !== canon(이곳공덕)) applyRemoteMerit(새공덕);
        if (canon(새하루) !== canon(이곳하루)) applyRemoteDaily(새하루);
        // 이 기기에만 있던 몫이 이겼으면 계정에도 올려 둔다
        const 이곳실 = 실읽기();
        const 새실 = mergeSil(이곳실, 원격장부.sil ?? null);
        if (새실 && canon(새실) !== canon(이곳실)) 실쓰기(새실);
        if (
          canon(clean(새공덕)) !== canon(원격장부.merit ?? null) ||
          canon(clean(새하루)) !== canon(원격장부.daily ?? null) ||
          canon(clean(새실)) !== canon(원격장부.sil ?? null)
        ) {
          void pushLedger();
        }
      }
    }

    // 나머지 서랍 — 칸마다 늦게 쓴 쪽이 이긴다(잠금 없이)
    kvAdopt(data?.kv);

    if (pendingLocal) return; // 내 변화가 아직 안 올라감 — 덮어쓰지 않는다
    const remote = normalize(data ? (data.store as Store) : null);
    if (!remote) return;
    const local = loadStore();
    if (local.ownerUid !== undefined && local.ownerUid !== uid) return; // 남의 기록
    const next: Store = { ...adoptRemote(remote, local), ownerUid: uid };
    if (canon(next) === canon(local)) return;
    releaseHolding(local, next);
    applyRemoteStore(next);
    // 이 기기에만 있던 글을 지켜냈다면, 그것도 계정에 올려 둔다
    if (canon(clean(next)) !== canon(remote)) void push(next);
  });

  stopPush = () => {
    if (timer) clearTimeout(timer);
    if (retryTimer) clearTimeout(retryTimer);
    if (meTimer) clearTimeout(meTimer);
    if (meRetry) clearTimeout(meRetry);
    if (ledTimer) clearTimeout(ledTimer);
    if (ledRetry) clearTimeout(ledRetry);
    window.removeEventListener("hwadoo-store-updated", handler);
    window.removeEventListener(ME_EVENT, meHandler);
    window.removeEventListener(MERIT_EVENT, ledHandler);
    window.removeEventListener(DAILY_EVENT, ledHandler);
    window.removeEventListener(SIL_EVENT, ledHandler);
    unsubscribeSnapshot();
    kvStop();
  };
  flushPush = async () => {
    // 디바운스 대기 중이든 재시도 대기 중이든 — 못 올라간 변화가 있으면 지금 올린다
    if (pendingLocal) push(loadStore());
    if (pendingMe) {
      const now = peekMe();
      if (now) pushMe(now);
    }
    if (pendingLed) pushLedger();
    if (inFlight) await inFlight;
    if (meInFlight) await meInFlight;
    if (ledInFlight) await ledInFlight;
    await kvFlush();
  };
}

function stopPushing() {
  stopPush?.();
  stopPush = null;
  flushPush = null;
}

// 동기화를 완전히 멈춘다 — 진행 중이던 startSync 도 무효로 만든다
function stopSync() {
  syncingUid = null;
  generation++;
  stopPushing();
}

// ── 컴포넌트에서 쓰는 세 가지 ──────────────────────────────

/** 이 기기에서 지난번 들어온 길(kakao·naver·google) — SocialLogin 이 표를 단다 */
export const LAST_LOGIN = "hwadu.login.last";
export function watchAuth(cb: (user: User | null) => void): () => void {
  // 구글에 다녀온 길이 있으면 여기서 받아 낸다 — 화면마다 따로 부를
  // 필요 없이, 인증을 보는 사람이면 누구든 한 번 물어보면 된다
  resumeRedirectLogin();
  return onAuthStateChanged(auth, (user) => {
    // 뒷방 주인 깃발 — 자리(육도·계급)와 연꽃이 이걸 본다
    setOwner(isAdminAccount(user));
    if (user) {
      const 길 = user.uid.split(":")[0];
      try { localStorage.setItem(LAST_LOGIN, 길 === "kakao" || 길 === "naver" ? 길 : "google"); } catch { /* 못 적어도 그만 */ }
      // 여러 화면이 저마다 부르더라도 계정당 한 번만 시작한다
      const begin = (retry: boolean) => {
        startSync(user.uid).catch(() => {
          /* Firestore 준비 전이면 로그인만 유지 */
          if (syncingUid === user.uid) syncingUid = null;
          // 최초 읽기가 어긋났을 뿐일 수 있다 — 같은 계정으로 로그인이
          // 유지되고 있으면 10초 뒤 한 번만 다시 시작해 본다
          if (retry) {
            setTimeout(() => {
              if (auth.currentUser?.uid === user.uid && syncingUid === null) {
                begin(false);
              }
            }, 10_000);
          }
        });
      };
      begin(true);
    } else {
      stopSync();
    }
    cb(user);
  });
}

/**
 * 구글로 들어오기 — 팝업이 막히면 **화면을 통째로 넘긴다.**
 *
 * 형: 「로그인도 지금 안 돼. 로그인이 제일 시급」
 *
 * 팝업 하나로만 열고 있었다. 데스크톱 브라우저에서는 잘 되는데,
 * 홈 화면에 담아 쓰는 폰(standalone PWA)과 카카오·인스타 안의 웹뷰는
 * **팝업 창 자체를 못 연다.** 거기서는 단추를 눌러도 아무 일이 없다 —
 * 오류도 안 뜬다. 형이 「안 된다」고 한 건 이것이다.
 *
 * 그래서 팝업을 먼저 열어 보고, 막히면 같은 창에서 구글로 다녀온다.
 * 돌아오면 onAuthStateChanged 가 알아서 이어받으므로 따로 할 일이 없다.
 */
/** 아이폰을 홈 화면에 담아 쓰는 중인가 — 여기서만 창이 안 열린다 */
function 아이폰홈화면(): boolean {
  if (typeof window === "undefined") return false;
  const ios = /iPad|iPhone|iPod/.test(window.navigator.userAgent);
  return ios && (window.navigator as { standalone?: boolean }).standalone === true;
}

/** 설치 앱(Capacitor) 안인가 — 다리가 있고 네이티브 판이면 */
type 인증다리 = { signInWithGoogle(o: { skipNativeAuth: boolean }): Promise<{ credential?: { idToken?: string | null; accessToken?: string | null } }> };
function 앱다리(): 인증다리 | null {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { FirebaseAuthentication?: 인증다리 } } }).Capacitor;
  return cap?.isNativePlatform?.() ? cap.Plugins?.FirebaseAuthentication ?? null : null;
}

/** 남의 앱 안 브라우저인가 — 구글 로그인이 막히는 곳. 설치 띠도 이걸로 가린다 */
export function 남의앱(): "kakao" | "naver" | "other" | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/NAVER\(/i.test(ua)) return "naver";
  if (/Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp|; wv\)/i.test(ua)) return "other";
  return null;
}

function recordSignIn(result: UserCredential | null) {
  if (!result) return;
  try { flowEvent(getAdditionalUserInfo(result)?.isNewUser ? "sign_up" : "login"); } catch { /* Authentication remains independent of metrics. */ }
}
export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();

  // ── 설치 앱 — 구글이 WebView 의 OAuth 창을 막는다(403 disallowed_useragent).
  //    네이티브 계정 고르기로 idToken 만 받아 웹 SDK 에 넣는다. ──
  const 다리 = 앱다리();
  if (다리) {
    const r = await 다리.signInWithGoogle({ skipNativeAuth: true });
    const idToken = r.credential?.idToken;
    if (!idToken) throw new Error("구글 계정 고르기가 끝나지 않았어요");
    recordSignIn(await signInWithCredential(auth, GoogleAuthProvider.credential(idToken, r.credential?.accessToken ?? undefined)));
    return;
  }

  // ── 남의 앱 안 브라우저(카톡·네이버·인스타 링크로 들어온 손님) — 구글이 여기도 막는다
  //    (403 disallowed_useragent). 팝업이 오류 화면만 띄우고 닫으면 아무 일도 없었다.
  //    카톡은 카카오로, 네이버는 네이버로 들이고, 나머지는 바깥 브라우저로 내보낸다. ──
  const 안 = 남의앱();
  if (안 === "kakao" || 안 === "naver") {
    // 구글과는 딴 계정이다 — 말없이 보내면 구글로 쓰던 사람은 기록이 사라진 줄 안다
    const 이름 = 안 === "kakao" ? "카카오" : "네이버";
    if (window.confirm(`이 앱 안에서는 구글 로그인이 막혀 있어요.\n${이름}로 들어갈까요?\n\n구글로 쓰던 분은 크롬·사파리에서 열어 주세요.`)) loginWith(안);
    return;
  }
  if (안) {
    if (/Android/i.test(navigator.userAgent)) window.location.href = `intent://${window.location.host}${window.location.pathname}${window.location.search}#Intent;scheme=https;package=com.android.chrome;end`;
    else {
      // 아이폰의 남의 앱 안 — 바깥으로 내보낼 길이 없다. 내 도량에서 한 줄로 알린다(여태는 말없이 화면만 다시 떴다)
      sessionStorage.setItem("hwadu-login-fail", "inapp");
      if (window.location.pathname === "/settings") window.dispatchEvent(new Event("hwadu-login-error"));
      else window.location.href = "/settings";
    }
    return;
  }

  // ── 팝업을 **먼저** 연다. 언제나. ────────────────────────────
  //
  // 여기가 형이 겪은 「여는 중에서 멈춘다」의 진짜 자리였다.
  // 홈 화면에 담아 쓰면(standalone) 팝업을 못 연다고 보고 곧장
  // 리다이렉트로 보냈는데 — **안드로이드는 연다.** 크롬이 커스텀 탭으로
  // 띄워 준다. 못 여는 건 아이폰 사파리의 홈 화면 앱뿐이다.
  //
  // 그리고 하필 그 리다이렉트가 안 되는 길이었다. 손잡이가 남의 도메인
  // (hwadu-9dc7b.firebaseapp.com)에 있어서, 갔다 와도 돌아온 줄을 모른다
  // (요즘 브라우저가 3자 저장소를 막는다). 그래서 화면은 그대로인 채
  // 단추만 「여는 중」에 굳었다.
  //
  // 순서를 뒤집는다 — 팝업을 먼저 열어 보고, **정말로 못 열 때만**
  // 리다이렉트로 간다. 안드로이드 홈 화면 앱은 이걸로 바로 풀린다.
  try {
    recordSignIn(await signInWithPopup(auth, provider));
  } catch (e) {
    const code = (e as { code?: string })?.code ?? "";
    // 막혔거나(popup-blocked) 브라우저가 팝업을 아예 안 쓰는 판이면 넘긴다.
    // 사람이 손으로 닫은 것(closed-by-user)은 넘기지 않는다 — 그만두겠다는 뜻이다
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment" ||
      code === "auth/web-storage-unsupported" ||
      // 아이폰 홈 화면 앱은 창을 못 연다 — 여기까지 오면 리다이렉트뿐이다
      code === "auth/popup-closed-by-user" && 아이폰홈화면()
    ) {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw e;
  }
}

/** 계정 지우기 직전 한 번 더 — 서버(/api/account/erase)는 10분 안의 로그인만 받는다.
    검수(2026-11-24): 팝업으로만 다시 묻고 있었는데 설치 앱(WebView)은 구글이 팝업을 막는다 —
    앱에서는 계정을 끝내 못 지웠다. 로그인과 같은 네이티브 다리로 묻는다 */
export async function reauthGoogle() {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요해요");
  // 카카오·네이버 계정은 그쪽에 한 번 더 다녀온다 — 돌아오면 로그인이 새것이 되어 지우기가 통한다
  const via = u.uid.split(":")[0];
  if (via === "kakao" || via === "naver") {
    // 다녀오면 이 쪽은 새로 뜬다 — 지우던 중이었다는 표를 남겨 돌아와서 한 번 더 누르라고 말한다
    sessionStorage.setItem("hwadu-erase-pending", "1");
    loginWith(via);
    return new Promise<never>(() => {}); // 창이 떠나는 중
  }
  const 다리 = 앱다리();
  if (다리) {
    const r = await 다리.signInWithGoogle({ skipNativeAuth: true });
    const idToken = r.credential?.idToken;
    if (!idToken) throw new Error("구글 계정 고르기가 끝나지 않았어요");
    await reauthenticateWithCredential(u, GoogleAuthProvider.credential(idToken, r.credential?.accessToken ?? undefined));
    return;
  }
  await reauthenticateWithPopup(u, new GoogleAuthProvider());
}

/** 구글에 다녀온 뒤 — 앱이 처음 뜰 때 한 번 물어본다.
    실패해도 조용히 지나간다(다녀온 적이 없으면 null 이 온다) */
export function resumeRedirectLogin() {
  getRedirectResult(auth).then(recordSignIn).catch(() => {
    /* 돌아온 길이 없으면 그만이다 */
  });
  // 카카오·네이버에서 돌아오면 서버(/api/auth/[provider])가 맞춤 토큰을 주소 # 에 얹어 보낸다
  if (typeof window === "undefined") return;
  const h = window.location.hash;
  const m = h.match(/hwadu-ct=([^&]+)/);
  if (!m && !h.includes("hwadu-login-error")) return;
  history.replaceState(null, "", window.location.pathname + window.location.search);
  // 이 탭이 떠난 길인지 — 남이 보낸 링크로 남의 계정에 앉히지 못하게(로그인 CSRF)
  const n = h.match(/[#&]n=([^&]+)/)?.[1];
  const mine = sessionStorage.getItem(OAUTH_N);
  sessionStorage.removeItem(OAUTH_N);
  // 실패를 삼키면 단추를 눌렀는데 아무 일도 없는 것처럼 보인다 — 내 도량이 받아 한 줄 띄운다
  // 까닭을 띄우는 곳은 내 도량뿐이다 — 이제 떠난 자리로 돌아오니, 다른 방에서 실패하면 그리로 데려간다
  const fail = (why: string) => {
    sessionStorage.setItem("hwadu-login-fail", why);
    if (window.location.pathname === "/settings") window.dispatchEvent(new Event("hwadu-login-error"));
    else window.location.replace("/settings");
  };
  if (!m) { fail(h.match(/hwadu-login-error=(\w+)/)?.[1] ?? "fail"); return; }
  if (n && mine && n === mine) signInWithCustomToken(auth, decodeURIComponent(m[1])).then(recordSignIn).catch(() => fail("fail"));
  else fail("state"); // 다른 탭으로 돌아왔다(카톡 앱을 거치면 그렇다) — 말없이 끝나던 자리
}

/** 카카오·네이버 — 같은 창으로 다녀온다(설치 앱 WebView 도 그대로) */
const OAUTH_N = "hwadu-oauth-n";
export function loginWith(provider: "kakao" | "naver") {
  const n = crypto.randomUUID();
  sessionStorage.setItem(OAUTH_N, n);
  // 떠난 자리로 돌아온다 — 여태는 어디서 눌러도 내 도량(/settings)에 떨어져 보던 화면을 잃었다(12-25 점검)
  window.location.href = `/api/auth/${provider}?n=${n}&from=${encodeURIComponent(window.location.pathname + window.location.search)}`;
}

export async function logout(flush = true) {
  // 검수(2026-11-24): 계정을 지운 직후엔 올리지 않는다 — 서버가 users/{uid} 를 지운 순간 동기화가 「구름이 비었다」며
  // 서랍 전부를 올릴 것으로 표시해, 여기서 올리면 지운 문서(배웅 편지·사진·소원…)가 그대로 되살아났다
  // 망이 끊겨 있으면 여기서 영영 멈췄다 — 3초까지만 기다린다
  if (flush) await Promise.race([Promise.resolve(flushPush?.()).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]); // 아직 못 올린 마지막 글을 먼저 올린다
  stopSync();
  // 계정에 모인 기록은 이 기기에서 비운다 — 다음 사람에게 넘어가지 않도록.
  // (로그인 전에 쓰던 기록은 주인이 없으므로 그대로 둔다)
  const local = loadStore();
  if (local.ownerUid !== undefined) {
    releaseHolding(local, emptyStore());
    clearStore();
    resetVisits(); // 발자국 장부도 함께 — 다음 사람에게 넘어가지 않도록
    resetMeditations(); // 명상 장부도 함께
    resetMe(); // 법명도 — 계정에 올려 뒀으니 다시 들어오면 그대로 돌아온다
    kvClear(); // 나머지 서랍도 — 다음 사람 계정으로 새지 않게(계정 것은 구름에 있다)
  }
  // 공덕·하루 장부는 **지우지 않는다.** 계정 칸에 그대로 두고 바탕 칸으로
  // 돌아설 뿐이다 — 다시 들어오면 제 것이 그대로 있다.
  // (한동안 여기서 지웠다. 장부는 서버에 사본이 없어 유일본인데, 단추 한 번에
  //  반년 쌓은 것이 사라졌다. 다음 사람에게 안 새게 하는 일은 칸을 나누는
  //  것으로 이미 끝났다.)
  setMeritAccount("", false);
  setDailyAccount("", false);
  // 이 기기 알림도 내린다 — 남겨 두면 다음 사람에게 앞사람 쪽지 알림이 간다
  // 망이 느려도 로그아웃은 3초 안에 — 알림 정리가 로그아웃을 붙잡지 않게
  await Promise.race([import("./push").then((m) => m.disablePush()).catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  await signOut(auth);
}
