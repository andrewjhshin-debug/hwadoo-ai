"use client";

// ─────────────────────────────────────────────────────────────
// 사유의 방 — 오간 말.
//
// 여느 AI 창은 왼쪽에서 기계가 답하고 오른쪽에서 사람이 묻는다.
// 여기는 뒤집는다. **오른쪽에서 화두가 묻고, 왼쪽에 내가 적는다.**
// 묻는 쪽이 기계가 아니라 물음이고, 답하는 쪽이 나이기 때문이다.
//
// 한 줄씩 보내면 그대로 쌓인다 — 지우거나 고칠 수 있고, 저장은 자동이다.
// 실제 저장 자리는 예전 그대로 session.notes 다(서고·관리자가 그걸 읽는다).
//
// 고침·지움은 오래전부터 되었지만 아무도 몰랐다. 말풍선을 눌러야 열리는
// 것이라 단서가 없었던 탓이다. 그래서 시각 옆에 「수정」「지움」을 흐리게
// 세워 둔다 — 손이 닿으면 또렷해지되, 평소에는 글읽기를 방해하지 않게.
// 데스크톱은 hover, 모바일은 길게 누르기. hover 가 없는 기기에서도 보이도록
// 숨기지 않고 opacity 로만 다룬다.
// ─────────────────────────────────────────────────────────────

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase";
import { KeepSentence } from "./SavedSentences";
import { useConfirm } from "./Confirm";
import { dayCount, loadStore, saveStore } from "@/lib/store";
import { sessionQuestion } from "@/lib/hwadu";
import { todayGuide } from "@/lib/guidance";
import {
  appendThought,
  editThought,
  parseThoughts,
  whenLabel,
  type Thought,
} from "@/lib/thoughts";
import { Banga } from "./icons";
import { flowEvent } from "@/lib/flow-events";

// 화두가 없을 때 쓴 글을 잠시 맡아 두는 자리 — 어떤 경우에도 글이 사라지지 않게
const DRAFT_KEY = "hwadoo-notes-draft";

function readDraft(): string {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}
function writeDraft(v: string) {
  try {
    if (v.trim()) localStorage.setItem(DRAFT_KEY, v);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // 저장소를 쓸 수 없는 환경 — 화면의 글은 그대로 둔다
  }
}

export default function ThoughtRoom({
  onLeave,
  className = "",
}: {
  /** 방을 떠날 때(서랍이면 닫기) — 없으면 그냥 페이지 이동만 한다 */
  onLeave?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const ask = useConfirm();
  const [question, setQuestion] = useState("");
  const [guide, setGuide] = useState("");
  const [day, setDay] = useState(0);
  const [list, setList] = useState<Thought[]>([]);
  const [draft, setDraft] = useState("");
  const [hasHwadu, setHasHwadu] = useState(true);
  const [sessionKey, setSessionKey] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [err, setErr] = useState("");
  // ── 선지식 — 막히면 묻는다. 형: 「선지식의 도움 이런 느낌, 막히면 묻기 정도로」
  // 열쇠가 서버에 없으면 단추를 아예 안 그린다(/api/zen GET).
  const [zenOn, setZenOn] = useState(false);
  // 형(12-13): 「AI 능동형 느낌으로」 — 묻기 단추를 누를 때만 말하던 것을, 한 줄 적으면
  // 선지식이 먼저 받아친다. 받은 말은 그 줄의 시각(at)에 매어 기기에 남긴다(kvSync 가 계정으로).
  const [zen, setZen] = useState<Record<number, string>>({});
  const [zenBusy, setZenBusy] = useState(false);
  const [zenErr, setZenErr] = useState("");
  // 하루 세 번 다 쓴 뒤 — 연꽃 한 송이로 한 번 더 물을지(형 12-19)
  const [zenPay, setZenPay] = useState<{ mine: string; at: number } | null>(null);
  const [noLotus, setNoLotus] = useState(false);
  useEffect(() => {
    fetch("/api/zen").then((r) => r.json()).then((j: { ok?: boolean }) => setZenOn(!!j.ok)).catch(() => setZenOn(false));
  }, []);
  const zenKey = (k: string) => `hwadu.zen.${k}`;
  const keepZen = (k: string, at: number, say: string) => {
    let m: Record<number, string> = {};
    try { m = JSON.parse(localStorage.getItem(zenKey(k)) ?? "{}"); } catch {}
    m[at] = say;
    try { localStorage.setItem(zenKey(k), JSON.stringify(m)); } catch {}
    setZen(m);
  };
  const askZen = async (mine: string, at: number, pay = false) => {
    if (!sessionKey || zenBusy) return;
    const u = auth.currentUser;
    const k = sessionKey;
    setZenBusy(true); setZenErr(""); setZenPay(null); setNoLotus(false);
    const 옛말 = () => 옛선문답[at % 옛선문답.length];
    // 손님·열쇠 없는 서버 — 빈손으로 두지 않는다. 옛 선문답 한 줄로 받아친다(12-17: 「AI 대기」만 떠 있던 것)
    if (!u || !zenOn) {
      window.setTimeout(() => { keepZen(k, at, 옛말()); setZenBusy(false); }, 900);
      return;
    }
    try {
      const r = await fetch("/api/zen", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await u.getIdToken()}` }, body: JSON.stringify({ question, answer: mine, day, pay }) });
      const j = (await r.json().catch(() => ({}))) as { say?: string; error?: string };
      // 형: 「자리를 비웠어요 이 말 없애고」 — 답이 못 오면 옛 선문답 한 줄로 받는다. 빈손으로 돌려보내지 않는다
      if (j.error === "need-lotus") setZenPay({ mine, at });
      else if (j.error === "no-lotus") setNoLotus(true);
      else keepZen(k, at, r.ok && j.say ? j.say : 옛말());
    } catch { keepZen(k, at, 옛말()); }
    finally { setZenBusy(false); }
  };

  // 길게 눌러 드러낸 말풍선 — 모바일에는 hover 가 없어 따로 둔다
  const [held, setHeld] = useState<number | null>(null);
  const bottom = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLTextAreaElement | null>(null);
  const holdTimer = useRef<number | null>(null);
  // 길게 누른 뒤에도 click 은 따라온다 — 그 한 번은 편집이 아니라 '드러내기'였다
  const heldFired = useRef(false);

  const read = useCallback(() => {
    const s = loadStore();
    setHasHwadu(!!s.current);
    setSessionKey(s.current ? `${s.current.hwaduId}-${s.current.receivedAt}` : "");
    setList(parseThoughts(s.current?.notes));
    try { setZen(s.current ? JSON.parse(localStorage.getItem(`hwadu.zen.${s.current.hwaduId}-${s.current.receivedAt}`) ?? "{}") : {}); } catch { setZen({}); }
    setQuestion(s.current ? sessionQuestion(s.current) : "");
    if (s.current) {
      const d = dayCount(s.current);
      setDay(d);
      setGuide(todayGuide(d));
    }
    if (!s.current) setDraft((v) => v || readDraft());
  }, []);

  useEffect(() => {
    read();
    window.addEventListener("hwadoo-store-updated", read);
    return () => window.removeEventListener("hwadoo-store-updated", read);
  }, [read]);

  // 말이 늘면 아래로 따라 내려간다
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [list.length, zenBusy]);

  /** 지금 저장된 글을 통째로 갈아 끼운다 */
  const write = (next: string): boolean => {
    const s = loadStore();
    if (!s.current) {
      writeDraft(draft);
      setHasHwadu(false);
      return false;
    }
    if (!saveStore({ ...s, current: { ...s.current, notes: next } })) {
      setErr("저장하지 못했습니다 — 저장 공간을 확인해 주세요.");
      return false;
    }
    setErr("");
    writeDraft("");
    setList(parseThoughts(next));
    return true;
  };

  const send = () => {
    const body = draft.trim();
    if (!body) return;
    const s = loadStore();
    if (!s.current) {
      writeDraft(body);
      setHasHwadu(false);
      return;
    }
    const next = appendThought(s.current.notes, body);
    if (!write(next)) return;
    flowEvent("thought_written");
    setDraft("");
    const at = parseThoughts(next).at(-1)?.at;
    if (at) void askZen(body, at);
  };

  /** 한 마디를 지운다 — 빈 글로 고치는 것이 곧 삭제다(thoughts.ts) */
  const remove = async (i: number) => {
    const ok = await ask("이 말을 지울까요?", "되돌릴 수 없습니다.", {
      confirm: "지움",
      cancel: "그만",
    });
    if (!ok) return;
    const s = loadStore();
    write(editThought(s.current?.notes, i, ""));
    // 뒤 순번이 한 칸씩 당겨진다 — 열려 있던 편집창은 닫아 어긋남을 막는다
    setEditing(null);
    setHeld(null);
  };

  const commitEdit = () => {
    if (editing === null) return;
    // 내용을 비우고 「고침」을 누르면 그대로 삭제다 — 지움과 똑같이 한 번 묻는다
    if (!editText.trim()) {
      void remove(editing);
      return;
    }
    const s = loadStore();
    write(editThought(s.current?.notes, editing, editText));
    setEditing(null);
  };

  const openEdit = (i: number, text: string) => {
    setEditing(i);
    setEditText(text);
    setHeld(null);
  };

  // ── 길게 누르기(모바일) ──
  const clearHold = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  };
  const startHold = (i: number) => {
    clearHold();
    heldFired.current = false;
    holdTimer.current = window.setTimeout(() => {
      heldFired.current = true;
      setHeld(i);
    }, 420);
  };
  useEffect(() => clearHold, []);

  const leave = () => {
    onLeave?.();
    router.push("/");
  };

  const empty = !hasHwadu && list.length === 0;

  // ── 아직 물음이 없다 ──
  if (empty) {
    return (
      <div className={`flex min-h-0 flex-1 flex-col items-center justify-center px-8 py-10 text-center ${className}`}>
        <div className="breathe opacity-70">
          <Banga className="h-16 w-16 text-gold-soft" />
        </div>
        <p className="mt-6 font-serif text-base font-light leading-8 text-hanji">
          방은 비어 있고, 물음이 그대를 기다립니다.
        </p>
        <button
          onClick={leave}
          className="btn-obang mt-8 px-7 py-2.5 text-[13px] tracking-[0.2em] text-hanji transition-opacity hover:opacity-90"
        >
          화두를 받으러 가다
        </button>
      </div>
    );
  }

  return (
    <div className={`flex min-h-0 flex-1 flex-col ${className}`}>
      <style>{`
        @keyframes tr-in { from{opacity:0; transform:translateY(8px)} to{opacity:1;transform:none} }
        .tr-say { animation: tr-in .28s ease-out both }
        @keyframes tr-dot { 0%,80%,100%{opacity:.25} 40%{opacity:1} }
        .tr-dots { display:inline-flex; gap:5px }
        .tr-dots i { width:6px; height:6px; border-radius:50%; background:#a9792a; animation: tr-dot 1.2s infinite }
        .tr-dots i:nth-child(2) { animation-delay:.15s } .tr-dots i:nth-child(3) { animation-delay:.3s }
      `}</style>

      {/* ── 오간 말 ── */}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5">
        {/* 왼쪽 — 화두가 묻는다. 형: 「간화선 물음을 왼쪽에, 내가 대답하는 거야」 */}
        {question && (
          <div className="tr-say flex justify-start">
            <div className="max-w-[85%]">
              <p className="mb-1.5 text-left text-[10px] tracking-[0.06em] text-gold-soft">
                話頭
              </p>
              <div className="rounded-[16px] rounded-tl-[4px] border border-gold/35 bg-gold/[0.08] px-4 py-3.5">
                <p className="whitespace-pre-line break-keep font-serif text-[15px] font-light leading-8 text-hanji">
                  {question.replace(/\n+/g, "\n")}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 왼쪽 — 오늘의 참구법. 화두가 건네는 두 번째 말 */}
        {guide && (
          <div className="tr-say flex justify-start">
            <div className="max-w-[85%]">
              <p className="mb-1.5 text-left text-[10px] tracking-[0.06em] text-gold-soft">善知識 · {day}일째</p>
              <div className="rounded-[16px] rounded-tl-[4px] border border-ink-3 bg-ink-2/60 px-4 py-3">
                <p className="break-keep text-[13px] leading-7 text-hanji-dim">
                  {guide}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 오른쪽 — 내가 답한다 */}
        {list.map((t, i) => (
          <Fragment key={`${t.at}-${i}`}>
          <div className="tr-say flex justify-end">
            <div className="group max-w-[85%]">
              {editing === i ? (
                <div className="rounded-[16px] rounded-tr-[4px] border border-gold/50 bg-ink/50 p-2">
                  <textarea
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    rows={Math.min(10, editText.split("\n").length + 1)}
                    aria-label="적은 말 고치기"
                    className="w-full resize-none bg-transparent px-2 py-1 text-[16px] leading-8 text-hanji outline-none"
                  />
                  {/* 지움은 고침에서 멀리 — 손이 미끄러져도 지워지지 않게 */}
                  <div className="flex items-center justify-between px-1 pb-1">
                    <button
                      onClick={() => void remove(i)}
                      aria-label="이 말 지움"
                      className="text-[11px] text-hanji-faint transition-colors hover:text-vermilion focus-visible:text-vermilion"
                    >
                      지움
                    </button>
                    <div className="flex gap-3">
                      <button
                        onClick={() => setEditing(null)}
                        aria-label="고치기 그만"
                        className="text-[11px] text-hanji-faint transition-colors hover:text-hanji-dim"
                      >
                        그만
                      </button>
                      <button
                        onClick={commitEdit}
                        aria-label="고친 말 저장"
                        className="text-[11px] text-gold transition-opacity hover:opacity-80"
                      >
                        고침
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => {
                    // 길게 눌러 단추를 드러낸 참이면 그 click 은 흘려보낸다
                    if (heldFired.current) {
                      heldFired.current = false;
                      return;
                    }
                    openEdit(i, t.text);
                  }}
                  onTouchStart={() => startHold(i)}
                  onTouchEnd={clearHold}
                  onTouchMove={clearHold}
                  onTouchCancel={clearHold}
                  onContextMenu={(e) => e.preventDefault()}
                  // 길게 누르면 iOS 는 복사 막대를, 안드로이드는 글자 선택을 열어
                  // 드러내기와 같이 뜨는다. 누르는 면은 선택되지 않게 한다.
                  style={{ WebkitTouchCallout: "none" }}
                  className="block w-full select-none rounded-[16px] rounded-tr-[4px] border border-ink-3 bg-ink-2/70 px-4 py-3 text-left transition-colors hover:border-gold/35"
                >
                  <p className="whitespace-pre-line break-keep text-[14.5px] leading-8 text-hanji">
                    {t.text}
                  </p>
                </button>
              )}

              <div className="mt-1 flex items-center justify-end gap-2.5 pr-1">
                <span className="text-[10.5px] text-hanji-faint">
                  {whenLabel(t.at)}
                </span>
                {editing !== i && (
                  <span
                    className={`flex items-center gap-2.5 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 ${
                      held === i ? "opacity-100" : "opacity-80"
                    }`}
                  >
                    <button
                      onClick={() => openEdit(i, t.text)}
                      aria-label="이 말 수정"
                      className="text-[10.5px] text-hanji-dim transition-colors hover:text-gold focus-visible:text-gold"
                    >
                      수정
                    </button>
                    <button
                      onClick={() => void remove(i)}
                      aria-label="이 말 지움"
                      className="text-[10.5px] text-hanji-dim transition-colors hover:text-vermilion focus-visible:text-vermilion"
                    >
                      지움
                    </button>
                  </span>
                )}
              </div>
            </div>
          </div>
          {zen[t.at] && <Zen say={zen[t.at]} />}
          </Fragment>
        ))}

        {/* 선지식이 받아치는 중 — 점 셋 */}
        {zenBusy && (
          <div className="tr-say flex justify-start" aria-label="선지식이 답하는 중">
            <div className="rounded-[16px] rounded-tl-[4px] border border-gold/35 bg-gold/[0.06] px-4 py-3.5">
              <span className="tr-dots" aria-hidden><i /><i /><i /></span>
            </div>
          </div>
        )}
        {zenErr && <p className="text-center text-[11px] text-hanji-faint">{zenErr}</p>}
        {zenPay && (
          <div className="flex justify-start">
            <button type="button" onClick={() => void askZen(zenPay.mine, zenPay.at, true)}
              className="rounded-full border border-gold/40 px-4 py-2 text-[12px] text-gold-soft">
              善知識 AI · 연꽃 1송이
            </button>
          </div>
        )}
        {noLotus && (
          <div className="flex justify-start">
            <Link href="/lotus" className="rounded-full border border-ink-3 px-4 py-2 text-[12px] text-hanji-faint">연꽃 채우기</Link>
          </div>
        )}
        <div ref={bottom} />
      </div>

      {/* ── 적는 자리 ── */}
      <div className="shrink-0 border-t border-ink-3 px-4 pb-4 pt-3">
        {!hasHwadu && (
          <p className="mb-2 rounded-lg border border-vermilion/40 px-3 py-2 text-[11.5px] leading-6 text-hanji-dim">
            아직 화두가 없어 묶어 둘 곳이 없습니다. 글은 맡아 두었다가 화두를
            받으시면 그 화두의 단상으로 이어집니다.
          </p>
        )}
        {err && <p className="mb-2 text-[11px] text-vermilion">{err}</p>}
        <div className="flex items-end gap-2 rounded-[16px] border border-gold/30 bg-ink/40 px-3 py-2 focus-within:border-gold/60">
          <textarea
            ref={box}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // 줄바꿈은 Shift+Enter — 그냥 Enter 는 보낸다
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder="떠오르는 것을 적어 두세요"
            aria-label="떠오르는 것을 적어 두세요"
            className="max-h-40 min-h-[34px] w-full resize-none bg-transparent py-1.5 text-[16px] leading-7 text-hanji outline-none placeholder:text-hanji-faint"
            style={{ height: "auto" }}
            onInput={(e) => {
              const el = e.currentTarget;
              el.style.height = "auto";
              el.style.height = `${Math.min(160, el.scrollHeight)}px`;
            }}
          />
          <button
            onClick={send}
            disabled={!draft.trim()}
            aria-label="적다"
            className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-transparent bg-[#1c1a17] text-white transition-all disabled:bg-transparent disabled:border-ink-3 disabled:text-hanji-faint"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4">
              <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

/** 손님·열쇠 없음·실패일 때 받아치는 옛 선문답 — 이건 AI 가 아니다 */
const 옛선문답 = [
  "조주가 말했다. 「차나 한잔 하게.」 — 그대, 지금 그 물음을 든 채로 차는 식었는가.",
  "「부처가 무엇입니까.」 「마른 똥막대기.」 — 운문은 답을 준 게 아니라 묻는 입을 막았다.",
  "「개에게도 불성이 있습니까.」 「무(無).」 — 있다 없다를 고르는 그 마음이 먼저 보인다.",
  "달마가 서쪽에서 온 뜻은? 「뜰 앞의 잣나무.」 — 뜻을 찾는 눈이 잣나무를 못 본다.",
  "「한 손으로 치는 손뼉 소리를 들어 보라.」 — 소리를 찾지 말고, 찾는 놈을 보라.",
  "혜능이 말했다. 「바람도 깃발도 아니다. 그대 마음이 움직인다.」",
];

/** 선지식의 한 마디 — 왼쪽, 화두와 같은 금빛. AI 딱지는 AI 가 쓴 답에만 */
function Zen({ say }: { say: string }) {
  return (
    <div className="tr-say flex justify-start">
      <div className="max-w-[85%]">
        <p className="mb-1.5 text-left text-[10px] tracking-[0.06em] text-gold-soft">善知識 <span className="ml-1 rounded border border-gold/40 px-1 text-[11px] tracking-normal">{옛선문답.includes(say) ? "옛 선문답" : "AI"}</span></p>
        <div className="rounded-[16px] rounded-tl-[4px] border border-gold/35 bg-gold/[0.06] px-4 py-3">
          <p className="break-keep font-serif text-[14.5px] leading-7 text-hanji">{say}</p>
        </div>
        <KeepSentence text={say} source="선지식" />
      </div>
    </div>
  );
}
