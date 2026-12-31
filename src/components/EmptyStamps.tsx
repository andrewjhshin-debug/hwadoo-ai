"use client";

// 비움 도장 달력 — 무지출 · 무살생 · 절 간 날.
// 형(2026-12-11): 「신도증에 넣자」 — 신도증(我·/card) 밑과 /empty 가 같은 판을 쓴다.
// 장부는 emptiness.ts 가 쥔다. 공덕은 주지 않는다.

import "@/app/empty/empty.css";
import { useEffect, useState } from "react";
import { buzz, strikeMoktak } from "@/lib/sound";
import {
  EMPTINESSES,
  EMPTY_BY_ID,
  EMPTY_EVENT,
  dayKeyOf,
  emptyDayKey,
  hasStamp,
  loadEmpty,
  monthlyEmptiness,
  streakOf,
  toggleStamp,
  type EmptyEntry,
  type EmptyKind,
} from "@/lib/emptiness";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
type Tab = EmptyKind;

/** open — 처음부터 펼칠 갈래. 비움 화면(/empty)은 달력 보러 오는 곳이라 무지출을 펴서 연다 */
export default function EmptyStamps({ open }: { open?: EmptyKind } = {}) {
  // 서랍은 붙고 난 뒤에 연다 — 서버 그림과 어긋나면 하이드레이션이 깨진다
  const [log, setLog] = useState<EmptyEntry[] | null>(null);
  const [today, setToday] = useState("");
  const [view, setView] = useState<{ y: number; m: number } | null>(null);
  // 형(12-13): 「무지출 등 눌리면 달력 떠」 — 처음엔 접어 두고, 누른 것만 편다. 다시 누르면 접힌다
  const [tab, setTab] = useState<Tab | null>(open ?? null);

  useEffect(() => {
    const now = new Date();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(emptyDayKey());
    setView({ y: now.getFullYear(), m: now.getMonth() + 1 });
    const read = () => setLog(loadEmpty());
    read();
    // 다른 탭·다른 카드에서 적어도 이 화면이 따라오게
    window.addEventListener(EMPTY_EVENT, read);
    // 켜 둔 채 자정을 넘기면 어제 칸만 눌렸다 — 다시 볼 때 날이 바뀌었으면 오늘로 옮긴다
    let 날 = emptyDayKey();
    const 새날 = () => {
      if (document.hidden || emptyDayKey() === 날) return;
      날 = emptyDayKey();
      const d = new Date();
      setToday(날);
      setView({ y: d.getFullYear(), m: d.getMonth() + 1 });
      read();
    };
    document.addEventListener("visibilitychange", 새날);
    return () => { window.removeEventListener(EMPTY_EVENT, read); document.removeEventListener("visibilitychange", 새날); };
  }, []);

  const stamp = (kind: EmptyKind, day: string) => {
    const on = toggleStamp(kind, day);
    if (on) {
      strikeMoktak(0.5);
      buzz(10);
    }
    setLog(loadEmpty());
  };

  if (log === null || !view) {
    return <div className="emp-box" aria-hidden />;
  }

  const kind: EmptyKind | undefined = tab ?? undefined;
  const full = kind ? 1 : EMPTINESSES.length; // 이만큼 차야 진한 칸
  const marks = monthlyEmptiness(view.y, view.m, kind, log);
  const lead = new Date(view.y, view.m - 1, 1).getDay(); // 1일 앞의 빈 칸
  const thisMonth =
    today.slice(0, 7) === `${view.y}-${String(view.m).padStart(2, "0")}`;
  const filled = marks.filter((d) => d.count >= full).length;
  const streak = kind ? streakOf(kind, log) : 0;

  const move = (step: number) => {
    const t = new Date(view.y, view.m - 1 + step, 1);
    setView({ y: t.getFullYear(), m: t.getMonth() + 1 });
  };

  return (
    <div className="emp-box">

      <div className="emp-tabs rise rise-d1" role="tablist">
        {EMPTINESSES.map((e) => e.id).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className="emp-tab"
            onClick={() => setTab(tab === t ? null : t)}
          >
            {EMPTY_BY_ID[t].name}
          </button>
        ))}
      </div>

      {kind && (
      <section className="emp-card rise rise-d2">
        <header className="emp-head">
          <Arrow dir="prev" onClick={() => move(-1)} />
          <h2 className="emp-title">
            {view.y !== Number(today.slice(0, 4)) && `${view.y}년 `}{view.m}월
          </h2>
          <Arrow dir="next" onClick={() => move(1)} disabled={thisMonth} />
        </header>

        {/* 캘린이처럼 — 막대 하나와 「찬 날 / 그달 날 수」 */}
        <div className="emp-prog">
          <span className="emp-bar"><b style={{ width: `${(filled / marks.length) * 100}%` }} /></span>
          <span className="emp-n">{filled}<small> / {marks.length}</small></span>
        </div>

        <div className="emp-grid emp-week" aria-hidden>
          {WEEK.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>

        <div className="emp-grid">
          {Array.from({ length: lead }, (_, i) => (
            <span key={`b${i}`} aria-hidden />
          ))}
          {marks.map(({ day, count: c }) => {
            const key = dayKeyOf(view.y, view.m, day);
            const level = c >= full ? "full" : c > 0 ? "part" : "none";
            return (
              <button
                key={key}
                onClick={kind ? () => stamp(kind, key) : undefined}
                // 형: 「달력에 표기만, 하루 지나면 못 고침」 — 무지출·무살생은 오늘 칸만.
                // 절 간 날은 다녀온 뒤에 적는 일이라 지난 날도 찍힌다(형 12-11 「할 수 있게」)
                disabled={!kind || key > today || (kind !== "jeol" && key !== today)}
                aria-label={`${view.m}월 ${day}일${c > 0 ? " 비움" : ""}`}
                className="emp-cell"
                data-level={level}
                data-today={key === today || undefined}
                data-future={key > today || undefined}
              >
                {/* 찬 날은 인주 도장 — 기울기는 날짜로 정해 늘 같은 자리에 */}
                {c >= full ? <span className="emp-seal" style={{ ["--r" as string]: `${-18 + ((day * 37) % 22)}deg` }}>{day}</span> : day}
              </button>
            );
          })}
        </div>

        {/* 「N일 · N일째」 줄은 걷었다 — 형: 「이딴 말 지우고」 */}
      </section>
      )}

    </div>
  );
}

function Arrow({
  dir,
  onClick,
  disabled,
}: {
  dir: "prev" | "next";
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={dir === "prev" ? "지난 달" : "다음 달"}
      className="emp-arrow"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d={dir === "prev" ? "M14.5 6 8.5 12l6 6" : "M9.5 6l6 6-6 6"} />
      </svg>
    </button>
  );
}
