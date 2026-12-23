"use client";

// 신도증 한 장 — /card 와 내 도량(我) 맨 위가 같은 카드를 쓴다.
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import c from "./SindoCard.module.css";
import { loadMe, ME_EVENT } from "@/lib/me";
import { isOwner, loadMerit, MERIT_EVENT, RANKS, rankByNeed } from "@/lib/merit";
import { realmOf } from "@/lib/realm";
import { loadStore } from "@/lib/store";
import { visitDayKey } from "@/components/VisitLedger";
import { auth } from "@/lib/firebase";
import { watchAuth } from "@/lib/sync";

// 계정이 있으면 가입한 날(한국 시각), 없으면 이 기기에서 처음 온 날
const joined = () => {
  const t = auth.currentUser?.metadata.creationTime;
  return t ? new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10) : loadCard().since;
};

export const CARD_KEY = "hwadu.card.v1";
export type CardInfo = { temple: string; since: string };

export function loadCard(): CardInfo {
  try {
    const v = JSON.parse(localStorage.getItem(CARD_KEY) || "null");
    if (v && typeof v.since === "string") return { temple: String(v.temple ?? ""), since: v.since };
  } catch {}
  const fresh = { temple: "", since: visitDayKey() };
  try { localStorage.setItem(CARD_KEY, JSON.stringify(fresh)); } catch {}
  return fresh;
}

export function useSindo() {
  const [v, set] = useState({ name: "", rank: RANKS[0] as (typeof RANKS)[number], since: "", returned: 0, merit: 0 });
  useEffect(() => {
    const read = () => {
      const merit = loadMerit().total;
      const returned = loadStore().history.length;
      set({
        name: loadMe()?.name || "이름 없는 이",
        rank: isOwner() ? RANKS[RANKS.length - 1] : rankByNeed(realmOf(merit, returned).need),
        since: joined(), returned, merit,
      });
    };
    read();
    const evs = [ME_EVENT, MERIT_EVENT, "storage"];
    for (const e of evs) window.addEventListener(e, read);
    const off = watchAuth(read);
    return () => { off(); for (const e of evs) window.removeEventListener(e, read); };
  }, []);
  return v;
}

// 신꾸 — 바탕 넷만. 꾸밈은 색과 뒤에 옅게 깔린 계급 한자 하나로 끝낸다
const SKINS = [["mug", "#1c1712", "먹"], ["hanji", "#efe6d4", "한지"], ["lotus", "#f1d6da", "연꽃"], ["celadon", "#cfe0d6", "청자"]] as const;
const SKIN_KEY = "hwadu.card.skin";

export default function SindoCard() {
  const { name, rank, since, returned, merit } = useSindo();
  const [skin, setSkin] = useState("mug");
  useEffect(() => { try { setSkin(localStorage.getItem(SKIN_KEY) || "mug"); } catch {} }, []);
  const pick = (s: string) => { setSkin(s); try { localStorage.setItem(SKIN_KEY, s); } catch {} };
  // 신도 번호 — 계정(없으면 입문일)에서 늘 같은 여섯 자리
  const no = String(([...(auth.currentUser?.uid || since || "hwadu")].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7) % 900000) + 100000);
  const day = since.replaceAll("-", ". ");
  return (
    <>
    <section className={c.pass} data-skin={skin} aria-label="화두 신도증">
      <span className={c.ghost} aria-hidden>{rank.hanja}</span>
      <div className={c.top}><span>화두 신도증</span>{auth.currentUser && <span>No. {no}</span>}</div>
      <p className={c.name}><span>{name || "이름 없는 이"}</span><b className={c.badge} aria-label={rank.name}>{rank.hanja}</b></p>
      <p className={c.meta}>{day && <>{day} 입문</>}{day && returned > 0 && " · "}{returned > 0 && <>회향 {returned}</>}</p>
      <div className={c.foot}>
        <span className={c.rank}>{merit.toLocaleString("ko-KR")}<i>공덕</i></span>
        <span className={c.qr} aria-label="화두로 오는 QR">
          <QRCodeSVG value="https://www.hwa-du.com" size={64} bgColor="#ffffff" fgColor="#1a1714" />
        </span>
      </div>
    </section>
    <div className={c.skins} role="radiogroup" aria-label="신도증 바탕">
      {SKINS.map(([id, bg, ko]) => (
        <button key={id} type="button" role="radio" aria-checked={skin === id} aria-label={ko} style={{ background: bg }} onClick={() => pick(id)} />
      ))}
    </div>
    </>
  );
}

/** 다니는 절 — 누르면 그 자리가 글칸. 비어 있으면 비워 둔다(안내 글 없음) */
export function TempleRow() {
  const [temple, setTemple] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => { const read = () => setTemple(loadCard().temple); read(); }, []);
  const save = (v: string) => {
    const next = { ...loadCard(), temple: v.trim().slice(0, 20) };
    try { localStorage.setItem(CARD_KEY, JSON.stringify(next)); } catch {}
    setTemple(next.temple);
    setEditing(false);
  };
  return (
    <label className="pro-row" onClick={() => setEditing(true)} style={{ cursor: "pointer" }}>
      <b className="pro-han">寺</b><span>다니는 절</span>
      {editing
        ? <input autoFocus defaultValue={temple} maxLength={20} enterKeyHint="done" aria-label="다니는 절" placeholder="절 이름" style={{ borderBottom: "1px solid #1c1a17", textAlign: "right" }} onBlur={(e) => save(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
        : <em>{temple || "›"}</em>}
    </label>
  );
}
