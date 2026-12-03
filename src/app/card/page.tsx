"use client";

// ─────────────────────────────────────────────────────────────
// 신도증 — 형(2026-11-18): 「모바일 신도증? 이런거 만들어주고 … 계급 좀더 선명하게」
// 앱 안의 회원증이다. 종단이 내주는 신도증이 아니라서 이름도 「화두 신도증」으로 쓴다.
// 법명·다니는 절·입문일·운력·계급을 한 장에 — 계급은 여섯 빛깔로 한눈에.
// 다니는 절과 입문일만 여기서 적는다(서랍 hwadu.card.v1, 계정에 올라간다).
// QR 은 지금은 화두로 오는 길이다. 절에서 운력을 확인해 주는 QR 은 절과 손잡은 뒤에.
// ─────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import HipRoom from "@/components/HipRoom";
import s from "@/components/ext.module.css";
import c from "./card.module.css";
import { loadMe, ME_EVENT } from "@/lib/me";
import { isOwner, loadMerit, MERIT_EVENT, RANKS, rankByNeed } from "@/lib/merit";
import { realmOf } from "@/lib/realm";
import { loadStore } from "@/lib/store";
import { loadUnryeok, unryeokHours, UNRYEOK_EVENT } from "@/lib/unryeok";
import { visitDayKey } from "@/components/VisitLedger";
import { auth } from "@/lib/firebase";

const CARD_KEY = "hwadu.card.v1";
type CardInfo = { temple: string; since: string };

function loadCard(): CardInfo {
  try {
    const v = JSON.parse(localStorage.getItem(CARD_KEY) || "null");
    if (v && typeof v.since === "string") return { temple: String(v.temple ?? ""), since: v.since };
  } catch {}
  const fresh = { temple: "", since: visitDayKey() };
  try { localStorage.setItem(CARD_KEY, JSON.stringify(fresh)); } catch {}
  return fresh;
}

export default function CardPage() {
  const [card, setCard] = useState<CardInfo | null>(null);
  const [name, setName] = useState("");
  const [rank, setRank] = useState<(typeof RANKS)[number]>(RANKS[0]);
  const [hours, setHours] = useState(0);
  const [returned, setReturned] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    const read = () => {
      setCard(loadCard());
      setName(loadMe()?.name || "이름 없는 이");
      const total = loadMerit().total;
      const ret = loadStore().history.length;
      setReturned(ret);
      setRank(isOwner() ? RANKS[RANKS.length - 1] : rankByNeed(realmOf(total, ret).need));
      setHours(unryeokHours(loadUnryeok()));
    };
    read();
    for (const e of [ME_EVENT, MERIT_EVENT, UNRYEOK_EVENT, "storage"]) window.addEventListener(e, read);
    return () => { for (const e of [ME_EVENT, MERIT_EVENT, UNRYEOK_EVENT, "storage"]) window.removeEventListener(e, read); };
  }, []);

  const saveTemple = () => {
    const next = { ...(card ?? loadCard()), temple: draft.trim().slice(0, 20) };
    try { localStorage.setItem(CARD_KEY, JSON.stringify(next)); } catch {}
    setCard(next);
    setEditing(false);
  };

  const since = card?.since.replaceAll("-", ". ") ?? "";
  // 신도 번호 — 계정(없으면 입문일)에서 늘 같은 여섯 자리
  const no = String(([...(auth.currentUser?.uid || card?.since || "hwadu")].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7) % 900000) + 100000);

  return (
    <HipRoom here="/card" lanes={false} rail="/settings">
      <div className={`${s.wrap} ${c.page}`}>
        <h1 className={c.title}>신도증</h1>
        <section className={c.pass} aria-label="화두 신도증">
          <div className={c.top}><span>話頭 · 信徒證</span><span>No. {no}</span></div>
          <span className={c.ghost} aria-hidden>{rank.hanja}</span>
          <p className={c.name}>{name || "이름 없는 이"}</p>
          <p className={c.meta}>{since && <>{since} 入門</>}{since && returned > 0 && " · "}{returned > 0 && <>回向 {returned}</>}</p>
          <div className={c.foot}>
            <span className={c.seal} aria-hidden>{rank.hanja}</span>
            <span className={c.rank}><small>{rank.name}</small>{no.replace(/(\d{3})(\d{3})/, "$1 $2")}</span>
            <span className={c.qr} aria-label="화두로 오는 QR">
              <QRCodeSVG value="https://www.hwa-du.com" size={64} bgColor="#ffffff" fgColor="#1a1714" />
            </span>
          </div>
        </section>
        <ol className={c.steps} aria-label="수행 계급">
          {RANKS.map((r) => (
            <li key={r.hanja} aria-current={r.hanja === rank.hanja ? "step" : undefined} data-reached={r.need <= rank.need}>
              <i aria-hidden>{r.hanja}</i><span>{r.name}</span>
            </li>
          ))}
        </ol>

        <div className={`${s.rows} ${c.rows}`}>
          {editing ? (
            <div className={s.row} style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
              <label className={s.field}>다니는 절
                <input className={s.input} value={draft} maxLength={20} placeholder="예: 조계사" onChange={(e) => setDraft(e.target.value)} autoFocus />
              </label>
              <div className={s.two}><button className={s.btnw} onClick={() => setEditing(false)}>그만두기</button><button className={s.btn} onClick={saveTemple}>적기</button></div>
            </div>
          ) : (
            <button className={s.row} style={{ width: "100%", border: 0, background: "none", textAlign: "left", cursor: "pointer" }} onClick={() => { setDraft(card?.temple ?? ""); setEditing(true); }}>
              <span><b className={c.ic}>寺</b>다니는 절</span><em>{card?.temple || "적기"} ›</em>
            </button>
          )}
          <Link href="/unryeok" className={s.row}><span><b className={c.ic}>力</b>운력 기록</span><em>{hours}시간 ›</em></Link>
          <Link href="/wish" className={s.row}><span><b className={c.ic}>願</b>소원</span><em>›</em></Link>
        </div>
      </div>
    </HipRoom>
  );
}
