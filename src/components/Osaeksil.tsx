"use client";

// ─────────────────────────────────────────────────────────────
// 오색실 — 我 탭 맨 위에 한 가닥.
//
// 형: 「오색실에 텍스트 너무 많이 하지 마라, 최대한 줄이고」
// 그래서 이 카드에 글자는 **둘**뿐이다 — 「五色絲」와 소원 한 줄.
// 몇 퍼센트 닳았는지도 안 적는다. **색이 말한다.**
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useState } from "react";
import { MERIT_EVENT, loadMerit } from "@/lib/merit";
import { SIL_EVENT, 결, 닳음, 소원고치기, 실매기, 실읽기, 온날수, type 실 } from "@/lib/sil";

/**
 * 꼬인 끈 한 가닥 — 네 장을 겹쳐 두고 **닳은 만큼 갈아 낀다.**
 *
 * 처음엔 SVG 로 그렸다. 가닥은 꼬였는데 면사로는 안 보였다 — 실은 선이
 * 아니라 **보풀**이다. 형: 「실 디자인 시안만 다시 제미나이 써도 된다고」.
 * 제미나이 Pro 로 네 결을 굽고 초록을 뽑았다(_틀/chroma.mjs).
 *
 * 결 사이는 **겹쳐 녹인다** — 네 장뿐이라 그냥 갈아 끼우면 뚝뚝 끊긴다.
 * 아래 장을 깔고 위 장을 서서히 띄우면 색이 천천히 빠지는 것으로 보인다.
 */
const 결그림 = ["/obj/sil-sae.webp", "/obj/sil-baram.webp", "/obj/sil-seong.webp", "/obj/sil-cut.webp"];
/** 각 그림이 온전히 보이는 지점(닳음 0~1) */
const 결점 = [0, 0.4, 0.78, 1];

export function SilCord({ wear, className = "", srcs = 결그림 }: { wear: number; className?: string; srcs?: string[] }) {
  const w = Math.max(0, Math.min(1, wear));
  // 지금 어느 두 장 사이인가
  let k = 0;
  while (k < 결점.length - 2 && w >= 결점[k + 1]) k++;
  const 폭 = 결점[k + 1] - 결점[k];
  const 섞 = 폭 > 0 ? Math.max(0, Math.min(1, (w - 결점[k]) / 폭)) : 1;
  return (
    <span className={`hip-sil-stack ${className}`} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={srcs[k]} alt="" draggable={false} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={srcs[k + 1]} alt="" draggable={false} style={{ opacity: 섞 }} />
    </span>
  );
}

/**
 * 오색실이 무엇인가 — **두 줄.**
 *
 * 형: 「덜 오글거리게 간략하게」. 앞서 적은 「소원이 건너간다고
 * 합니다」가 그 오글거림이었다. 뜻은 끊어질 때 뜨는 願成就 가 이미
 * 지고 있다 — 여기서는 **셈만** 말한다.
 */
function 실풀이() {
  return <p className="hip-sil-why">21일 출석하면 끊어집니다. 끊어지면 소원성취!</p>;
}

export default function Osaeksil() {
  const [s, setS] = useState<실 | null>(null);
  const [총, 총잡기] = useState(0);
  const [쓰기, 쓰기잡기] = useState(false);
  const [소원, 소원잡기] = useState("");
  const [풀이, 풀이잡기] = useState(false);
  /** 소원 고치는 중인가 — 고쳐도 닳음은 안 되감긴다 */
  const [고침, 고침잡기] = useState(false);
  /** 소원이 떠 있나 — 실을 눌러야 나온다 */
  const [보임, 보임잡기] = useState(false);

  const 읽기 = useCallback(() => {
    setS(실읽기());
    총잡기(loadMerit().total);
  }, []);

  useEffect(() => {
    읽기();
    window.addEventListener(MERIT_EVENT, 읽기);
    window.addEventListener(SIL_EVENT, 읽기);
    return () => {
      window.removeEventListener(MERIT_EVENT, 읽기);
      window.removeEventListener(SIL_EVENT, 읽기);
    };
  }, [읽기]);

  // 아직 맨 적이 없다 — 한 줄짜리 들머리
  if (!s || 쓰기) {
    return (
      <div className="hip-sil hip-sil-new">
        <SilCord wear={0} className="hip-sil-cord" />
        {쓰기 ? (
          <div className="hip-sil-ask">
            <input
              autoFocus
              maxLength={20}
              value={소원}
              onChange={(e) => 소원잡기(e.target.value)}
              placeholder="소원 한 줄"
              onKeyDown={(e) => {
                if (e.key === "Enter" && 소원.trim()) {
                  실매기(소원, loadMerit().total);
                  쓰기잡기(false);
                  소원잡기("");
                }
              }}
            />
            <button
              disabled={!소원.trim()}
              onClick={() => {
                실매기(소원, loadMerit().total);
                쓰기잡기(false);
                소원잡기("");
              }}
            >
              매기
            </button>
          </div>
        ) : (
          <>
            <button className="hip-sil-go" onClick={() => 쓰기잡기(true)}>
              五色絲 · 실 받기
              <i
                role="button"
                tabIndex={0}
                aria-label="오색실이란"
                onClick={(e) => { e.stopPropagation(); 풀이잡기((v) => !v); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); 풀이잡기((v) => !v); } }}
              >
                ⓘ
              </i>
            </button>
            {풀이 && <실풀이 />}
          </>
        )}
      </div>
    );
  }

  const d = 닳음(s);
  return (
    <div className="hip-sil" data-cut={결(d) >= 5 ? "1" : undefined}>
      <p className="hip-sil-lab">
        五色絲
        <button
          type="button"
          className="hip-info-key"
          onClick={() => 풀이잡기((v) => !v)}
          aria-expanded={풀이}
          aria-label="오색실이란"
        >
          ⓘ
        </button>
      </p>
      {풀이 && <실풀이 />}
      {/* 형: 「요 동그라미쯤에 며칠째 출석인지 써 줄 수 있나」
          남은 날을 적지 않는다 — 「14일 남음」은 줄어드는 수라 오늘
          온 것이 보람으로 안 읽힌다. 쌓이는 쪽으로 적는다. */}
      <p className="hip-sil-day">{온날수(s)}일째</p>

      {/* 형: 「실 소원 눌리면 뜨도록 하자, 문장을 실 밖 아래 두지 말고」
          소원을 실 아래 늘 깔아 두니 실에 딸린 설명처럼 읽혔다.
          소원은 **실 안에 들어 있는 것**이다 — 실을 눌러야 나온다.
          연등에 매단 쪽지와 같은 결이다. */}
      <button
        type="button"
        className="hip-sil-tap"
        onClick={() => 보임잡기((v) => !v)}
        aria-label={보임 ? "소원 감추기" : "소원 보기"}
        aria-expanded={보임}
      >
        <SilCord wear={d} className="hip-sil-cord" />
        {보임 && !고침 && (
          <span
            className="hip-sil-tag"
            onClick={(e) => { e.stopPropagation(); 소원잡기(s.wish); 고침잡기(true); }}
          >
            {s.wish || "소원 적기"}
          </span>
        )}
      </button>

      {고침 && (
        <div className="hip-sil-ask">
          <input
            autoFocus
            maxLength={20}
            defaultValue={s.wish}
            onChange={(e) => 소원잡기(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { 소원고치기(소원 || s.wish); 고침잡기(false); }
              if (e.key === "Escape") 고침잡기(false);
            }}
          />
          <button onClick={() => { 소원고치기(소원 || s.wish); 고침잡기(false); }}>고침</button>
        </div>
      )}
    </div>
  );
}
