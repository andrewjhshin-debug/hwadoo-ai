"use client";

// ────────────────────────────────────────────────────────────────
// 홈 화면에 담기 배너 — 화면 아래(모바일 탭바 위)에 낮게 깔려
// "화두를 홈 화면에 앱처럼 담을까요?" 하고 조용히 묻는다.
// · 이미 앱으로 열렸으면(standalone) 절대 보이지 않는다.
// · 첫 화두를 받은 사람에게, 딱 한 번만 묻는다(12-30) — 처음 온 사람 앞을 막고, 올 때마다 다시 떴다.
//   그 뒤로 담고 싶으면 설정 「홈 화면에 추가」.
// · [담기]: 받아 둔 프롬프트가 있으면 열고, 아이폰이면 사파리 안내로,
//   둘 다 아니면 브라우저 메뉴 안내로 얼굴을 바꾼다.
// · 마운트 1.5초 뒤 스르륵 올라온다 — 첫 화면을 방해하지 않는 때를 고른다.
// ────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import { loadStore } from "@/lib/store";
import { 남의앱 } from "@/lib/sync";
import { canInstall, isInstalledHere, isIOS, isStandalone, onInstallChange, promptInstall } from "@/lib/install";

// 한 번 떴다는 표 — 다시는 묻지 않는다
const LATER_KEY = "hwadoo-install-done";

// 배너의 얼굴 — 묻기 / 아이폰 안내 / 브라우저 메뉴 안내
type Phase = "ask" | "ios" | "manual";

export default function InstallBanner() {
  const [phase, setPhase] = useState<Phase | null>(null); // null 이면 그리지 않는다
  const [shown, setShown] = useState(false); // 스르륵 등장의 스위치
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setReady(canInstall());
      if (isStandalone()) setPhase(null);
    };
    refresh();
    return onInstallChange(refresh);
  }, []);

  // 배너가 떠 있는 동안 몸통에 표를 남긴다 — 사유의 방 FAB 와 스크롤
  // 바닥 여백이 이 표를 보고 배너 높이만큼 비켜선다 (globals.css 참조)
  useEffect(() => {
    if (phase) document.body.dataset.installBanner = "1";
    else delete document.body.dataset.installBanner;
    return () => {
      delete document.body.dataset.installBanner;
    };
  }, [phase]);

  useEffect(() => {
    // 이미 손안에 있으면 묻지 않는다
    if (isStandalone()) return;
    // 카톡·인스타 안 브라우저에선 담을 길이 없다 — 「사파리 공유 단추」는 틀린 안내였다
    if (남의앱()) return;
    // 화두를 받아 본 적이 없거나 이미 물었으면 조용히 있는다
    const 서랍 = loadStore();
    if (!서랍.current && !서랍.received && !서랍.history.length) return;
    try {
      if (localStorage.getItem(LATER_KEY)) return;
    } catch {
      return; // 저장소가 막힌 브라우저 — 물었는지 못 적으니 안 묻는다
    }
    let 살아있음 = true;
    let t = 0;
    // 크롬으로 열었지만 **이미 깔려 있는** 폰 — 거기선 설치 신호가 안 와서
    // 띠가 「설치 방법」으로 주저앉고, 사람은 「설치가 안 된다」고 읽는다.
    // 깔려 있으면 띠 자체를 안 띄운다.
    void isInstalledHere().then((깔림) => {
      if (!살아있음 || 깔림) return;
      setPhase("ask");
      t = window.setTimeout(() => {
        setShown(true);
        try { localStorage.setItem(LATER_KEY, "1"); } catch { /* 다음에 한 번 더 뜰 뿐 */ }
      }, 1500);
    });
    return () => {
      살아있음 = false;
      window.clearTimeout(t);
    };
  }, []);

  const close = () => setPhase(null);

  // [담기] — 프롬프트가 잡혀 있으면 열고, 아니면 형편에 맞는 안내로 바꾼다
  const handleInstall = async () => {
    if (canInstall()) {
      setBusy(true);
      try {
        const outcome = await promptInstall();
        if (outcome === "accepted") close();
        else if (outcome === "unavailable") setPhase(isIOS() ? "ios" : "manual");
      } finally {
        setBusy(false);
      }
    } else if (isIOS()) {
      setPhase("ios");
    } else {
      setPhase("manual");
    }
  };

  if (!phase) return null;

  return (
    <div
      role="region"
      aria-label="홈 화면에 담기 안내"
      /* install-banner — 리뉴얼 판이 이 표를 보고 제 바닥을 그만큼 비운다.
         이 띠는 #scroll-box 바깥이라 z-40 인데도 판(.hip-screen, z-60)을
         **덮는다** — 판의 z 는 z-1 통 안에 갇힌 값이라 밖에서는 안 통한다.
         그래서 z 로 겨루지 않고 **자리를 나눈다**: 띠는 염주 위로 올라가고,
         판은 띠 높이만큼 아래를 비운다. 실제로 형이 「새 화두 받기」를
         눌러도 아무 일이 없던 까닭이 이것이었다 — 단추가 띠 밑에 있었다. */
      className={`install-banner fixed inset-x-0 bottom-[76px] z-40 border-t border-ink-3 bg-ink-2/95 backdrop-blur transition-all duration-700 ease-out motion-reduce:transition-none md:bottom-0 ${
        shown
          ? "install-banner-on translate-y-0 opacity-100"
          : "pointer-events-none translate-y-6 opacity-0"
      }`}
    >
      <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-4 px-5 py-3">
        {phase === "ask" ? (
          <>
            <p className="break-keep text-[13px] leading-6 text-hanji-dim">
              화두를 홈 화면에 앱처럼 담을까요?
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={handleInstall}
                disabled={busy}
                className="rounded-[10px] bg-[#1c1a17] font-semibold text-white px-4 py-2 text-[13px] disabled:opacity-50"
              >
                {busy ? "여는 중…" : ready ? "앱 설치" : "설치 방법"}
              </button>
              <button
                onClick={close}
                className="rounded-[10px] px-3 py-2 text-[12px] tracking-[0.15em] text-hanji-faint transition-colors hover:text-hanji-dim"
              >
                다음에
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="break-keep text-[12px] leading-6 text-hanji-dim">
              {phase === "ios" ? (
                <>
                  사파리 공유 단추 → &lsquo;홈 화면에 추가&rsquo;를 누르면
                  앱처럼 담깁니다.
                </>
              ) : (
                <>
                  카카오톡·네이버 안에서 열었다면 먼저 Chrome 또는 삼성 인터넷으로 열어 주세요.
                  브라우저 메뉴(⋮)의 &lsquo;앱 설치&rsquo; 또는 &lsquo;홈
                  화면에 추가&rsquo;를 누르면 담깁니다.
                </>
              )}
            </p>
            {ready && (
              <button onClick={handleInstall} disabled={busy} className="shrink-0 rounded-[10px] bg-[#1c1a17] font-semibold text-white px-4 py-2 text-[13px]">
                {busy ? "여는 중…" : "앱 설치"}
              </button>
            )}
            <button
              onClick={close}
              className="shrink-0 rounded-[10px] border border-ink-3 px-4 py-2 text-[12px] tracking-[0.15em] text-hanji-dim transition-colors hover:text-hanji"
            >
              알겠습니다
            </button>
          </>
        )}
      </div>
    </div>
  );
}
