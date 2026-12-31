"use client";

// ─────────────────────────────────────────────────────────────
// 나 — 폰 판. 我(아).
//
// 형: 「쳐내야 할 아주 당장 필요 없는 기능은 빼고 핵심만」
//     「텍스트는 아예 거의 다 줄여버려. 의미 정보가 전달되도록만 하고
//      나머지 다 지우고」
//     「오리지날을 답습할 필요조차 없다」
//
// 옛 내 도량은 한 스크롤에 열다섯 덩이였다 — 마이페이지 + 앱 런처 +
// 설정 + 약관. 폰에서 그걸 다 펴 둘 이유가 없다.
//
// **남긴 것 넷.** 이름 · 자리 · 쌓은 것 · 무엇을 몇 번.
// 나머지(부적·이달의 마음·우리 절·알림·약관·서비스 격자…)는 전부
// 「⋯」 하나 뒤로 내렸다. 지운 것은 없다 — 한 겹 아래로 갔을 뿐이다.
//
// 글자도 깎았다. 「지금까지 쌓은 공덕」 → 「功德」. 「사미까지 공덕 432」 →
// 실 한 올과 「沙 432」. 뜻은 남기고 말은 지운다.
// ─────────────────────────────────────────────────────────────

import SindoCard, { TempleRow } from "@/components/SindoCard";
import Osaeksil from "@/components/Osaeksil";
import EmptyStamps from "@/components/EmptyStamps";
import { useEffect, useState } from "react";
import { isAdminAccount } from "@/lib/config";
import { watchAuth } from "@/lib/sync";
import Link from "next/link";
import "./preferences/preferences.css";
import HipShell from "@/components/HipShell";
import { FindIcon, openMenuSearch } from "@/components/DoryangMenu";
import menu from "@/components/DoryangMenu.module.css";
import LawLine from "@/components/LawLine";
import HipTop from "@/components/HipTop";
import HipHeader from "@/components/HipHeader";
import HwaduBrand from "@/components/HwaduBrand";

import { getLotus } from "@/lib/dm";
import { LOTUS_EVENT } from "@/components/LotusCount";

export type HipMeProps = {
  /** 법명 */
  name: string;
  /** 지금 자리의 한자 · 이름 */
  rank: { hanja: string; name: string };
  /** 여섯 자리 — 지나온 곳(got)과 지금(here). 한글 이름도 같이 적는다.
      형: 「법명 아래 바로 계급도 죽죽죽 부처까지 나오고
           그 아래 동자 사미 … 부처 이렇게 적어주자 한글로」 */
  seats: { hanja: string; name: string; need: number; got: boolean; here: boolean }[];
  /** 다음 자리까지 0~100 */
  pct: number;
  /** 다음 자리 한자 · 남은 공덕 · 모자란 화두 수. 꼭대기면 null.
      자리는 공덕만으로 안 오른다 — 「沙 0」 만 뜨면 왜 안 오르는지 알 수 없다 */
  next: { hanja: string; left: number; need: number } | null;
  merit: number;
  /** 무엇을 몇 번 — 많이 한 것부터 넉 장만 */
  hits: { label: string; n: number }[];
  /** 도량 안내 · 사업자 정보 — 법으로 두어야 하는 것들 */
  law: {
    links: { href: string; label: string }[];
    ask: string;
  };
  /** 접었다 펴는 두 자리 — 안에 들어갈 것은 부모가 그려 준다 */
  charms: React.ReactNode;
  /** 검수(2026-11-24): 푸시를 못 받는 기기(앱 WebView)면 null — 鐘 접이를 안 그린다.
      settings 칸은 걷었다 — 여기서 그린 적이 없는 죽은 칸이었다(설정은 /settings/preferences) */
  bells: React.ReactNode;
  /** 계정 — 로그인·로그아웃. **접지 않는다.**
      폰에서 계정 칸이 영구히 숨겨져 있어서 형이 「로그인 기능 빵났다」고
      했다. 옛 머리띠(☰)까지 끄면서 마지막 길도 막혔었다.
      숨길 것이 아니라 보이는 자리에 둔다 */
  account: React.ReactNode;
  /** 승인 기다리는 화두 수 — 뒷방 계정의 대시보드 들머리에 얹는다 */
  pendingCount?: number | null;
  /** 아직 안 들어왔나 — 그러면 계정 칸을 **맨 위로** 올린다.
      형: 「로그인도 지금 안 돼. 로그인이 제일 시급」.
      단추는 있었다. 동그라미 스물여섯 개 아래, 1,098px 지점에 있었다 —
      찾을 수 없으면 없는 것과 같다 */
  guest: boolean;
  guestPending?: boolean;
  /** 서비스 전부 — 형: 「서비스 다 넣어주고」. 한자 한 글자와 이름 */
  services: { href: string; mark: string; label: string }[];
  /** 법명 고치기 — 맞으면 null, 어긋나면 까닭을 돌려준다 */
  onRename: (next: string) => string | null;
  /** 법명 다시 뽑기 */
  onReroll: () => void;
  /** 적는 동안 미리 살펴 주는 검사 */
  nameProblem: (raw: string) => string | null;
  /** 음양 — 형: 「남자면 양 여자면 음, 그거 버튼 넣자」.
      고르면 법명 글자 수가 따라 바뀐다(陽 두 자 · 陰 세 자) */
};


export default function HipMe({
  name,
  hits,
  law,
  account,
  pendingCount = null,
  guest,
  guestPending,
  onRename,
  onReroll,
  nameProblem,
}: HipMeProps) {
  // 뒷방 계정인가 — 상황판 들머리를 그릴지 가른다.
  // 부모가 안 넘겨 주므로 여기서 직접 본다(서버 그림과 어긋나지 않게
  // 첫 그림에서는 false, 인증이 잡힌 뒤에 켠다)
  const [뒷방, 뒷방잡기] = useState(false);
  useEffect(() => watchAuth((u) => 뒷방잡기(!!u && isAdminAccount(u))), []);

  // 법명 고치기 — 그 자리에서 편다. 화면을 옮기지 않는다
  /** 공덕 알약 — 접힌 것이 기본. 형: 「동그라미들 접었다 펼치기 기능 둬」 */
  const [openHits, setOpenHits] = useState(false);
  /** 접었을 때 보일 것 — 형: 「이거 3개까지만 나오고 나머진 접고」.
      한 것만 남겼더니 아홉 줄이 되어 여전히 화면을 먹었다. **가장 많이 한
      셋**이면 족하다 — 내 살림이 무엇인지는 그 셋이 이미 말한다.
      (hits 는 많이 한 것부터 정렬되어 온다) */
  const foldedHits = hits.slice(0, 3);

  // 연꽃 잔고 — 들어온 사람만. 모르면 비워 둔다(0 이라고 적으면 '없다'가 된다)
  const [lotus, setLotus] = useState<number | null>(null);
  useEffect(() => {
    const read = () => { void getLotus().then(setLotus).catch(() => setLotus(null)); };
    const off = watchAuth((u) => (u ? read() : setLotus(null)));
    window.addEventListener(LOTUS_EVENT, read);
    return () => { off(); window.removeEventListener(LOTUS_EVENT, read); };
  }, []);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name);
  const [err, setErr] = useState<string | null>(null);
  const open = () => {
    setDraft(name);
    setErr(null);
    setEditing(true);
  };
  const save = () => {
    const bad = onRename(draft);
    if (bad) {
      setErr(bad);
      return;
    }
    setEditing(false);
  };

  return (
    <HipShell here="/settings">
    {/* hip-screen-scroll — 이 판은 내용이 길어 세로로 흐른다.
        형: 「내 도량에서 위 아래 스크롤이 안되노 고치고」.
        판(.hip-screen)은 fixed·overflow:hidden 이고 body 도 overflow:hidden 이라,
        안에 통을 하나 만들어 주지 않으면 화면에 스크롤할 자리가 아예 없다. */}
    <div className="hip-screen hip-screen-scroll">
      <span aria-hidden className="hip-bloom hip-bloom-a" />
      <span aria-hidden className="hip-bloom hip-bloom-b" />

      <HipHeader>
        <HwaduBrand />
        {/* 여기는 이미 내 도량이니 我 단추는 숨긴다 */}
        <HipTop />
      </HipHeader>

      <div className="hip-screen-mid">
        {/* 형(2026-12-04): 「여기에 바로 신도증이 뜨도록 … 신도증 밑에 오색실」
            「메뉴는 오른쪽 위 세 줄에 다 밀어 넣으면 깔끔」 「적기 > 이딴 말 필요 없어」.
            신도증 한 장 · 오색실 · 내 것 석 줄. 방으로 가는 길은 ☰ 가 맡는다. */}
        <div className="me">
        {/* 손님이면 여기 — 맨 위. 들어온 뒤에는 맨 아래로 내린다 */}
        {guest && <div className="hip-account hip-account-top" style={guestPending ? { visibility: "hidden" } : undefined}>{account}</div>}

        {/* 형(12-31): 「인스타처럼 내 정보에서도 검색해서 메뉴 찾을 수 있게」 — 누르면 ☰ 판이 커서까지 놓고 열린다 */}
        <button type="button" className={menu.find} onClick={openMenuSearch} aria-label="메뉴 검색"><FindIcon />검색</button>

        <SindoCard />
        <Osaeksil />
        <EmptyStamps />

        <div className="pro-rows">
          {editing ? (
            <div className="pro-row me-edit">
              <b className="pro-han">法</b>
              <input
                autoFocus
                value={draft}
                maxLength={8}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setErr(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") save();
                  if (e.key === "Escape") setEditing(false);
                }}
                aria-label="법명"
              />
              <button type="button" onClick={() => { onReroll(); setEditing(false); }} aria-label="법명 다시 뽑기">↻</button>
              <button type="button" onClick={() => setEditing(false)} aria-label="그만두기">✕</button>
              <button type="button" onClick={save} className="me-ok">확인</button>
            </div>
          ) : (
            <button type="button" className="pro-row" onClick={open} aria-label="법명 고치기">
              <b className="pro-han">法</b><span>법명</span><em>{name}</em>
            </button>
          )}
          <TempleRow />
          <Link href="/lotus" className="pro-row">
            <b className="pro-han">蓮</b><span>연꽃</span><em>{lotus === null ? "" : `${lotus.toLocaleString("ko-KR")}송이`}</em><i aria-hidden>›</i>
          </Link>
          {/* 알림(예불 종)도 여기 — 한 곳에서 켜고 끈다 */}
          <Link href="/settings/preferences" className="pro-row">
            <b className="pro-han">設</b><span>설정</span><em /><i aria-hidden>›</i>
          </Link>
        </div>
        {(err ?? (editing ? nameProblem(draft) : null)) && (
          <p className="pro-note" data-bad>{err ?? nameProblem(draft)}</p>
        )}

        {/* 무엇을 몇 번 — 가장 많이 한 셋, 나머지는 ＋ 뒤에 */}
        <div className="hip-me-hits" data-open={openHits ? "1" : undefined}>
          {(openHits ? hits : foldedHits).map((h) => (
            <span key={h.label}>
              {h.label} <b>{h.n.toLocaleString("ko-KR")}</b>번
            </span>
          ))}
          {hits.length > foldedHits.length && (
            <button
              type="button"
              className="hip-hits-more"
              onClick={() => setOpenHits((v) => !v)}
              aria-expanded={openHits}
              aria-label={openHits ? "접기" : `나머지 ${hits.length - foldedHits.length}가지 펼치기`}
            >
              {openHits ? "접기" : "더보기"}
            </button>
          )}
        </div>

        {/* ── 서비스 전부 — 동그란 버튼으로 ──
            형: 「정직하게 막 탭에 메뉴판에 다 두려고 하지 말고, 동영상
            레퍼처럼 귀엽게 아기자기하게 동그란 버튼을 두든, 여러 메뉴는
            내 도량에서 보든」 「서비스 다 넣어주고」.
            여섯만 두었더니 나머지로 가는 길이 아예 없었다 — 옛 머리띠를
            끄면서 ☰ 서랍까지 사라졌으니 여기가 유일한 문이다.
            글자는 한 줄, 그림은 한자 한 글자. */}

        {/* ── 계정 ──
            형: 「왜 로그인 기능이 없냐 어디서 로그인해」 「로그인 기능
            빵났다」. 폰에서 이 칸이 영구히 숨겨져 있었다(meMore 를 켜는
            곳이 파일 어디에도 없었다). 옛 머리띠를 끄면서 ☰ 서랍이라는
            마지막 길까지 막혔다. **접지 않고** 여기 둔다. */}
        {!guest && <div className="hip-account">{account}</div>}

        {/* 관리자 전용: 대시보드는 매출, 뒷방은 화두·승인 관리. */}
        {뒷방 && (
          <div className="hip-me-back">
            <a className="hip-me-desk hip-admin-finance" href="/desk">
              <b>대시보드</b>
            </a>
            <a className="hip-me-desk hip-admin-content" href="/admin">
              <b>뒷방</b>
              {pendingCount !== null && pendingCount > 0 && <span>{pendingCount}</span>}
            </a>
          </div>
        )}

        {/* ── 도량 안내와 사업자 정보 ──
            리뉴얼이 웹까지 덮으면서 아래 띠(footer)가 통째로 가려졌다 —
            .hip-screen 이 fixed inset-0 로 화면을 덮기 때문이다. 그 바람에
            이용약관·개인정보·사업자 정보로 가는 길이 **앱 어디에도 없어졌다.**
            전자상거래법 제10조는 이것을 볼 수 있게 두라고 한다.
            눈에 안 걸리게, 그러나 반드시 닿게 — 맨 아래 옅은 한 줄. */}
        <div className="hip-law">
          <p>
            {law.links.map((l) => (
              <a key={l.href} href={l.href}>
                {l.label}
              </a>
            ))}
            <a href={law.ask} target="_blank" rel="noopener noreferrer">문의</a>
          </p>
          <LawLine links={false} />
        </div>
        </div>
      </div>

    </div>
    </HipShell>
  );
}
