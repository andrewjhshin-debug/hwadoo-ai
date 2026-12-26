"use client";

// ─────────────────────────────────────────────────────────────
// 화두 — 첫 화면
// 화두가 없을 때: 화 두 + 슬로건 + [새 화두 받기]
// 화두를 들고 있을 때: 질문이 화면의 주인공. 로고는 물러난다.
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import Enso from "@/components/Enso";
import NotesDrawer from "@/components/NotesDrawer";
import ShareButton from "@/components/ShareButton";
import { useConfirm } from "@/components/Confirm";
import { Banga, Dharmachakra, Lotus, Teacup } from "@/components/icons";
import {
  flatQuestion,
  bankCount,
  getHwadu,
  pickRandomHwadu,
  sessionBrief,
  sessionQuestion,
} from "@/lib/hwadu";
import Question from "@/components/Question";
import { KeepSentence } from "@/components/SavedSentences";
import { HipGardenEmpty, HipGardenHolding, HipGardenOnly } from "./HipGarden";
import { loginWithGoogle, watchAuth } from "@/lib/sync";
import { fetchPublicHwadu, markSeen, type PublicHwadu } from "@/lib/thrown";
import { plainThoughts } from "@/lib/thoughts";
import {
  decrementHolding,

  incrementHolding,
} from "@/lib/holding";
import { todayGuide } from "@/lib/guidance";
import {
  dayCount,
  durationLabel,
  formatCountdown,
  isUnlocked,
  loadStore,
  saveStore,
  sessionKey,
  unlockAt,
  type Session,
  type Store,
} from "@/lib/store";
import { DONATION_URL, SLOGAN } from "@/lib/config";
import { flowEvent } from "@/lib/flow-events";
import {
  shareAnswer,
  fetchSharedAnswers,
  type SharedAnswer,
} from "@/lib/community";
import { applyBankOverride, fetchAdminContent } from "@/lib/adminContent";
// 접속 표는 사이드바가 올린다(모든 화면에 있으므로) — 여기선 세기만 한다

// 나눔 물음창의 작은 안내 — 공유하면 무엇이 일어나는지
const SHARE_NOTE =
  "공유한 답은 검수를 거쳐, 공유한 그때의 글로 보입니다.";

// 불교 전통의 리듬 — 하루, 삼일기도, 칠일 정진, 삼칠일(3×7일), 백팔일(108 번뇌)
const DAY_OPTIONS = [1, 3, 7, 21, 49, 108];
const DAY_NOTE: Record<number, string> = {
  1: "하루 — 첫걸음",
  3: "사흘 — 삼일기도의 리듬",
  7: "이레 — 칠일 용맹정진",
  21: "삼칠일 — 세 이레, 회향의 단위",
  49: "사십구일 — 일곱 이레, 칠칠일의 정진",
  108: "백팔일 — 백팔번뇌를 마주하는 가장 깊은 참구",
};

// 쓰다 만 답을 잠시 맡아 두는 자리 — 화두마다 따로.
// 답을 적다가 화면을 떠나도 글이 사라지지 않게 한다.
const draftKey = (hwaduId: string) => `hwadoo-draft-${hwaduId}`;

function loadDraft(hwaduId: string): string {
  try {
    return window.localStorage.getItem(draftKey(hwaduId)) ?? "";
  } catch {
    return "";
  }
}

function keepDraft(hwaduId: string, value: string) {
  try {
    if (value.trim()) window.localStorage.setItem(draftKey(hwaduId), value);
    else window.localStorage.removeItem(draftKey(hwaduId));
  } catch {
    // 저장할 자리가 없어도 쓰던 글은 화면에 그대로 남는다
  }
}

function dropDraft(hwaduId: string) {
  try {
    window.localStorage.removeItem(draftKey(hwaduId));
  } catch {
    // 지우지 못해도 다음 화두에는 영향이 없다
  }
}

// 남은 시간을 토막으로 나눈다 — 큰 숫자와 작은 단위로 보이기 위해서.
// 한 줄짜리 긴 문자열("2일 13시간 05분 42초")은 좁은 화면에서 넘치고,
// 눈에도 한 번에 들어오지 않는다. 전체 문장은 aria-label 로 그대로 읽힌다.
function countdownParts(ms: number): { value: string; unit: string }[] {
  const t = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(t / 86400);
  const h = Math.floor((t % 86400) / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  // 하루 넘게 남았는데 초까지 세면 조급해진다 — 작은 단위부터 접는다
  if (d > 0)
    return [
      { value: String(d), unit: "일" },
      { value: pad(h), unit: "시간" },
      { value: pad(m), unit: "분" },
    ];
  if (h > 0)
    return [
      { value: String(h), unit: "시간" },
      { value: pad(m), unit: "분" },
      { value: pad(s), unit: "초" },
    ];
  return [
    { value: String(m), unit: "분" },
    { value: pad(s), unit: "초" },
  ];
}

// 접은 글의 여닫이 표식 — 브라우저 기본 삼각형을 지우고 글만 남긴다
const FOLD =
  "cursor-pointer list-none [&::-webkit-details-marker]:hidden";

// 물음의 길이에 따라 활자의 기준을 달리 잡는다.
// 짧은 물음은 벽보처럼 크게, 긴 물음은 한 단계 낮춰 한 화면에 들어오게.
// 한 크기로 밀어붙이면 긴 화두가 좁은 화면에서 열 줄 넘게 흘러
// 글자만 크고 읽히지는 않는다.
function questionFit(text: string): { min: number; max: number } {
  const n = text.replace(/\s+/g, " ").trim().length;
  // 리뉴얼 힙버전 — 폰에서는 clamp 이 거의 늘 min 에 걸린다. 그 min 을
  // 올려야 실제로 커진다. max 는 그대로 — 데스크톱은 이미 충분히 크다.
  // 짧은 화두일수록 크게 — 긴 것까지 키우면 폰에서 한 화면을 통째로 먹는다
  if (n <= 40) return { min: 42, max: 92 };
  if (n <= 62) return { min: 33, max: 80 };
  return { min: 26, max: 70 };
}

export default function Home() {
  const confirm = useConfirm();
  const [store, setStore] = useState<Store | null>(null);
  const [writing, setWriting] = useState(false);
  const [draft, setDraft] = useState("");
  const [showSettings, setShowSettings] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  // 형: 「로그인 화면은 오늘의 물음을 받으시겠습니까가 좋겠다.
  //      대신 그거 로그인 안 한 상태에서 눌리면 가입부터 유도」
  // 화면을 따로 만들지 않는다 — 이 화면이 곧 로그인 화면이다.
  // 손님인지 아닌지는 단추를 눌렀을 때에야 갈린다.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [askJoin, setAskJoin] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinErr, setJoinErr] = useState("");
  // 들어올 때의 연출을 **처음 한 번만** 튼다. 화두만 보기를 한 번이라도
  // 다녀오면 그 뒤로는 그냥 화면이 있다 — 형: 「두둥 하면서 튀지 말고」
  const [seenOnce, setSeenOnce] = useState(false);
  const [publicPool, setPublicPool] = useState<PublicHwadu[]>([]);
  const [remaining, setRemaining] = useState(0);
  const [sharedAnswers, setSharedAnswers] = useState<SharedAnswer[]>([]);
  // 나눔에 부쳤는지 — 회향 화면에 조용히 알린다
  const [shareDone, setShareDone] = useState(false);
  // 나눔에 부치지 못했을 때의 안내 — 성공 문구와 나뉜다
  const [shareError, setShareError] = useState("");
  // 회향을 브라우저에 적지 못했을 때의 안내 (저장 공간이 찼을 때 등)
  const [saveError, setSaveError] = useState("");
  const draftRef = useRef<HTMLTextAreaElement | null>(null);

  // 저장은 언제나 '지금 저장되어 있는 것' 위에 병합한다.
  // 화면이 들고 있는 옛 상태로 통째로 덮어쓰면, 그 사이 사유의 방이 적은
  // 단상 같은 글이 소리 없이 사라진다.
  // 저장 성공 여부를 돌려준다 — 실패하면 화면이 알릴 수 있게.
  const update = useCallback((merge: (base: Store) => Store) => {
    const next = merge(loadStore());
    setStore(next);
    return saveStore(next);
  }, []);

  // 회향을 마친 화두를 서고로 보낸다 — 화면은 '새 화두 받기'로 돌아간다
  const archiveCurrent = useCallback(() => {
    const done = loadStore().current;
    if (!done) return;
    update((base) => {
      const cur = base.current;
      if (!cur) return base;
      // 같은 판이 이미 서고에 있으면 다시 밀어 넣지 않는다 (중복 이중 방어)
      const exists = base.history.some((h) => sessionKey(h) === sessionKey(cur));
      return {
        ...base,
        history: exists ? base.history : [...base.history, cur],
        current: null,
      };
    });
    decrementHolding(done.hwaduId);
    dropDraft(done.hwaduId);
    setShareDone(false);
    setShareError("");
    setSaveError("");
    setSharedAnswers([]);
    setWriting(false);
    setDraft("");
  }, [update]);

  // 답을 쓰는 동안에는 사유의 방 떠 있는 단추를 감춘다 (입력창과 겹치지 않게)
  useEffect(() => {
    if (writing) document.body.dataset.writing = "true";
    else delete document.body.dataset.writing;
    return () => {
      delete document.body.dataset.writing;
    };
  }, [writing]);

  // 뜰로 돌아오면 — 회향을 마친 화두는 서고로 보내고 '새 화두 받기'로.
  // (화두만 보기는 그대로 둔다 — 되돌아가기를 눌러야 풀린다)
  useEffect(() => {
    const toHome = () => {
      setWriting(false);
      if (loadStore().current?.journal) archiveCurrent();
    };
    window.addEventListener("hwadoo-nav-home", toHome);
    return () => window.removeEventListener("hwadoo-nav-home", toHome);
  }, [archiveCurrent]);

  // 그리기 전에 — 품고 있는지를 html 에 적어 둔다(globals.css home-pre). 처음 열 때는 layout 머리의
  // 한 줄이 이미 적었고, 여기는 방을 돌아다니다 돌아온 경우다(그 사이 받았거나 마쳤을 수 있다)
  useLayoutEffect(() => {
    document.documentElement.toggleAttribute("data-holding", !!loadStore().current);
  }, []);

  useEffect(() => {
    const loaded = loadStore();
    // 다른 화면을 거쳐 돌아왔다면, 마친 화두는 서고로 보낸다
    if (loaded.current?.journal) archiveCurrent();
    else setStore(loaded);
    // 화두만 보기 — 되돌아가기 전까지 이어진다
    setFocusMode(window.localStorage.getItem("hwadoo-focus") === "1");
    // 승인된 '던져진 화두'들을 랜덤 풀에 합류시킨다 (실패해도 기본 30칙으로 동작)
    fetchPublicHwadu().then(setPublicPool).catch(() => {});
    // 뒷방의 손질(숨김·고침)도 미리 데워 둔다 — 받기가 기다리지 않게
    fetchAdminContent().catch(() => {});
  }, [archiveCurrent]);

  // 화두만 보기 상태를 기억한다.
  // 같은 자리에서 문서 뿌리에 표를 붙인다 — 아래 띠(MobileTabBar)와 떠 있는
  // 도량 단추(DoryangMenu)가 그 표를 보고 스스로 사라진다(globals.css).
  // 두 부품 모두 이 화면 밖에 사는지라, 여기서 직접 감출 길이 없다.
  useEffect(() => watchAuth((u) => setSignedIn(!!u)), []);

  const join = async () => {
    setJoinBusy(true);
    setJoinErr("");
    // 「여는 중」에 영영 멈추지 않게 — 형이 본 게 그 꼴이었다.
    // 리다이렉트로 가면 이 창은 곧 떠나니 이 시계는 울릴 일이 없고,
    // 팝업이 소리 없이 막히면 열두 셈 뒤에 단추를 되돌려 준다.
    const 시계 = setTimeout(() => {
      setJoinBusy(false);
      setJoinErr("창이 열리지 않았습니다. 브라우저에서 팝업을 허용하거나, 사파리·크롬으로 열어 주세요.");
    }, 12_000);
    try {
      await loginWithGoogle();
      setAskJoin(false);
    } catch (e) {
      const code = (e as { code?: string })?.code ?? "";
      setJoinErr(
        code === "auth/popup-blocked"
          ? "팝업이 막혔습니다. 브라우저에서 팝업을 허용해 주세요."
          : code === "auth/popup-closed-by-user" ||
              code === "auth/cancelled-popup-request"
            ? "창이 닫혔습니다. 다시 해 보세요."
            : "지금은 들어가지 못했습니다. 잠시 뒤에 다시."
      );
    } finally {
      clearTimeout(시계);
      setJoinBusy(false);
    }
  };

  useEffect(() => {
    document.documentElement.dataset.focus = focusMode ? "1" : "";
    if (focusMode) window.localStorage.setItem("hwadoo-focus", "1");
    else window.localStorage.removeItem("hwadoo-focus");
    // 검수(2026-11-24): 뜰을 떠나면(안드로이드 뒤로) 표를 걷는다 — 남으면 다른 화면의 머리·공덕 띠가 숨는다.
    // 저장된 표는 두니 / 로 돌아오면 화두만 보기가 다시 이어진다
    return () => {
      delete document.documentElement.dataset.focus;
    };
  }, [focusMode]);

  // 물음만 보기에서 폰 뒤로가기 = 보기만 푼다(앱이 꺼지지 않게). 켤 때 층 하나, 끄면 걷는다
  useEffect(() => {
    if (!focusMode) {
      if (window.history.state?.focus) window.history.back();
      return;
    }
    if (!window.history.state?.focus) {
      try { window.history.pushState({ ...window.history.state, hwadooLayer: true, focus: true }, ""); } catch { /* 그래도 된다 */ }
    }
    const onPop = () => setFocusMode(false);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [focusMode]);

  // 지금 도량에 몇이 있는지는 **떠 있는 단추(DoryangMenu)**가 센다 —
  // 뜰 한복판에 「도량에 3명」이라고 적어 두었더니 낯간지러웠다.

  // 저장소가 바뀌면 화면도 곧바로 따라간다.
  // 다른 기기(동기화)·다른 창(storage)·같은 창의 다른 화면(사유의 방) 모두.
  useEffect(() => {
    const refresh = () => setStore(loadStore());
    window.addEventListener("hwadoo-store-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("hwadoo-store-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  // 회향을 마치면, 같은 화두에 다른 수행자들이 남긴 답을 불러온다
  useEffect(() => {
    const cur = store?.current;
    if (cur?.journal && cur.hwaduId) {
      fetchSharedAnswers(cur.hwaduId)
        .then(setSharedAnswers)
        .catch(() => setSharedAnswers([]));
    } else {
      setSharedAnswers([]);
    }
  }, [store?.current?.journal, store?.current?.hwaduId]);

  // 화두를 받는다 — 랜덤. 기본 30칙 + 승인된 던져진 화두. 지나온 것은 피해서.
  // 뽑기 전에 뒷방의 손질을 살핀다 — 숨긴 화두는 빼고, 고친 화두는 고친 글로.
  // (손질을 읽지 못하면 원본 그대로 조용히 진행한다)
  const receive = async () => {
    const base = loadStore();
    const admin = await fetchAdminContent().catch(() => null);
    const bank = admin?.bank ?? { hidden: [], removed: [], overrides: {} };
    // 뒷방에서 감춘 것(되살릴 수 있음)과 영영 지운 것 — 둘 다 뽑지 않는다
    const gone = [...new Set([...bank.hidden, ...bank.removed])];
    const exclude = [
      ...base.history.map((s) => s.hwaduId),
      ...(base.current ? [base.current.hwaduId] : []),
      ...gone,
    ];
    const audience = base.audience ?? "adult";
    // 서버 화두 — 지금 대상(성인/학생)에 맞는 것만 섞는다
    const freshPublic = publicPool.filter(
      (p) => (p.audience ?? "adult") === audience && !exclude.includes(`thrown:${p.id}`)
    );
    // 감춘·지운 수만큼 은행 몫을 줄여 확률을 맞춘다
    const hiddenInBank = gone.filter((id) => {
      const h = getHwadu(id);
      if (!h) return false;
      return audience === "student"
        ? h.audience === "student" || h.forStudent
        : h.audience !== "student";
    }).length;
    const total =
      Math.max(1, bankCount(audience) - hiddenInBank) + freshPublic.length;
    // ?? 가 아니라 || — 이전 버그로 defaultDays 가 0에 눌어붙은 계정도
    // 다음에 받는 화두부터는 저절로 사흘 기본값으로 되돌아온다.
    const days = base.defaultDays || 3;
    let session: Session;
    if (freshPublic.length > 0 && Math.random() < freshPublic.length / total) {
      const p = freshPublic[Math.floor(Math.random() * freshPublic.length)];
      session = {
        hwaduId: `thrown:${p.id}`,
        customQuestion: p.question,
        customSource: p.source,
        receivedAt: Date.now(),
        durationDays: days,
      };
      // 이 물음이 한 수행자에게 닿았다 — 세는 일은 부차, 실패해도 받기는 계속된다
      void markSeen(p.id);
    } else {
      const picked = pickRandomHwadu(exclude, audience);
      session = {
        hwaduId: picked.id,
        receivedAt: Date.now(),
        durationDays: days,
      };
      // 뒷방에서 고친 화두 — 고친 물음·배경을 세션에 함께 담는다
      if (bank.overrides[picked.id]) {
        const shaped = applyBankOverride(picked, bank);
        session.customQuestion = shaped.question;
        if (shaped.context) session.customSource = shaped.context;
      }
    }
    update((latest) => ({
      ...latest,
      current: session,
      received: latest.received + 1,
    }));
    incrementHolding(session.hwaduId); // 함께 들고 있는 수 +1
    flowEvent("hwadu_received");
    setWriting(false);
    setDraft("");
  };

  const saveJournal = async () => {
    const answer = draft.trim();
    const cur = loadStore().current;
    if (!cur || !answer) return;
    const hwaduId = cur.hwaduId;
    const saved = update((latest) =>
      latest.current
        ? {
            ...latest,
            current: {
              ...latest.current,
              journal: answer,
              journalAt: Date.now(),
            },
          }
        : latest
    );
    // 브라우저에 적지 못했다 — 화면에는 남아 있으니, 사정을 알린다
    setSaveError(saved ? "" : "저장하지 못했습니다 — 저장 공간을 확인해 주세요.");
    if (saved) flowEvent("journal_saved");
    dropDraft(hwaduId);
    setDraft("");
    setWriting(false);
    setShareDone(false);
    setShareError("");
    // 회향을 마치자마자 — 나눔의 뜻을 묻는다
    const ok = await confirm(
      "이 답을 다른 수행자에게 공유하겠습니까?",
      `이름 없이 공유됩니다. ${SHARE_NOTE}`,
      { confirm: "네", cancel: "아니오" }
    );
    if (ok) {
      // 부치는 데까지 기다린다 — 성공했을 때만 성공 문구를 보인다
      try {
        await shareAnswer(hwaduId, answer);
        setShareDone(true);
      } catch {
        setShareError(
          "나눔에 부치지 못했습니다 — 잠시 후 다시 시도해 주세요."
        );
      }
    }
  };

  const layDown = async () => {
    const cur = loadStore().current;
    if (!cur) return;
    const ok = await confirm(
      "이 화두를 내려놓으시겠습니까?",
      "기록 없이 사라집니다.",
      { confirm: "내려놓다", cancel: "머무르다" }
    );
    if (!ok) return;
    decrementHolding(cur.hwaduId);
    dropDraft(cur.hwaduId);
    update((base) => ({ ...base, current: null }));
    setWriting(false);
  };

  // 참구 기간 변경 — 지금 화두와 앞으로의 기본값 모두에 적용
  // 기간 바꾸기 — 받은 날은 그대로, 기간만 바뀐다 (이미 품은 시간은 차감된 채 남는다).
  // 새 기간이 이미 지난 시간보다 짧으면 그 자리에서 붓이 풀린다 — 한 번 묻고 간다.
  const setDays = async (days: number) => {
    const cur = loadStore().current;
    if (cur && days > 0) {
      const elapsed = Date.now() - cur.receivedAt;
      if (elapsed >= days * 24 * 60 * 60 * 1000) {
        const heldDays = Math.max(1, Math.floor(elapsed / (24 * 60 * 60 * 1000)));
        const ok = await confirm(
          "지금 바로 붓을 들게 됩니다",
          `이미 ${heldDays}일을 품었습니다.`,
          { confirm: "바꾸겠습니다", cancel: "그대로 두기" }
        );
        if (!ok) return;
      }
    }
    // 지금 화두에만 적용한다 — 여기서 defaultDays 까지 바꾸면, 한 번 고른
    // 기간(특히 '스스로 정한 때')이 이후 받는 모든 화두에 조용히 눌어붙는다.
    update((base) => ({
      ...base,
      current: base.current ? { ...base.current, durationDays: days } : null,
    }));
    setShowSettings(false);
  };

  const current = store?.current ?? null;
  const hwadu = current ? getHwadu(current.hwaduId) : null;
  const unlocked = current ? isUnlocked(current) : false;

  // 카운트다운 — 달이 차오르기를 기다리는 그 화면에서만 1초마다 센다.
  // (다른 화면에서까지 돌면 아무도 보지 않는 시계가 배터리만 축낸다)
  const needsCountdown =
    !!current && !current.journal && !writing && !focusMode && !unlocked;
  useEffect(() => {
    if (!needsCountdown || !current) return;
    const tick = () => setRemaining(unlockAt(current) - Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [needsCountdown, current]);

  // 되살린 초안이 한 줄로 눌리지 않게, 붓을 들 때 글칸 높이를 글에 맞춘다
  useEffect(() => {
    const el = draftRef.current;
    if (!writing || !el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [writing]);

  // ── 화두가 없다 — 브랜드 얼굴 ──────────────────────────
  // 12-25 속도 점검: 장부를 아직 못 읽었을 때(store === null — 서버가 미리 그린 판과
  // JS 가 깨어나기 전)에도 **같은 얼굴**을 그린다. 여태는 숨 쉬는 원 하나뿐이라
  // 처음 온 손님이 JS 1.6MB 를 다 받을 때까지 빈 화면을 봤다(느린 폰에서 5초 넘게).
  // 화두를 이미 품은 사람에게 빈 뜰이 번쩍 보이면 안 되니, layout 머리의 한 줄이
  // 장부를 먼저 엿보고(html[data-holding]) 그때는 CSS 가 이 판을 가리고 원을 보여 준다.
  if (!current) {
    return (
      <>
      {store === null && (
        <div className="home-pre-wait" aria-busy="true" aria-label="여는 중">
          <span className="h-16 w-16 animate-pulse rounded-full border border-gold/40" />
        </div>
      )}
      <div className={store === null ? "home-pre home-pre-on" : "home-pre"}>
      {/* ── 폰 판 ── 화면을 통째로 덮는다. 옛 판은 웹에만 남는다 */}
      <HipGardenEmpty
        audience={(store?.audience ?? "adult") as "adult" | "student"}
        onAudience={(a) => update((base) => ({ ...base, audience: a }))}
        /* 손님도 **받아는 본다.**
           여태 첫 단추가 곧 문지기였다 — 이 앱이 무엇을 주는 곳인지
           한 번도 못 보고 가입부터 요구받았다. 물음 하나를 받아 읽고
           나서 들어올지 정하는 편이 맞다.
           문은 **회향할 때** 연다. 거기서부터는 계정이 실제로 있어야
           하는 일이다(기록이 남고, 다른 기기로 따라가야 하니까).
           손님이 받은 화두는 서랍에 주인 없이 쌓였다가, 나중에 들어오면
           sync.ts 가 그 계정의 것으로 합쳐 준다 — 잃지 않는다. */
        onReceive={receive}
        join={
          askJoin
            ? { busy: joinBusy, error: joinErr, onJoin: join, onClose: () => setAskJoin(false) }
            : null
        }
      />
      <div className="relative hidden flex-1 flex-col items-center justify-start px-5 pb-16 pt-6 text-center md:flex sm:justify-center sm:py-16">
        {/* 폰은 이름이 주인공이라 표식을 한 단 줄인다. 웹은 원래대로 */}
        <div className="rise-sharp md:hidden">
          <Enso size={82} />
        </div>
        <div className="rise-sharp hidden md:block">
          <Enso size={116} />
        </div>
        {/* 이름 한 줄, 슬로건 한 줄.
            HWADU 를 옆에 달았더니 이름이 한쪽으로 밀려 가운데를 잃었다.
            로마자는 뺀다 — 이 도량의 이름은 두 글자로 족하다.
            크기도 한 단 내렸다. 화면을 가득 메우면 이름이 아니라 간판이 된다. */}
        <div className="rise-sharp rise-s1 mt-5 flex justify-center">
          <h1 className="text-obang font-serif text-[clamp(72px,21vw,92px)] font-medium leading-[1.02] tracking-[0.06em] [text-indent:0.06em] md:text-[clamp(46px,13vw,64px)]">
            화두
          </h1>
        </div>
        {/* 곁의 한 줄 — 이름보다 훨씬 작게. 다만 읽히지 않을 만큼 흐리지는 않게 */}
        <p className="rise-sharp rise-s1 mt-5 max-w-[19rem] break-keep text-[12.5px] font-light leading-6 tracking-[0.04em] text-hanji-dim">
          &ldquo;{SLOGAN}&rdquo;
        </p>
        {/* 장식이라 폰에서는 뺀다 — 비우는 것이 미니멀이다 */}
        <div className="rise-sharp rise-s2 my-8 hidden items-center gap-3 opacity-70 md:flex">
          <div className="h-px w-[72px] bg-gradient-to-r from-transparent to-gold/45" />
          <Dharmachakra className="h-4 w-4" stroke="#B99A54" />
          <div className="h-px w-[72px] bg-gradient-to-r from-gold/45 to-transparent" />
        </div>
        {/* 이 화면에서 눈이 갈 곳은 여기 하나 — 손가락 폭만큼 넓고 높게 */}
        {/* 폰 — 금으로 채운 알약. 먹 위에서 이게 제일 세게 읽힌다 */}
        <button
          onClick={receive}
          className="hip-cta rise-sharp rise-s2 mt-10 w-full max-w-[19rem] gap-2.5 font-serif !text-[17px] tracking-[0.3em] md:hidden"
        >
          <Lotus className="h-[18px] w-[18px]" stroke="#17140F" />
          <span className="[text-indent:0.3em]">새 화두 받기</span>
        </button>
        {/* 웹 — 원래대로 */}
        <button
          onClick={receive}
          className="btn-obang btn-hot rise-sharp rise-s2 hidden h-[60px] w-full max-w-[19rem] items-center justify-center gap-2.5 font-serif text-[16px] tracking-[0.3em] text-hanji md:inline-flex"
        >
          <Lotus className="h-[18px] w-[18px]" stroke="#B99A54" />
          <span className="[text-indent:0.3em]">새 화두 받기</span>
        </button>

        {/* 누구의 화두인가 — 채워진 알약 스위치 (클릭으로만 바뀜) */}
        <div className="rise-sharp rise-s3 mt-6 inline-flex rounded-full border border-ink-3 bg-ink-2 p-1 text-[11.5px]">
          {(
            [
              { key: "adult", label: "성인의 화두" },
              { key: "student", label: "쉬운 화두" },
            ] as const
          ).map((o) => {
            const active = (store?.audience ?? "adult") === o.key;
            return (
              <button
                key={o.key}
                type="button"
                aria-pressed={active}
                onClick={() => update((base) => ({ ...base, audience: o.key }))}
                className={`tap rounded-full px-5 py-2.5 tracking-[0.1em] transition-colors ${
                  active
                    ? "border border-transparent bg-[#1c1a17] font-semibold text-white"
                    : "border border-transparent bg-transparent text-hanji-faint"
                }`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
        <div className="mt-12 hidden gap-2.5 opacity-50 md:flex">
          <i className="h-[5px] w-[5px] rounded-full bg-obang-blue" />
          <i className="h-[5px] w-[5px] rounded-full bg-vermilion" />
          <i className="h-[5px] w-[5px] rounded-full bg-gold" />
          <i className="h-[5px] w-[5px] rounded-full bg-[#E8E2D2]" />
          <i className="h-[5px] w-[5px] rounded-full bg-[#494340]" />
        </div>
      </div>
      </div>
      </>
    );
  }

  // current 가 있으면 store 도 있다 — 타입만 좁힌다
  if (!store) return null;

  // ── 회향을 마쳤다 ──────────────────────────────────────
  if (current.journal) {
    return (
      <div className="flex flex-1 flex-col items-center px-5 py-12 sm:py-14">
        <section className="rise-sharp flex w-full max-w-2xl flex-col items-center text-center">
          {/* 물음이 먼저다.
              답만 덜렁 띄워 놨더니 무엇에 대한 답인지가 사라졌다 —
              「SjGtg」 넉 자만 남은 화면은 아무 말도 하지 않는다.
              그래서 화두를 위에, 가로줄 하나 긋고, 그 아래 내 답. */}
          {hwadu?.hanja && (
            <span className="rounded-full border border-gold/25 px-4 py-1 font-serif text-[10px] tracking-[0.06em] text-gold-soft [text-indent:0.42em]">
              {hwadu.hanja}
            </span>
          )}
          <p className="hwadu-body mt-5 whitespace-pre-line break-keep font-serif text-[clamp(17px,4.4vw,21px)] leading-[1.9] text-hanji-dim">
            {sessionQuestion(current)}
          </p>

          {/* 물음과 답을 가르는 금 — 붓을 내려놓은 자리 */}
          <span className="mt-8 flex items-center gap-3 text-[10px] tracking-[0.06em] text-gold-soft">
            <i className="h-px w-10 bg-gradient-to-r from-transparent to-gold/45" />
            回向 · 나의 답
            <i className="h-px w-10 bg-gradient-to-l from-transparent to-gold/45" />
          </span>

          {/* 답은 물음보다 밝게 — 이 화면의 주인공이다 */}
          <p className="hwadu-body mt-5 whitespace-pre-line break-keep font-serif text-[clamp(18px,5vw,23px)] text-hanji">
            {current.journal}
          </p>

          {/* 참구하며 남긴 단상 — 답과 함께 남는다 */}
          {current.notes && (
            <details className="mt-6 w-full max-w-xl text-left">
              <summary
                className={`${FOLD} text-[11px] tracking-[0.3em] text-hanji-faint transition-colors hover:text-hanji-dim`}
              >
                사유의 방에 남긴 단상 함께 보기
              </summary>
              <p className="mt-3 whitespace-pre-line border-l border-gold/25 pl-4 text-[13px] leading-7 text-hanji-faint">
                {plainThoughts(current.notes)}
              </p>
            </details>
          )}

          {saveError && (
            <p className="mt-8 text-[12.5px] leading-6 text-vermilion">
              {saveError}
            </p>
          )}

          {shareDone && (
            <p className="mt-8 text-[12.5px] leading-6 text-gold-soft">
              나눔에 부쳤습니다. 도량에서 살펴본 뒤 다른 수행자에게 열립니다.
            </p>
          )}
          {shareError && (
            <p className="mt-8 text-[12.5px] leading-6 text-vermilion">
              {shareError}
            </p>
          )}

          {/* 다른 수행자들은 이렇게 답했습니다 — 검수를 통과한 회향.
              글을 지우지 않고 접는다. 몇 편인지가 여는 이유가 된다. */}
          {sharedAnswers.length > 0 && (
            <details className="mt-10 w-full max-w-xl rounded-[14px] border border-ink-3 bg-ink-2/50 px-5 py-4 text-left">
              <summary
                className={`${FOLD} flex items-center justify-between gap-3 text-[12.5px] tracking-[0.16em] text-hanji-dim transition-colors hover:text-hanji`}
              >
                <span>다른 수행자들은 이렇게 답했습니다</span>
                <span className="shrink-0 text-[11px] tabular-nums text-gold-soft">
                  {sharedAnswers.length}
                </span>
              </summary>
              <div className="mt-6 flex flex-col gap-7">
                {sharedAnswers.map((a) => (
                  <figure key={a.id}>
                    <blockquote className="whitespace-pre-line break-keep font-serif text-[15px] font-light leading-9 text-hanji-dim">
                      {a.answer}
                    </blockquote>
                    <figcaption className="mt-3 text-right text-xs tracking-widest text-hanji-faint">
                      — {a.authorName}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </details>
          )}

          {/* 선사의 말 — 한 자도 줄이지 않는다. 다만 접어 둔다.
              여는 사람은 온전한 어록을 그대로 만난다. */}
          <details className="mt-3 w-full max-w-xl rounded-[14px] border border-ink-3 bg-ink-2/50 px-5 py-4 text-left">
            <summary
              className={`${FOLD} flex items-center justify-between gap-3 text-[12.5px] tracking-[0.16em] text-hanji-dim transition-colors hover:text-hanji`}
            >
              <span>
                {current.hwaduId.startsWith("thrown:")
                  ? "이 물음에 대하여"
                  : "옛 스승들은 이렇게 일렀습니다"}
              </span>
              {hwadu?.masters.length ? (
                <span className="shrink-0 text-[11px] tabular-nums text-gold-soft">
                  {hwadu.masters.length}
                </span>
              ) : null}
            </summary>
            <div className="mt-6 flex flex-col gap-8">
              {hwadu?.masters.map((m, i) => (
                <figure key={m.name + i}>
                  <blockquote className="whitespace-pre-line font-serif text-[15px] font-light leading-9 text-hanji">
                    {m.text}
                  </blockquote>
                  <figcaption className="mt-3 text-right text-xs tracking-widest text-hanji-dim">
                    — {m.name}
                    {m.era && (
                      <span className="text-hanji-faint"> · {m.era}</span>
                    )}
                  </figcaption>
                </figure>
              ))}
            </div>
            <p className="mt-6 break-keep text-xs leading-6 text-hanji-faint">
              {current.hwaduId.startsWith("thrown:")
                ? "이 화두는 어느 낯선 이가 던진 것 — 스승의 답은 없습니다."
                : "정답은 없습니다. 다만 천 년 전에도 같은 물음을 품은 이들이 있었습니다."}
            </p>
          </details>

          {/* 잠시 — 다음으로 나아가기 전에.
              첫 문장만 남기고 나머지 뜻은 접어 둔다 (지우지 않는다) */}
          <div className="mt-3 w-full max-w-xl rounded-[14px] border border-ink-3 bg-ink-2/50 px-5 py-4 text-left">
            <div className="flex items-center justify-end gap-4">
              <Link
                href="/breath"
                className="shrink-0 rounded-full border border-[#e4ddd2] bg-white px-4 py-2 text-[13px] font-medium text-[#1c1a17]"
              >
                호흡 명상 →
              </Link>
            </div>
            <details className="mt-3">
              <summary
                className={`${FOLD} text-[11px] tracking-[0.2em] text-hanji-faint transition-colors hover:text-hanji-dim`}
              >
                왜 잠시 앉는가
              </summary>
              <p className="mt-2.5 break-keep text-[13px] leading-7 text-hanji-dim">
                지금 이 자리에서 잠시 눈을 감고 — 내가 쓴 답을 다시 한 번 몸으로
                느껴봅니다. 스승의 말과 나의 말이 어떻게 다르고, 어떻게 닮았는지
                그저 바라봅니다.
              </p>
            </details>
          </div>

          {/* 차 한 잔은 여기서 뺐다.
              형: 「여기에 차 한 잔 빼, 돈 달라고 티 내는 거 티 난다」
              회향을 막 끝낸 자리에서 값을 청하면, 앞 화면이 통째로
              그 청을 위한 밑밥으로 읽힌다. 찻자리(/tea)와 내 도량에는
              그대로 있으니, 낼 사람은 제 발로 간다. */}

          <button
            onClick={archiveCurrent}
            className="btn-obang btn-hot mt-12 flex h-[58px] w-full max-w-[19rem] items-center justify-center font-serif text-[15px] tracking-[0.26em] text-hanji"
          >
            <span className="[text-indent:0.26em]">다음 화두를 받다</span>
          </button>
        </section>
      </div>
    );
  }

  // ── 붓을 들었다 — 답 쓰기 ─────────────────────────────
  if (writing && unlocked) {
    return (
      // 답 쓰는 자리는 **한 겹 띄워** 화면을 통째로 쓴다.
      // 본문 흐름 안에 두었더니 바깥 스크롤 통이 같이 움직여, 아래 회향 단추가
      // 화면 밖으로 밀려났다(폰에서 저장이 안 보였다). 띄워 두면 입력줄은
      // 언제나 화면 맨 아래에 붙어 있다.
      <div className="fixed inset-0 z-50 flex flex-col bg-ink">
        {/* 채팅형 회향 — 위: 화두(물음)와 대화, 아래: 입력창.
            입력창은 흐름 안의 형제라 화면을 덮지 않고, 위 대화는 스스로 스크롤한다. */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-6 sm:px-6">
          <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
            {/* 화두 — 스승의 물음처럼 왼쪽 말풍선 */}
            <div className="flex flex-col items-start">
              <span className="mb-1.5 text-[10px] tracking-[0.3em] text-hanji-faint">
                화두
              </span>
              <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-ink-3 bg-ink-2/60 px-4 py-3.5">
                {/* 답을 쓰는 동안에도 물음이 제일 또렷해야 한다 */}
                <p className="hwadu-body whitespace-pre-line break-keep font-serif text-[16.5px] text-hanji">
                  {flatQuestion(sessionQuestion(current))}
                </p>
              </div>
            </div>
            {/* 안내 말풍선 뺐다 — 아래 입력칸의 「여기에 답을 적어 주세요…」가
                같은 말을 하고 있었다 */}

            {/* 사유의 방 단상은 여기에 두지 않는다 — 섞이면 어느 것이
                내 답인지 흐려진다. 단상은 서고에서 따로 펼쳐 본다. */}
          </div>
        </div>
        {/* 아래 입력창 — 화면 아래에 앉되, 대화를 덮지 않는다 */}
        <div className="hip-write-foot shrink-0 border-t border-ink-3 bg-ink/95 px-4 pt-3 backdrop-blur">
          <div className="mx-auto w-full max-w-xl">
            {/* 글칸은 늘 한 줄을 다 쓴다 — 좁게 눌리지 않도록 */}
            <textarea
              autoFocus
              ref={draftRef}
              value={draft}
              onChange={(e) => {
                const value = e.target.value.slice(0, 500);
                setDraft(value);
                keepDraft(current.hwaduId, value); // 떠나도 잃지 않게 한 자씩 맡겨 둔다
                e.target.style.height = "auto";
                e.target.style.height = `${e.target.scrollHeight}px`;
              }}
              rows={3}
              maxLength={500}
              placeholder="여기에 답을 적어 주세요…"
              className="max-h-[40vh] min-h-[92px] w-full resize-none overflow-y-auto rounded-2xl border border-ink-3 bg-ink-2/60 px-4 py-3 text-[15px] leading-7 text-hanji outline-none placeholder:text-hanji-faint focus:border-gold/40"
            />
            {/* 나가기 · 글자수 · 회향 — 글칸 아래 한 줄로 */}
            <div className="mt-2 flex items-center justify-between gap-3">
              <button
                onClick={() => setWriting(false)}
                className="shrink-0 text-[11px] tracking-wider text-hanji-faint transition-colors hover:text-hanji-dim"
              >
                나가기
              </button>
              <span className="text-[10px] text-hanji-faint">
                {draft.length}/500
              </span>
              <button
                onClick={() => (signedIn === false ? setAskJoin(true) : saveJournal())}
                disabled={!draft.trim()}
                className="btn-obang tap shrink-0 rounded-full px-7 py-3 text-[13px] tracking-[0.2em] text-hanji transition-opacity enabled:hover:opacity-90 disabled:opacity-30"
              >
                회향
              </button>
            </div>
          </div>
        </div>

        {/* 손님이 회향을 누른 자리 — 여기서만 문이 열린다.
            받아 읽는 데까지는 아무것도 안 묻고, 남기려 할 때 묻는다.
            쓰던 글은 그대로 있다 — 닫으면 이어서 쓰면 된다. */}
        {askJoin && (
          <div className="hip-gate" role="dialog" aria-label="시작하기">
            <button className="hip-gate-veil" onClick={() => setAskJoin(false)} aria-label="닫기" />
            <div className="hip-gate-card">
              <p className="hip-gate-say">회향은 계정에 남습니다<br /><small style={{ fontSize: 13, color: "#a39a8f" }}>쓴 답은 그대로 있어요</small></p>
              <button onClick={join} disabled={joinBusy} className="hip-strike">
                {joinBusy ? "여는 중" : "구글로 시작하기"}
              </button>
              {joinErr && <p className="hip-gate-bad">{joinErr}</p>}
              <button onClick={() => setAskJoin(false)} className="hip-gate-later">
                다음에
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 화두를 들고 있다 — 질문이 주인공 ────────────────────
  // 화두만 보기 — 오직 화두 하나만, 되돌아가기 버튼과 함께
  if (focusMode) {
    return (
      <>
      {/* ── 폰 판 ── 물음 하나뿐. 염주도 걷는다 */}
      <HipGardenOnly
        question={sessionBrief(current)}
        onBack={() => setFocusMode(false)}
      />
      <div className="relative hidden flex-1 items-center justify-center px-5 pb-24 pt-4 text-center md:flex sm:py-12">
        <ShareButton
          title="화두 공유"
          text={`화두 — ${sessionQuestion(current)}`}
          className="absolute right-5 top-4"
        />
        <section className="question-glow hwadu-q w-full max-w-2xl">
            <Question
              text={sessionQuestion(current)}
              min={questionFit(sessionQuestion(current)).min}
              max={questionFit(sessionQuestion(current)).max}
              className="text-hanji"
            />
        </section>
        <button
          onClick={() => setFocusMode(false)}
          className="tap absolute top-[calc(50%+clamp(150px,19vh,220px))] rounded-full border border-ink-3 px-7 py-2.5 text-[11px] tracking-[0.25em] text-hanji-faint transition-colors hover:border-gold/40 hover:text-hanji"
        >
          되돌아가기
        </button>
      </div>
      </>
    );
  }

  // 달이 차오르는 정도 — 받은 때부터 열리는 때까지를 한 줄 막대로 보인다.
  // 문장으로 "얼마 남았습니다"를 되풀이하는 것보다 눈에 한 번에 들어온다.
  // remaining 은 이 화면에서만 1초마다 갱신된다(needsCountdown) — 아직 재지
  // 못한 첫 순간에는 0으로 두어 막대가 가득 찬 채 번쩍이지 않게 한다.
  const moonSpan = unlockAt(current) - current.receivedAt;
  const moonPct =
    remaining > 0 && moonSpan > 0
      ? Math.min(
          100,
          Math.max(0, Math.round(((moonSpan - remaining) / moonSpan) * 100))
        )
      : 0;

  return (
    // 데스크톱에서 `sm:justify-center` 로 덩어리를 가운데로 몰고 있었다.
    // 화두만 보기는 위에서부터 세우니, 오갈 때마다 물음이 백사십 픽셀씩
    // 뛰었다 — 형: 「두둥 하면서 튀지 말고 그냥 화면 보여줘」.
    // 둘 다 **위에서부터** 세운다. 그러면 오가도 물음이 안 움직인다.
    <>
    {/* ── 폰 판 ── 물음이 곧 화면이다.
        품는 날수(dayOptions·onDays)와 내려놓기(onDrop)는 새 판에 진작
        그려 놨는데 여기서 안 넘기고 있었다 — 그래서 통째로 안 떴다.
        핸들러는 새로 짜지 않는다. 부모가 쥔 것을 그대로 준다. */}
    <HipGardenHolding
      question={sessionBrief(current)}
      saveText={sessionQuestion(current)}
      source={current.customSource ?? hwadu?.context ?? null}
      day={dayCount(current)}
      unlocked={unlocked}
      pct={moonPct}
      remaining={remaining > 0 ? formatCountdown(remaining) : ""}
      onOpen={() => {
        setDraft((d) => d || loadDraft(current.hwaduId));
        setWriting(true);
      }}
      onNotes={() => setNotesOpen(true)}
      onFocus={() => {
        setSeenOnce(true);
        setFocusMode(true);
      }}
      days={current.durationDays}
      dayOptions={DAY_OPTIONS}
      onDays={setDays}
      onDrop={layDown}
    />
    <div className="relative hidden flex-1 flex-col items-center justify-start px-5 pb-16 pt-4 text-center md:flex sm:py-12">
      <ShareButton
        title="화두 공유"
        text={`화두 — ${sessionQuestion(current)}`}
        className="absolute right-5 top-4"
      />
      {/* 들어올 때의 연출(rise-sharp)은 **처음 한 번만.**
          화두만 보기에서 돌아올 때마다 다시 떨어지니 그게 「두둥」이었다. */}
      <section
        className={`flex w-full max-w-2xl flex-col items-center ${
          seenOnce ? "" : "rise-sharp"
        }`}
      >
        {/* 한자 — 금테 알약 하나. 제목·부제로 겹을 늘리지 않는다 */}
        {hwadu?.hanja && (
          <span className="rounded-full border border-gold/25 px-4 py-1 font-serif text-[10px] tracking-[0.06em] text-gold-soft [text-indent:0.42em]">
            {hwadu.hanja}
          </span>
        )}
        {/* 질문 — 이 화면에서 눈이 갈 곳은 여기 하나.
            활자를 키우고 자간·행간을 눌러 한 덩어리로 세운다(.hwadu-q). */}
        <div className="question-glow hwadu-q mt-8 w-full">
          <Question
            text={sessionQuestion(current)}
            min={questionFit(sessionQuestion(current)).min}
            max={questionFit(sessionQuestion(current)).max}
            className="text-hanji"
          />
        </div>
        {(current.customSource || hwadu?.context) && (
          <p className="mt-7 max-w-[24rem] break-keep text-[11.5px] leading-6 tracking-wide text-hanji-faint">
            {/* 세션에 담긴 배경(고친 화두·서버 화두)이 먼저, 없으면 원문 */}
            {current.customSource ?? hwadu?.context}
          </p>
        )}

        {/* 화두 곁의 세 가지 — 화두만 보기 · 함께 든 이 · 도량의 사람.
            누를 수 있는 것만 알약으로 남기고, 숫자는 흐린 한 줄로 내린다.
            같은 무게의 알약 셋이 화두 바로 밑에서 눈을 뺏던 것을 막는다. */}
        <div className="mt-8 flex flex-col items-center gap-3">
          <KeepSentence text={sessionQuestion(current)} source={current.customSource ?? hwadu?.context} />
          <button
            onClick={() => {
              setSeenOnce(true);
              setFocusMode(true);
            }}
            className="tap rounded-full border border-[#e4ddd2] bg-white px-6 py-2.5 text-[13px] font-medium text-[#1c1a17]"
          >
            화두만 보기
          </button>

        </div>

        {/* 달 — 찼으면 상자를 걷고 한 줄로 알린다. 그 자리의 주인공은
            '붓을 들다' 하나뿐이므로, 카드가 그 옆에 서 있을 이유가 없다. */}
        {unlocked ? (
          <div className="mt-10 flex w-full flex-col items-center">
            <p className="flex items-center gap-2.5 font-serif text-[17px] font-light tracking-wide text-hanji">
              <span className="moon !h-[20px] !w-[20px] shrink-0" />
              달이 차올랐습니다
            </p>
            <button
              onClick={() => {
                // 쓰다 만 답이 있으면 그 자리에서 이어 쓴다
                setDraft((d) => d || loadDraft(current.hwaduId));
                setWriting(true);
              }}
              className="btn-obang btn-hot mt-6 flex h-[58px] w-full max-w-[19rem] items-center justify-center font-serif text-[15px] tracking-[0.3em] text-hanji"
            >
              <span className="[text-indent:0.3em]">붓을 들다</span>
            </button>
          </div>
        ) : (
          /* 아직 차오르는 중 —
             판 두 장(달 카드 · 참구법 카드)이 화두 아래에 층층이 서 있었다.
             형: 「힙하고 미니멀하게」. 테두리와 바탕을 걷고 **한 덩이**로
             내린다. 남는 것은 숫자와 실선 하나, 그리고 오늘의 한 줄뿐이다. */
          <div className="mt-12 flex w-full max-w-md flex-col items-center md:hidden">
            <span className="flex items-center gap-2 text-[10px] tracking-[0.34em] text-hanji-faint">
              {/* .moon 의 본디 크기가 15px — 따로 키우지 않는다 */}
              <span className="moon shrink-0" />
              달이 차오르는 중 · {dayCount(current)}일째
            </span>
            {remaining > 0 && (
              // 전체 문장은 aria-label 로 그대로 읽힌다 — 토막은 눈을 위한 것
              <div
                className="mt-5 flex items-end justify-center gap-4"
                aria-label={`${formatCountdown(remaining)} 남음`}
              >
                {countdownParts(remaining).map((p) => (
                  <span key={p.unit} className="flex items-baseline gap-1">
                    <span className="font-serif text-[34px] font-light leading-none tabular-nums text-hanji-dim">
                      {p.value}
                    </span>
                    <span className="text-[10.5px] text-hanji-faint">
                      {p.unit}
                    </span>
                  </span>
                ))}
              </div>
            )}
            {/* 실 한 올 — 막대가 아니라 선이다. 다 차면 금이 끝까지 간다 */}
            <div className="mt-6 h-px w-full max-w-[17rem] overflow-hidden bg-[var(--hip-edge-soft)]">
              <div
                className="h-full bg-gold transition-[width] duration-1000"
                style={{ width: `${moonPct}%` }}
              />
            </div>
            {/* 오늘의 참구법 — 따로 선 판이었다. 달 밑 한 줄로 내린다 */}
            <p className="mt-6 max-w-[21rem] break-keep text-center text-[12.5px] font-light leading-7 text-hanji-dim">
              {todayGuide(dayCount(current))}
            </p>
          </div>
        )}

        {/* ── 웹은 원래대로 ── 형: 「웹은 원래대로 두고」.
            달 카드와 참구법 카드 두 장을 768px 위에서만 그대로 세운다 */}
        {!unlocked && (
          <div className="mt-10 hidden w-full max-w-md rounded-[16px] border border-ink-3 bg-ink-2/40 px-6 py-6 md:block">
            <div className="flex flex-col items-center">
              <span className="flex items-center gap-2 text-[10px] tracking-[0.3em] text-hanji-faint">
                <span className="moon shrink-0" />
                달이 차오르는 중 · {dayCount(current)}일째
              </span>
              {remaining > 0 && (
                <div
                  className="mt-4 flex items-end justify-center gap-3.5"
                  aria-label={`${formatCountdown(remaining)} 남음`}
                >
                  {countdownParts(remaining).map((p) => (
                    <span key={p.unit} className="flex items-baseline gap-1">
                      <span className="font-serif text-[26px] font-light leading-none tabular-nums text-hanji-dim">
                        {p.value}
                      </span>
                      <span className="text-[10.5px] text-hanji-faint">
                        {p.unit}
                      </span>
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-5 h-[4px] w-full overflow-hidden rounded-full bg-ink-3">
                <div
                  className="h-full rounded-full bg-gold transition-[width] duration-1000"
                  style={{ width: `${moonPct}%` }}
                />
              </div>
              {/* 「며칠 뒤 답을 쓸 수 있어요」 뺐다 — 위 숫자와 막대가 이미 센다.
                  게다가 그 날수는 처음 받은 기간이라 남은 시간과 어긋나 보였다 */}
            </div>
          </div>
        )}
        {!unlocked && (
          <div className="mt-2.5 hidden w-full max-w-md rounded-[16px] border border-ink-3 bg-ink-2/40 px-6 py-5 text-left md:block">
            <p className="text-[10px] tracking-[0.06em] text-gold-soft">
              오늘의 참구법 · {dayCount(current)}일째
            </p>
            <p className="mt-2.5 break-keep text-[13px] font-light leading-7 text-hanji-dim">
              {todayGuide(dayCount(current))}
            </p>
          </div>
        )}

        {/* 사유의 방 — 누르면 오른쪽 서랍이 열리고, 다시 누르면 접힌다.
            달을 기다리는 동안에는 손이 갈 곳이 여기뿐이라 넓게 연다 */}
        <button
          onClick={() => setNotesOpen((v) => !v)}
          aria-expanded={notesOpen}
          className={`tap mt-8 flex h-[54px] w-full max-w-[20rem] items-center justify-center gap-2.5 rounded-full border px-3 text-[12.5px] tracking-[0.1em] transition-colors ${
            notesOpen
              ? "border-transparent bg-[#1c1a17] text-white"
              : "border-[#e4ddd2] text-[#1c1a17]"
          }`}
        >
          <Banga className="h-[17px] w-[17px] shrink-0 text-gold-soft" />
          {notesOpen ? "사유의 방 — 접기" : "사유의 방 — 생각나는 것을 적다"}
        </button>

        {/* 기간 바꾸기 — 열면 알약 한 줄로 갈라진다 */}
        {!unlocked && (
          <div className="mt-7">
            {showSettings ? (
              <div className="flex flex-col items-center gap-2.5">
                <div className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full border border-ink-3 bg-ink-2/50 p-1">
                  {DAY_OPTIONS.map((d) => (
                    <button
                      key={d}
                      onClick={() => setDays(d)}
                      className={`tap rounded-full px-4 py-2 text-[11.5px] tracking-[0.12em] transition-colors ${
                        current.durationDays === d
                          ? "bg-gold font-medium text-ink"
                          : "text-hanji-dim hover:text-hanji"
                      }`}
                    >
                      {durationLabel(d)}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] tracking-wide text-hanji-faint">
                  {DAY_NOTE[current.durationDays] ?? ""}
                </p>
              </div>
            ) : (
              <button
                onClick={() => setShowSettings(true)}
                className="text-xs tracking-widest text-hanji-faint underline decoration-ink-3 underline-offset-4 transition-colors hover:text-hanji-dim"
              >
                기간 바꾸기
              </button>
            )}
          </div>
        )}

        {/* 「참구의 마음가짐」 접힘 통째로 뺐다 — 누르는 것도 값도 아닌 분위기 문구고,
            같은 말이 /ganhwaseon 二·四 걸음에 이미 있다. 형: 「개같은 멘트 넣지 말라고」 */}

        {/* 기다리는 동안 — 갈 곳. 내 도량(나무·공덕·오늘의 세 가지)도 여기서 */}
        {!unlocked && (
          <div className="mt-9 flex flex-wrap items-center justify-center gap-2 text-[11.5px]">
            {[
              { href: "/masters", label: "선지식의 한마디" },
              { href: "/my-hwadu", label: "나도 화두 던지기" },
            ].map((x) => (
              <Link
                key={x.href}
                href={x.href}
                className="tap rounded-full border border-ink-3 px-4 py-3 tracking-[0.06em] text-hanji-faint transition-colors hover:border-gold/40 hover:text-hanji"
              >
                {x.label}
              </Link>
            ))}
          </div>
        )}

        {/* 내려놓기 — 멀찍이, 흐리게. 찾으면 보이는 자리면 된다 */}
        <button
          onClick={layDown}
          className="tap mt-12 rounded-full border border-ink-3 px-7 py-3 text-[11.5px] tracking-[0.25em] text-hanji-faint transition-colors hover:border-vermilion/50 hover:text-hanji"
        >
          이 화두를 내려놓다
        </button>
      </section>

    </div>
    {/* 사유의 방 서랍 — **웹 분기 밖에 둔다.**
        형: 「사유의 방은 작동 안 한다」. 맞다 — 서랍이 `hidden md:flex` 안에
        들어 있어서 폰에서는 단추를 눌러도 열릴 것이 없었다. 밖으로 뺀다. */}
    <NotesDrawer open={notesOpen} onClose={() => setNotesOpen(false)} />
    </>
  );
}
