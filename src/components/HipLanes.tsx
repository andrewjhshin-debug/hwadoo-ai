"use client";

// ─────────────────────────────────────────────────────────────
// 수행 고르기 — 지금 하는 수행 이름을 누르면 열다섯이 한 판에 깔린다.
//
// 처음엔 옆으로 미는 알약 띠였다. 넷일 때는 한눈에 들어왔는데 열다섯이 되니
// 다섯만 보이고 열은 숨었다(12-30 형: 「고치고 보기 좋아지는 거도 해」).
// 띠를 **한 군데서 만들어 모든 방이 같이 쓴다** — 어느 방에 있든 같은 자리에 같은 이름표.
//
// 물건 일곱은 /moktak 안에서 **그 자리에서** 바뀌고, 나머지는 문이 열리는 방이다.
// 방에서 물건을 고르면 /moktak?lane=… 으로 간다.
// ─────────────────────────────────────────────────────────────

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { rememberPractice } from "@/lib/recent-practice";
import { flowEvent } from "@/lib/flow-events";
import s from "./HipLanes.module.css";

/** 판 안에서 갈리는 물건들 — 형: 「싱잉볼을 맨 앞으로, 메인으로」 */
export const OBJ_LANES = [
  ["bowl", "싱잉볼"],
  ["moktak", "목탁"],
  ["yeomju", "염주"],
  ["keycap", "키캡"],
  ["jing", "징"],
  ["drum", "북"],
  ["mani", "마니차"],
] as const;

export type LaneTab = (typeof OBJ_LANES)[number][0];

/** 문이 열리는 방들 */
export const ROOM_LANES = [
  { href: "/bae", label: "백팔배", kind: "몸으로" },
  { href: "/sambae", label: "삼귀의", kind: "몸으로" },
  { href: "/hasim", label: "하심", kind: "몸으로" },
  { href: "/walking", label: "포행", kind: "몸으로" },
  { href: "/breath", label: "호흡", kind: "고요히" },
  { href: "/mung", label: "멍", kind: "고요히" },
  { href: "/mandala", label: "만다라", kind: "고요히" },
  { href: "/tower", label: "돌탑", kind: "고요히" },
] as const;

export default function HipLanes({
  /** /moktak 에 있을 때 — 지금 켜진 물건 */
  tab,
  /** /moktak 에 있을 때 — 물건 갈기 */
  onTab,
  /** 방에 있을 때 — 그 방의 길(예: "/bae") */
  room,
}: {
  tab?: LaneTab;
  onTab?: (t: LaneTab) => void;
  room?: string;
}) {
  const [열림, 열림잡기] = useState(false);
  const 판 = useRef<HTMLDialogElement>(null);
  const 고른것 = useRef<LaneTab | null>(null);

  useEffect(() => {
    rememberPractice(room && room !== "/moktak" ? room : `/moktak?lane=${tab ?? "bowl"}`);
    flowEvent("practice_started");
  }, [room, tab]);

  // 폰 뒤로가기는 판만 닫는다(☰ 판과 같은 결) — 열 때 층 하나, popstate 가 접는다
  const 열기 = () => {
    try { window.history.pushState({ ...window.history.state, hwadooLayer: true }, ""); } catch { /* 못 쌓아도 판은 열린다 */ }
    열림잡기(true);
  };
  const 닫기 = () => window.history.back();
  useEffect(() => {
    if (!열림) return;
    판.current?.showModal();
    const onPop = () => {
      열림잡기(false);
      if (고른것.current) onTab?.(고른것.current);
      고른것.current = null;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [열림, onTab]);

  const 이름 = room
    ? ROOM_LANES.find((r) => r.href === room)?.label
    : OBJ_LANES.find(([k]) => k === tab)?.[1];

  return (
    <div className="hip-lanes-wrap">
      <button type="button" className={s.now} aria-haspopup="dialog" onClick={열기}>
        {이름 ?? "수행"}
        <svg viewBox="0 0 12 12" aria-hidden><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
      </button>
      {열림 && (
        <dialog ref={판} className={s.box} aria-label="수행 고르기"
          onCancel={(e) => { e.preventDefault(); 닫기(); }}
          onClick={(e) => { if (e.target === e.currentTarget) 닫기(); }}>
          <div className={s.in}>
            <h2>수행 고르기</h2>
            <p>두드리기</p>
            <div className={s.grid}>
              {OBJ_LANES.map(([k, label]) =>
                onTab ? (
                  <button key={k} type="button" aria-pressed={tab === k} onClick={() => { 고른것.current = k; 닫기(); }}>{label}</button>
                ) : (
                  <Link key={k} href={`/moktak?lane=${k}`} replace onClick={() => 열림잡기(false)}>{label}</Link>
                )
              )}
            </div>
            {(["몸으로", "고요히"] as const).map((kind) => (
              <section key={kind}>
                <p>{kind}</p>
                <div className={s.grid}>
                  {ROOM_LANES.filter((r) => r.kind === kind).map(({ href, label }) =>
                    room === href ? (
                      <button key={href} type="button" aria-pressed onClick={닫기}>{label}</button>
                    ) : (
                      <Link key={href} href={href} replace onClick={() => 열림잡기(false)}>{label}</Link>
                    )
                  )}
                </div>
              </section>
            ))}
          </div>
        </dialog>
      )}
    </div>
  );
}
