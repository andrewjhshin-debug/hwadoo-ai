"use client";

// 운력 기록 — 형(2026-11-18): 「운력 기록하도록 하고」. 장부는 src/lib/unryeok.ts.

import { useEffect, useState } from "react";
import Link from "next/link";
import HipRoom from "@/components/HipRoom";
import s from "@/components/ext.module.css";
import { addUnryeok, loadUnryeok, removeUnryeok, unryeokHours, UNRYEOK_EVENT, type Unryeok } from "@/lib/unryeok";
import { visitDayKey } from "@/components/VisitLedger";

const WHAT = ["경내 청소", "공양간", "연등 만들기", "행사 준비", "법회 안내"];
const MARK: Record<string, string> = { "경내 청소": "掃", 공양간: "齋", "연등 만들기": "燈", "행사 준비": "事", "법회 안내": "導" };

export default function UnryeokPage() {
  const [list, setList] = useState<Unryeok[]>([]);
  const [open, setOpen] = useState(false);
  const [temple, setTemple] = useState("");
  const [what, setWhat] = useState(WHAT[0]);
  const [hours, setHours] = useState(2);
  const [day, setDay] = useState("");

  useEffect(() => {
    const read = () => setList(loadUnryeok());
    read();
    setDay(visitDayKey());
    window.addEventListener(UNRYEOK_EVENT, read);
    window.addEventListener("storage", read);
    return () => { window.removeEventListener(UNRYEOK_EVENT, read); window.removeEventListener("storage", read); };
  }, []);

  const total = unryeokHours(list);
  const ok = temple.trim().length > 0 && what.trim().length > 0 && day;

  return (
    <HipRoom here="/unryeok" lanes={false} rail="/settings">
      <div className={s.wrap}>
        <h1 className="pro-title"><Link href="/settings" aria-label="뒤로">‹</Link>운력{list.length > 0 && <span className="pro-title-em">{total}시간 · {list.length}번</span>}</h1>

        {open ? (
          <div className={s.card} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label className={s.field}>어느 절에서
              <input className={s.input} value={temple} maxLength={30} placeholder="예: 조계사" onChange={(e) => setTemple(e.target.value)} />
            </label>
            <div className={s.field}>무엇을
              <div className={s.chips}>{WHAT.map((w) => <button key={w} className={s.chip} aria-pressed={what === w} onClick={() => setWhat(w)}>{w}</button>)}</div>
              {/* 형(2026-11-26): 「무엇을에 주관식도 쓰게」 — 고른 칸이 없으면 직접 적은 말이 들어간다 */}
              <input className={s.input} style={{ marginTop: 8 }} maxLength={20} placeholder="직접 쓰기" value={WHAT.includes(what) ? "" : what} onChange={(e) => setWhat(e.target.value)} />
            </div>
            <div className={s.two}>
              <label className={s.field}>언제<input className={s.input} type="date" value={day} max={visitDayKey()} onChange={(e) => setDay(e.target.value)} /></label>
              <label className={s.field}>몇 시간
                <select className={s.input} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                  {[0.5, 1, 1.5, 2, 3, 4, 5, 6, 8].map((h) => <option key={h} value={h}>{h}시간</option>)}
                </select>
              </label>
            </div>
            <div className={s.two}>
              <button className={s.btnw} onClick={() => setOpen(false)}>그만두기</button>
              <button className={s.btn} disabled={!ok} onClick={() => { setList(addUnryeok({ day, temple, what, hours })); setOpen(false); setTemple(""); }}>남기기</button>
            </div>
          </div>
        ) : (
          <button className={s.btn} onClick={() => setOpen(true)}>운력 남기기</button>
        )}

        {list.length > 0 && (
          <div className={s.rows}>
            {list.map((u) => (
              <div key={u.id} className={s.row}>
                <span className={s.k}>{MARK[u.what] ?? "力"}</span>
                <div>{u.what}<span className={s.sub}>{u.temple} · {u.day.slice(5).replace("-", "월 ")}일{u.confirmed ? <> · <span className={s.ok}>절 확인</span></> : null}</span></div>
                <em style={{ color: "#17140f", fontWeight: 600 }}>{u.hours}시간</em>
                <button className={s.x} aria-label="지우기" onClick={() => { if (confirm("이 운력을 지울까요?")) setList(removeUnryeok(u.id)); }}>×</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </HipRoom>
  );
}
