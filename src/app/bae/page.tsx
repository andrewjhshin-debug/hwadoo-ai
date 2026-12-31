"use client";

// ─────────────────────────────────────────────────────────────
// 백팔배(百八拜) — 절 백여덟 번을 세어 주는 방.
// · 화면 가운데 큰 원이 곧 셈판이다. 일어설 때마다 한 번 누르면 하나.
// · 죽비 — 켜 두면 정해진 박자로 대나무 소리가 울리고 저절로 세어진다.
//   실제 법당에서 죽비가 절의 박자를 이끄는 것과 같은 자리.
// · 108을 채워야 나무가 나오고 공덕이 한꺼번에 쌓인다(7×108 = 756).
//   한 배마다 주면 스무 배쯤에서 그만두는 게 이득이 된다 — 그럼 백팔배가 아니다.
// · 화면이 꺼지면 셈이 끊기므로, 하는 동안 화면을 깨워 둔다(Wake Lock).
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import HipRoom from "@/components/HipRoom";
import { addMerit, loadMerit } from "@/lib/merit";
import { grantCharm } from "@/lib/charm";
import { buzz, strikeJukbi, strikeMoktak, warmJukbi } from "@/lib/sound";

const FULL = 108;
const RING = 2 * Math.PI * 132; // 진행 고리 둘레

// 몇 배마다 한 마디씩 — 지치지 않게 곁에서 세어 준다
const MARKS: Record<number, string> = {
  27: "사분의 일. 숨을 고르세요.",
  54: "반입니다. 여기서부터가 수행이에요.",
  81: "스물일곱 남았어요.",
  107: "마지막 한 배.",
};

import { makeBowSense, type BowSense, type BowSenseState } from "@/lib/bowSense";

export default function BaePage() {
  const [count, setCount] = useState(0);
  const [vol, setVol] = useState(0.8);
  const [auto, setAuto] = useState(false);
  const [spb, setSpb] = useState(4.0); // 한 배에 몇 초
  const [say, setSay] = useState("");
  const [done, setDone] = useState(false);
  const [merit, setMerit] = useState(0);

  // 몸으로 세기 — 폰을 지니고 실제로 절하면 기울기가 그 몸짓을 그린다.
  // **이게 기본이다.** 손가락으로 백여덟 번 두드리는 건 절이 아니라 터치다.
  // 「쥐고」라는 말은 안 쓴다 — 손에 쥐어야만 되는 줄 알고 접는 사람이 있었다.
  // 주머니에 넣어도, 가슴에 붙여도 똑같이 세어진다.
  const [sense, setSense] = useState<BowSenseState>("idle");
  // **켜 두겠다는 뜻**과 **실제로 읽히는가**는 다른 일이다.
  //
  // 형: 「왜 토글이 동시에 안 켜지지? 디폴트값은 애초에 몸으로 세기가
  // 켜져 있어야 한다니까」. 그동안 토글은 센서가 살아 있을 때만 켜져
  // 보였다. 그래서 컴퓨터에서는 아무리 켜도 도로 꺼진 꼴이었고,
  // 죽비와 나란히 켜 둘 수가 없었다.
  //
  // 이제 토글은 **뜻**을 보여 준다(기본 켜짐). 기기가 못 읽으면 그건
  // 아래 한 줄로 알려 주고, 셈은 죽비나 손이 맡는다.
  const [senseWanted, setSenseWanted] = useState(true);
  const [depth, setDepth] = useState(0); // 지금 얼마나 숙였나 0~1
  const senseRef = useRef<BowSense | null>(null);

  const autoRef = useRef({ on: false, spb: 4.0, vol: 0.8 });
  autoRef.current = { on: auto, spb, vol };
  const lockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => setMerit(loadMerit().total), []);

  // 한 배 — 세고, 마디마다 한 마디 건넨다.
  //
  // 공덕은 **백팔을 다 채웠을 때 한 번에** 붙는다. 예전엔 한 배마다 붙였는데,
  // 그러면 스무 배쯤 하다 그만두는 게 이득이 된다 — 제일 힘든 마지막 서른 배를
  // 건너뛰어도 손해가 없으니까. 백팔배는 백팔을 채우는 일이지 절을 세는 일이
  // 아니다. 끝까지 간 사람만 756(7×108)을 가져간다.
  // 죽비가 대신 센 배가 섞인 판 — 폰을 두기만 해도 108 이 차서 공덕 6,912 가 붙었다(12-23 2차 점검).
  // 판은 끝까지 세어 주되 공덕은 붙이지 않는다(자동 목탁과 같은 규칙)
  const 죽비셈 = useRef(false);
  const [noMerit, setNoMerit] = useState(false);
  const bow = useCallback((byJukbi = false) => {
    if (byJukbi) 죽비셈.current = true;
    setCount((n) => {
      if (n >= FULL) return n;
      const next = n + 1;
      buzz(12);
      if (MARKS[next]) {
        setSay(MARKS[next]);
        window.setTimeout(() => setSay(""), 4000);
      }
      if (next >= FULL) {
        if (죽비셈.current) setNoMerit(true);
        else {
          const r = addMerit("bow", FULL, 1); // 백팔을 한꺼번에 — 세는 단위는 「한 판」
          setMerit(r.total);
        }
        setDone(true);
        grantCharm("jeongjin"); // 끝까지 간 사람에게 정진부
        setAuto(false);
        strikeMoktak(autoRef.current.vol); // 마침은 목탁으로
      }
      return next;
    });
  }, []);

  // 죽비 — **박자만** 이끈다.
  //
  // 예전엔 죽비가 소리를 내면서 셈까지 했다. 그래서 몸으로 세기와 같이
  // 켜면 한 배에 둘이 세어 버려, 둘 중 하나를 꺼야 했다. 그런데 절할 때
  // 박자를 따라가는 것과 몸으로 세는 것은 **같이 있어야 하는 일**이다.
  // 죽비는 이제 소리만 낸다. 셈은 몸(또는 손)이 한다.
  useEffect(() => {
    if (!auto) return;
    let alive = true;
    let timer: number;
    const tick = () => {
      if (!alive || !autoRef.current.on) return;
      strikeJukbi(autoRef.current.vol);
      // 몸으로 세기가 꺼져 있으면 죽비가 대신 센다 — 손도 몸도 안 쓰는
      // 사람에게는 박자만 울리고 아무것도 안 세면 판이 안 끝난다.
      if (!senseRef.current) bow(true);
      timer = window.setTimeout(tick, autoRef.current.spb * 1000);
    };
    timer = window.setTimeout(tick, 700);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  // 죽비 음원을 미리 받아 둔다 — 첫 배가 빚은 소리로 나가지 않게.
  // 여태 들여오기만 하고 부르지는 않았다.
  useEffect(() => {
    warmJukbi();
  }, []);

  // 절하는 동안 화면이 꺼지지 않게 — 셈이 끊기면 안 된다
  useEffect(() => {
    const on = count > 0 && count < FULL;
    if (!on) return;
    let dead = false;
    navigator.wakeLock
      ?.request("screen")
      .then((l) => {
        if (dead) void l.release();
        else lockRef.current = l;
      })
      .catch(() => {});
    return () => {
      dead = true;
      void lockRef.current?.release().catch(() => {});
      lockRef.current = null;
    };
  }, [count]);

  // 몸으로 세기를 켠다. iOS 는 사람이 눌러야 권한을 물을 수 있어 단추에 물린다.
  const toggleSense = useCallback(async () => {
    if (senseRef.current) {
      senseRef.current.stop();
      senseRef.current = null;
      setSense("idle");
      return;
    }
    const s = makeBowSense({
      onBow: () => {
        strikeJukbi(autoRef.current.vol);
        bow();
      },
      onState: setSense,
      onDepth: setDepth,
    });
    senseRef.current = s;
    const ok = await s.start();
    // 못 켰으면 스위치도 꺼진 것으로 — 아이폰은 들어서자마자 켜기가 막히는데 「켜짐」으로 보여,
    // 첫 누름이 켜면서 꺼짐으로 뒤집혔다(12-31 점검)
    if (!ok) { senseRef.current = null; setSenseWanted(false); }
  }, [bow]);

  // 들어서면 **바로 켠다.** 이게 기본값이다 — 손가락으로 백여덟 번
  // 누르는 건 수행이 아니다. iOS 는 사람이 누르기 전엔 권한을 못 물으니
  // 거기서는 조용히 실패하고, 단추를 누르면 그때 물어본다.
  useEffect(() => {
    void toggleSense();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 화면을 떠나면 센서도 끈다 — 켜 둔 채 나가면 배터리만 먹는다
  useEffect(() => {
    return () => {
      senseRef.current?.stop();
      senseRef.current = null;
    };
  }, []);

  /** 지금 정말로 기울기가 읽히고 있는가 */
  const sensing = sense === "ready" || sense === "down" || sense === "calibrating";
  /** 토글에 보이는 값 — 사람이 켜 두겠다고 한 뜻 */
  const senseOn = senseWanted;

  /**
   * 눌러서 한 배 — **넓은 화면에서만.**
   *
   * 폰은 주머니에 넣고 몸으로 센다(기울기). 거기서 눌러 세게 두면
   * 백팔을 손가락으로 채우게 되고, 그러면 이 판은 절하는 자리가 아니라
   * 숫자 올리는 자리가 된다. 형: 「실제로 한 것만 재도록」.
   */
  const 손으로 = useCallback(() => {
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches) {
      setSay("몸으로 절해야 세어집니다");
      window.setTimeout(() => setSay(""), 2200);
      return;
    }
    bow();
  }, [bow]);

  const reset = () => {
    setCount(0);
    setDone(false);
    죽비셈.current = false;
    setNoMerit(false);
    setSay("");
    setAuto(false);
  };

  const left = FULL - count;
  const pct = count / FULL;

  return (
    <HipRoom here="/bae">
      {/* 옛 껍데기가 주던 것 중 **가운데로 모으는 것만** 살린다 —
          여백·폭(px-6 pb-16 max-w-xl)은 .hip-screen 이 이미 쥐고 있고,
          아래 염주 자리도 거기서 비켜 준다. */}
      <div className="flex w-full flex-col items-center">
        <p className="rise text-xs tracking-[0.5em] text-gold-soft">百八拜 · 백팔배</p>
        {/* 머리 안내 한 줄은 걷었다 — 같은 말이 아래 원 안에 상태까지 따라가며 뜬다 */}

        {/* 셈판 — 큰 원 하나가 전부다.
            형: 「백팔배는 실제로 한 것만 재도록 하자. 손으로 클릭하는
                 기능은 없이. 그럼 웹 버전만 눌러서 카운트.
                 디폴트는 모바일에서 앉았다 일어서는 거로」

            맞는 말이다. 손가락으로 백팔을 채우는 건 절이 아니다.
            **폰에서는 몸으로만 센다.** 넓은 화면(웹)에는 기울기를 읽을
            것이 없으니 거기서만 눌러서 센다 — `hidden md:block` 이 아니라
            눌림 자체를 막는다(원은 폰에서도 보여야 하니까). */}
        <button
          onClick={손으로}
          disabled={done}
          aria-label="한 배 세기"
          className="rise rise-d2 relative mt-10 block select-none outline-none disabled:cursor-default"
          style={{ WebkitTapHighlightColor: "transparent" }}
        >
          <svg viewBox="0 0 300 300" className="h-[300px] w-[300px]" aria-hidden>
            <circle cx="150" cy="150" r="132" fill="none" stroke="var(--color-ink-3)" strokeWidth="10" />
            <circle
              cx="150"
              cy="150"
              r="132"
              fill="none"
              stroke="var(--color-gold)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={RING}
              strokeDashoffset={RING * (1 - pct)}
              transform="rotate(-90 150 150)"
              style={{ transition: "stroke-dashoffset 0.35s ease-out" }}
            />
          </svg>
          {/* ── 방석 ──
              형: 「백팔배에 저 회색 방석 넣고, 동그라미 가운데 넣고 글자도
                   유지… 좀 자연스럽게」

              세워 보려고 투영 변환까지 해 봤는데 형이 「아예 정방향도
              아니고 뭐도 아니다, 원래 받은 거로 해」 했다. 맞다 — 받은
              그림이 제일 멀쩡했다.
              절하는 자리에 방석이 깔려 있는 것이니, 동그라미 **아래쪽**에
              깔고 숫자는 그 위에 선다. 글자를 가리지 않게 옅게. */}
          <img
            src="/obj/cushion.webp"
            alt=""
            aria-hidden
            draggable={false}
            /* 형이 정방향으로 새로 구워 줬다 — 비스듬히 누운 것보다
               넓적하다(1850×1189). 86% 로 두면 동그라미 밖으로 삐져나오고
               글자까지 먹는다. 안에 얌전히 앉힌다. */
            className="pointer-events-none absolute left-1/2 w-[68%] -translate-x-1/2 select-none"
            style={{ bottom: "-1%", opacity: 0.95 }}
          />
          {/* 글자는 방석 **위**에 선다 — 가운데 정렬 그대로 두면 숫자가
              방석 위에 얹혀 둘 다 안 읽힌다. 아래를 비워 위로 민다 */}
          <span className="absolute inset-0 flex flex-col items-center justify-center pb-[38%]">
            {done ? (
              <>
                {/* 동상은 걷었다 — 형: 「동상 지우고」.
                    방석 위에 금빛 동자가 서 있으니 절하는 자리가 아니라
                    진열장이 됐다. 다 돌았다는 말은 「108」 넉 자면 족하다. */}
                <span aria-hidden className="flex flex-col items-center">
                  <span className="font-serif text-[68px] font-light leading-none text-gold">
                    {FULL}
                  </span>
                  <span className="mt-3 text-[12px] tracking-[0.3em] text-gold-soft">
                    百八
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className="font-serif text-[68px] leading-none text-hanji">
                  {count}
                </span>
                <span className="mt-2 text-[12px] tracking-[0.3em] text-hanji-faint">
                  / {FULL}
                </span>
                <span className="mt-4 text-[11.5px] tracking-[0.2em] text-gold-soft">
                  {sense === "calibrating"
                    ? "선 자세를 재는 중…"
                    : sense === "down"
                      ? "일어서면 한 배"
                      : count === 0
                        ? senseOn
                          ? "절하면 세어져요"
                          : // 검수(2026-11-24): 폰에선 눌러도 안 센다(193줄) — 「눌러서」는 넓은 화면에만.
                            // hidden 이 아니라 invisible — 줄 키가 남아야 숫자가 안 튄다
                            <span className="max-md:invisible">눌러서 시작</span>
                        : `${left} 남음`}
                </span>
              </>
            )}
          </span>
        </button>

        {/* 곁에서 건네는 한 마디 */}
        <p className="mt-4 h-6 text-[12.5px] tracking-wide text-gold-soft">{say}</p>

        {done ? (
          <div className="rise mt-2 w-full max-w-sm rounded-[14px] border border-gold/40 bg-gold/10 px-5 py-5 text-center">
            {/* 마쳤다는 말과 공덕 안내 두 줄은 걷었다 — 원 안 「108」과
                맨 아래 누적 공덕, 「회향하러 가기」 단추가 이미 그 말이다 */}
            {noMerit && <p className="mb-3 text-[13px] text-hanji-dim">죽비가 센 판은 공덕이 붙지 않아요</p>}
            <div className="flex justify-center gap-2">
              <button
                onClick={reset}
                className="rounded-[10px] border border-ink-3 px-4 py-2 text-[12px] tracking-[0.15em] text-hanji-dim transition-colors hover:text-hanji"
              >
                한 번 더
              </button>
              {/* 검수(2026-11-24): 회향은 법당(/candle)에서만 돌린다 — 설정엔 돌릴 자리가 없다(settings 405줄) */}
              <Link
                href="/candle"
                className="rounded-[10px] bg-[#1c1a17] px-4 py-2.5 text-[13px] font-semibold text-white"
              >
                회향하러 가기
              </Link>
            </div>
          </div>
        ) : (
          <div className="rise rise-d3 mt-2 w-full max-w-sm space-y-4 rounded-[14px] border border-ink-3 bg-ink-2/40 px-5 py-5">
            {/* ── 몸으로 세기 ──
                손가락으로 백여덟 번 누르는 건 수행이 아니다. 폰을 지니고 실제로
                절하면 기울기가 그 몸짓을 그리니, 일어설 때마다 한 배로 친다. */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[12px] tracking-[0.2em] text-hanji-dim">
                  몸으로 세기
                </span>
                <button
                  role="switch"
                  aria-checked={senseOn}
                  aria-label="몸으로 세기"
                  onClick={() => {
                    setSenseWanted(!senseRef.current); // 뜻이 아니라 **실제로 돌고 있나**로 뒤집는다
                    void toggleSense();
                  }}
                  className={`relative h-[26px] w-[46px] rounded-full border transition-colors ${
                    senseOn ? "border-gold bg-gold" : "border-hanji-faint bg-transparent"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full transition-transform duration-200 ${
                      senseOn ? "translate-x-5 bg-ink" : "bg-hanji-faint"
                    }`}
                  />
                </button>
              </div>

              {/* 살아 있다는 표 — 숙일수록 차오른다. 이게 없으면 고장 난 줄 안다 */}
              {sensing && (
                <div className="mt-3 h-[5px] overflow-hidden rounded-full bg-ink-3">
                  <div
                    className="h-full rounded-full bg-gold transition-[width] duration-100"
                    style={{ width: `${Math.round(depth * 100)}%` }}
                  />
                </div>
              )}

              {/* 검수(2026-11-24): 폰에선 눌러도 안 센다(193줄) — 「눌러서 세어도」는 넓은 화면에만 */}
              <p className="mt-2 break-keep text-[11.5px] leading-5 text-hanji-faint">
                {!senseWanted
                  ? <span className="max-md:hidden">눌러서 세어도 됩니다.</span>
                  : sense === "denied"
                    ? <>움직임을 쓰려면 권한이 필요해요.<span className="max-md:hidden"> 눌러서 세어도 됩니다.</span></>
                    : sense === "unsupported"
                      ? // 「이 기기에서는 기울기를 못 읽어요」는 기계 설명이었다.
                        // 형: 「웹은 움직임을 못 읽어요. 눌러서 세어도 됩니다.
                        // 이런 식으로」 — 쓰는 사람의 말로 적는다.
                        // 폰 폭에선 누르기가 막혀 있다 — 「눌러서」는 넓은 화면에서만(12-23 점검)
                        <>웹은 움직임을 못 읽어요.<span className="max-md:hidden"> 눌러서 세어도 됩니다.</span></>
                      : sense === "asking"
                        ? "권한을 묻는 중…"
                      : ""}
              </p>
            </div>

            <div className="flex items-center justify-between border-t border-ink-3 pt-4">
              {/* 형: 「이 말 지워」 — 설명 없이 스위치만. 뭔지는 켜 보면 안다 */}
              <span className="text-[12px] tracking-[0.2em] text-hanji-dim">죽비</span>
              <button
                role="switch"
                aria-checked={auto}
                aria-label="죽비"
                onClick={() => setAuto((v) => !v)}
                className={`relative h-[26px] w-[46px] rounded-full border transition-colors ${
                  auto ? "border-gold bg-gold" : "border-hanji-faint bg-transparent"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full transition-transform duration-200 ${
                    auto ? "translate-x-5 bg-ink" : "bg-hanji-faint"
                  }`}
                />
              </button>
            </div>
            <label className="block">
              <span className="flex justify-between text-[11px] tracking-wide text-hanji-faint">
                <span>한 배에</span>
                <span>{spb.toFixed(1)}초</span>
              </span>
              <input
                type="range"
                min={2}
                max={8}
                step={0.5}
                value={spb}
                onChange={(e) => setSpb(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#D9B45B]"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-[11px] tracking-wide text-hanji-faint">
                <span>소리</span>
                <span>{Math.round(vol * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={vol}
                onChange={(e) => setVol(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#D9B45B]"
              />
            </label>
            {count > 0 && (
              <button
                onClick={reset}
                className="w-full rounded-[10px] border border-ink-3 py-2 text-[11.5px] tracking-[0.2em] text-hanji-faint transition-colors hover:text-hanji-dim"
              >
                처음부터
              </button>
            )}
          </div>
        )}

        <p className="mt-6 text-[11.5px] tracking-wide text-hanji-faint">
          지금까지 쌓은 공덕 {merit.toLocaleString("ko-KR")}
        </p>
      </div>
    </HipRoom>
  );
}
