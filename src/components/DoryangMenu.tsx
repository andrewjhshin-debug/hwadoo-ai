"use client";

// ────────────────────────────────────────────────────────────────
// ☰ 전체 메뉴 — 머리 오른쪽 세 줄을 누르면 앱의 방 전부가 한 판에 깔린다.
//
// 형(2026-11-24): 「오른쪽 위 세줄 메뉴 같은거 충분히 활용」
//                「디자인 변경 너무 말고 일단 구성만 바꿔」
//
// 머리의 我 는 아래 띠의 我 와 같은 길(/settings)이라 두 번 서 있었다.
// 그 자리에 ☰ 를 세우고, 흩어져 있던 방(내 도량 「전체 보기」, 緣 판,
// 功 줄)으로 가는 길을 여기 한 판에 모은다. 아래 띠 다섯 칸의 첫 화면
// (뜰·법당·공덕·내 도량)은 띠에 있으니 여기 다시 적지 않는다.
//
// 형(12-31): 「인스타처럼 검색해서 메뉴 찾을 수 있게 … 폰트 크기도 그렇고 이 느낌으로」 —
// 네모 칸 격자를 걷고 인스타 「설정 및 활동」 결로: 맨 위 찾기 칸, 회색 갈래 이름,
// 한자 한 글자 + 16px 이름 + ›, 갈래 사이는 굵은 띠. 방 목록과 찾는 말은 src/lib/menu.ts.
//
// 옛 「도량 한눈에」(오른쪽 아래 떠 있는 단추 + 먹빛 판)는 폰에서
// 늘 꺼져 있었다(hip.css). 그 자리를 이 판이 잇는다.
// ────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useNativeApp } from "@/components/WebOnly";
import { DONATION_URL } from "@/lib/config";
import { MENU, findRooms, type Room } from "@/lib/menu";
import { 초대하기 } from "@/components/InviteCatch";
import { watchAuth } from "@/lib/sync";
import s from "./DoryangMenu.module.css";

/** ☰ 단추와 내 정보의 찾기 칸이 쏘는 신호 — 판은 layout 에 한 번만 놓인다. 찾기로 열면 자판까지 바로 */
export const MENU_EVENT = "hwadu-menu";
export const openMenu = () => window.dispatchEvent(new CustomEvent(MENU_EVENT));
export const openMenuSearch = () => window.dispatchEvent(new CustomEvent(MENU_EVENT, { detail: "find" }));

export const FindIcon = () => <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></svg>;

export default function DoryangMenu() {
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState(false); // 찾기로 열었나 — 그러면 칸에 바로 커서
  const [q, setQ] = useState("");
  const router = useRouter();
  const here = usePathname();
  const [uid, setUid] = useState("");
  useEffect(() => watchAuth((u) => setUid(u?.uid ?? "")), []);
  const native = useNativeApp(); // 앱에선 「차 한 잔」(카카오페이 송금)을 뺀다

  // ── 뒤로가기는 판만 닫는다 ──
  // 법당·인연 판과 같은 결(hwadooLayer): 열 때 층을 하나 쌓고, popstate 가 접는다.
  // ✕·Esc 도 뒤로가기를 불러 쌓은 층을 같이 걷는다. 판 안의 길은 replace 로
  // 그 층 자리를 갈아 끼운다 — 새 방에서 뒤로 가면 판을 연 그 방으로 한 번에.
  useEffect(() => {
    const onMenu = (e: Event) => {
      if (document.querySelector(".hip-menu")) return;
      try {
        window.history.pushState({ ...window.history.state, hwadooLayer: true }, "");
      } catch {
        /* 못 쌓아도 판은 열린다 */
      }
      setQ("");
      setFind((e as CustomEvent).detail === "find");
      setOpen(true);
    };
    const onPop = () => setOpen(false);
    window.addEventListener(MENU_EVENT, onMenu);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener(MENU_EVENT, onMenu);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && window.history.back();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  // 닫혀 있을 땐 아예 그리지 않는다 — [role=dialog] 가 문서에 있기만 해도
  // 아래 띠를 끄는 규칙(globals.css)이 걸린다
  if (!open) return null;

  const close = () => window.history.back();
  const shown = ([href]: Room) => !((native || !DONATION_URL) && href === "/tea");
  const found = findRooms(q).filter(shown);
  const row = (r: Room) => {
    const [href, label, mark] = r;
    return (
      <Link
        key={href}
        href={href}
        replace
        className={s.row}
        onClick={() => setOpen(false)}
        // 판은 열렸을 때만 그려지니 주소의 # 를 읽어도 된다 — 지난 화두와 간직한 문장(#saved-sentences)을 가른다
        aria-current={href === here + window.location.hash ? "page" : undefined}
      >
        <b aria-hidden>{mark}</b>
        <span>{label}</span>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
      </Link>
    );
  };
  return (
    <div className="hip-menu" role="dialog" aria-modal="true" aria-label="전체 메뉴">
      <div className={s.top}>
        <button type="button" className={s.back} aria-label="닫기" onClick={close}>
          <svg viewBox="0 0 24 24" aria-hidden><path d="M20 12H4M11 5l-7 7 7 7" /></svg>
        </button>
        <h2>메뉴</h2>
        {uid && <button type="button" className={s.invite} onClick={() => void 초대하기(uid)}>친구 초대</button>}
      </div>
      <form
        className={s.find}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (!found[0]) return;
          setOpen(false);
          router.replace(found[0][0]);
        }}
      >
        <FindIcon />
        <input
          type="search"
          autoFocus={find}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="검색"
          aria-label="메뉴 검색"
          enterKeyHint="go"
          autoComplete="off"
          maxLength={20}
        />
        {q && <button type="button" aria-label="지우기" onClick={(e) => { setQ(""); e.currentTarget.form?.querySelector("input")?.focus(); }}><svg viewBox="0 0 24 24" aria-hidden><path d="M7 7l10 10M17 7 7 17" /></svg></button>}
      </form>
      {q.trim()
        ? <section className={s.sec}>{found.length ? found.map(row) : <p className={s.none} role="status">찾는 메뉴가 없어요</p>}</section>
        : MENU.map((g) => (
          <section key={g.title} className={s.sec}>
            <h3>{g.title}</h3>
            {g.rooms.filter(shown).map(row)}
          </section>
        ))}
    </div>
  );
}
