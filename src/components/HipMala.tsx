"use client";

// ─────────────────────────────────────────────────────────────
// 염주 줄 — 앱 전체의 길. **폰에서만.**
//
// 형: 「연꽃 공양에도 탭이 보인다」 「왜 손잡고 절로만 밑에 버튼이
//      오리지날로 뜨냐」
//
// 판마다 염주를 따로 넣었더니, 아직 새로 안 짠 화면(연꽃·절로…)에서는
// 옛 탭이 그대로 떴다. 한 화면씩 고칠 일이 아니다 —
// **염주를 껍데기(layout)에 한 번만 놓고, 옛 탭은 폰에서 아예 끈다.**
// 그러면 어느 화면에 가도 아래는 늘 염주다.
//
// 형: 「정직하게 막 탭에 메뉴판에 다 두려고 하지 말고, 동영상 레퍼처럼
//      귀엽게 아기자기하게 동그란 버튼을 두든, 여러 메뉴는 내 도량에서 보든」
//
// 맞다. 알을 다섯으로 늘린 것도 결국 탭이었다. 이름만 알로 바꾼 탭.
// **알은 셋뿐이다** — 날마다 손이 가는 자리만.
//   話 화두   오늘의 물음
//   功 공덕   목탁 · 염주 · 싱잉볼
//   緣 절로   손잡고 절로 · 인연 게시판
//   我 나     그리고 나머지 전부가 이 안에 동그란 버튼으로 있다
//
// 하심 · 호흡 · 멍 · 비움 · 법당 초 · 불심 투자 — 다 내 도량 안이다.
// 하루에 한 번 갈까 말까 한 방을 아래 띠에 박아 둘 이유가 없다.
// 연꽃 공양도 오른쪽 위에 이미 있으니 알로 두지 않는다.
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import DharmaSheet from "./DharmaSheet";
import { ROOM_LANES } from "./HipLanes";
import { practiceDestination } from "@/lib/recent-practice";

export type Bead = { mark: string; name: string; href: string; also: string[] };

/** 알 넷 — `also` 는 그 알이 품는 방들(그 방에 있어도 이 알이 켜진다).
    **이 배열이 유일한 원본이다.** 쓸기(HipShell)도 여기서 읽어 간다 */
export const BEADS: Bead[] = [
  { mark: "話", name: "화두", href: "/", also: ["/my-hwadu", "/archive", "/room", "/ganhwaseon", "/masters"] },
  { mark: "堂", name: "법당", href: "/candle", also: [] },
  // 형: 「밑에 바에서 공덕이랑 인연 위치 바꿔, 인연을 가운데로」 — 話 堂 緣 功 我 (쓸기 순서도 따라간다)
  // 형: 「메인 아래 탭은 화두, 손잡고 절로(게시판)」
  // 인연 세 방(오늘의 인연 · 내 프로필 · 프로필 보기)도 緣 안이다
  {
    mark: "緣",
    name: "인연",
    href: "/gathering",
    also: ["/pilgrimage", "/gathering/yeon", "/gathering/me", "/gathering/me/view", "/gathering/alerts", "/gathering/likes", "/letters", "/go", "/moment"],
  },
  // 형: 「호흡은 왜 我로 표기되지」 — 功 줄(HipLanes)의 방은 전부 功 안이다. 목록을 손으로 따로 적지 않고 그 줄에서 읽는다
  // 검수(2026-11-24): 외우기도 수행(☰ 「수행」 칸) — 어느 알에도 없어 다섯 알이 다 꺼진 채였다
  { mark: "功", name: "공덕", href: "/moktak", also: [...ROOM_LANES.map((r) => r.href), "/tower/challenge", "/sutra"] },
  {
    mark: "我",
    // 형: 「아래탭 맨 오른쪽 앱은 연꽃공양 말고 내 도량으로」.
    // 길(href)은 처음부터 내 도량이 맞았다 — 쓸기가 딴 목록을 보고 있었을 뿐.
    // 읽어 주는 이름만 바로잡는다
    name: "나",
    href: "/settings",
    // 검수(2026-11-24): 서고·차 한 잔·운세·산신각·체험하기가 어느 알에도 없어 그 방에선 다섯 알이 다 꺼졌다
    also: ["/rank", "/empty", "/tamjinchi", "/tamjinchi/records", "/lotus", "/settings/preferences", "/about", "/terms", "/privacy", "/youth", "/card", "/wish", "/unryeok", "/pet", "/learn", "/goods", "/tea", "/draw", "/saju", "/try"],
  },
];

export function beadOf(path: string): number {
  const i = BEADS.findIndex((b) => b.href === path || b.also.includes(path));
  return i;
}

export default function HipMala() {
  const path = usePathname() ?? "/";
  const router = useRouter();
  const here = beadOf(path);
  // 형: 「가운데 눌리면 여러 메뉴」 — 가운데 緣 은 길이 아니라 법륜 판을 연다(DharmaSheet). 길이 바뀌면 접힌다
  const [판, 판잡기] = useState(false);
  const 닫기 = useCallback(() => 판잡기(false), []);
  useEffect(() => 판잡기(false), [path]);
  // 띠는 Link 가 아니라 단추라 미리 받기가 없었다 — 첫 탭이 0.8~0.9초(12-23). 한가할 때 미리 받아 둔다
  useEffect(() => {
    const t = window.setTimeout(() => BEADS.forEach((b, k) => { if (k !== 2) router.prefetch(practiceDestination(b.href)); }), 3000);
    return () => window.clearTimeout(t);
  }, [router]);

  return (
    <>
    <DharmaSheet open={판} onClose={닫기} />
    <nav className="hip-mala" aria-label="네 자리" data-sheet={판 ? "1" : undefined}>
      {/* 형이 시안 일곱 중 「라 · 뜬 알약」을 골랐다.
          실에 꿴 알 넷은 꺼진 알이 흰 바탕에 흰 알이라 **어디를 눌러야
          하는지**가 약했고, 한자가 켜진 알에만 있어 나머지 셋은 제가
          무엇인지 말하지 못했다. 흰 캡슐 하나가 떠 있고 그 안에 넷 —
          경계가 또렷하고, 넷 다 제 이름을 달고 있다. */}
      <span className="hip-mala-track">
      {BEADS.map((b, k) => (
        <button
          key={b.href}
          onClick={() => {
            if (k === 2) { 판잡기((v) => !v); return; }
            // 형: 「연꽃에서 한자 我 눌렀는데 안 가잖아」.
            // 「이 알이 켜져 있으면 갈 데가 없다」고 보고 있었다. 그런데
            // 我 알은 연꽃·하심·법당… 여덟 방을 **품는다** — 그 방에
            // 있으면 알은 켜져 있지만 아직 내 도량에 온 것은 아니다.
            // 막을 것은 **알이 같을 때**가 아니라 **길이 같을 때**다.
            // ── 같은 알을 다시 누르면 **그 갈래의 첫 화면으로** ──
            // 형: 「아래 탭 눌리면 다시 그 메인 화면으로. 인연이면 뒤로
            //      말고, 그냥 아래 탭에서 인연 눌리면 다시 게시판으로」
            //
            // 여태는 길이 같으면 아무것도 안 했다. 그런데 인연 판은
            // 글 읽기·글쓰기를 **같은 길 위에 층으로** 연다(history 층).
            // 그러니 글을 읽는 중에 緣 을 눌러도 길이 같아서 아무 일이
            // 안 일어났고, 뒤로가기로만 나올 수 있었다.
            // 길이 같으면 「첫 화면으로 돌아가라」고 알린다 — 층을 쥔
            // 쪽(게시판)이 제 층을 걷는다.
            if (path === b.href) {
              try {
                window.dispatchEvent(
                  new CustomEvent("hwadu-tab-again", { detail: b.href })
                );
              } catch {
                /* 지나간다 */
              }
              return;
            }
            try {
              window.sessionStorage.setItem(
                "hwadu.hip.swipe",
                k > here ? "next" : "prev"
              );
            } catch {
              /* 지나간다 */
            }
            router.push(k === here ? b.href : practiceDestination(b.href));
          }}
          aria-label={k === 2 ? (판 ? "닫기" : "법륜 판 열기") : b.name}
          aria-expanded={k === 2 ? 판 : undefined}
          aria-current={k === here ? "page" : undefined}
          data-on={k === here ? "1" : undefined}
          data-mid={k === 2 ? "1" : undefined}
        >
          <b>{k === 2 && 판 ? "✕" : b.mark}</b>
          {/* 형: 「C로 하되 다 한자·한글로, 가운데는 인연」 — 한자 밑에 이름, 가운데(緣)는 솟은 단추 */}
          <span>{k === 2 && 판 ? "닫기" : b.name}</span>
        </button>
      ))}
      </span>
    </nav>
    </>
  );
}
