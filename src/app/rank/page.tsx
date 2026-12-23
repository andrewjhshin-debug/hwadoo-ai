"use client";

// ─────────────────────────────────────────────────────────────
// 순위 — 어제 가장 많이 정진한 백 사람, 반야심경을 가장 빨리 외운 백 사람.
//
// 어제를 먼저 보여 준다. 오늘은 아직 안 끝났으니 순위라 할 수 없다.
// 이름은 법명이라 부담이 없다 — 진 사람이 창피할 일이 없어야
// 다음 날 또 온다.
//
// 등수 위에 자리(位)를 얹는다. 등수 하나는 그냥 숫자지만 자리는 자리다.
// 어제의 순위로만 매기니 매일 갈리고, 갈리니까 매일 들어온다.
// 한 칸 위까지 몇 계단·공덕 얼마인지를 숫자로 박아 둔다 — 그게 손을 움직인다.
//
// 판을 열 때 내 오늘치를 한 번 올린다. 순위판에 들어와야만 오르는 것은
// 아니고(startRankSync 를 어디든 붙이면 알아서 오른다), 여기서는 방금 한
// 수행이 곧바로 반영되게 해 둔다.
// ─────────────────────────────────────────────────────────────

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { fetchRank, pushMyRank, rankDay, type RankBoard } from "@/lib/rank";
import {
  nextRealm,
  realmOf,
  realmProgress,
  REALMS,
} from "@/lib/realm";
import { loadMerit, rankByNeed } from "@/lib/merit";
import { loadStore } from "@/lib/store";

/** 두 판이 같은 줄로 그려지게 눌러 담은 한 자리 */
type Seat = { rank: number; name: string; me: boolean; text: string };

const won = (n: number) => n.toLocaleString("ko-KR");

export default function RankPage() {
  const [ready, setReady] = useState(false);
  const [merit, setMerit] = useState<RankBoard | null>(null);
  const [busy, setBusy] = useState(true);
  // undefined = 로그인 여부를 아직 모른다. 정해지기 전에 물으면
  // 토큰이 안 실려 '내 자리'가 빈 채로 온다.
  const [who, setWho] = useState<string | null | undefined>(undefined);
  // 내 쌓은 공덕 — 육도는 남과 견주는 것이 아니라 이 숫자로 정해진다
  const [merit0, setMerit0] = useState(0);
  const [returned0, setReturned0] = useState(0);
  const pushed = useRef(false);

  // 날짜와 서랍을 읽는 일은 붙고 난 뒤에 — 서버가 그린 첫 그림과 어긋나지 않게
  useEffect(() => {
    setReady(true);
    setMerit0(loadMerit().total);
    setReturned0(loadStore().history.length);
  }, []);
  useEffect(() => onAuthStateChanged(auth, (u) => setWho(u?.uid ?? null)), []);

  useEffect(() => {
    if (who === undefined) return;
    let alive = true;
    setBusy(true);

    const run = async () => {
      // 방금 한 수행이 곧바로 판에 오르게 — 한 번만 올린다
      if (who && !pushed.current) {
        pushed.current = true;
        await pushMyRank();
      }
      if (!alive) return;
      const b = await fetchRank(rankDay(1));
      if (alive) setMerit(b);
      if (alive) setBusy(false);
    };

    void run();
    return () => {
      alive = false;
    };
  }, [who]);

  if (!ready) return <div className="h-[70vh]" aria-hidden />;

  // 두 판을 한 꼴로 눌러 둔다 — 그려 내는 자리에서 갈래를 다시 따지지 않게
  const board = merit;
  const rows: Seat[] = (merit?.rows ?? []).map((r) => ({
    rank: r.rank,
    name: r.name,
    me: r.me,
    text: won(r.merit),
  }));

  const my = merit?.mine;
  const mine: Seat | null = !my
    ? null
    : {
        rank: my.rank,
        name: my.name,
        me: true,
        text: won(my.merit),
      };
  const inList = rows.some((r) => r.me);

  // ── 육도 — 남과 견주는 게 아니라 내가 쌓은 공덕이 곧 자리다 ──
  // 자리는 공덕만으로 오르지 않는다 — 회향한 화두 수도 같이 본다.
  // 서랍은 effect 에서 읽는다(서버 첫 그림과 어긋나지 않게).
  const myRealm = realmOf(merit0, returned0);
  const step = nextRealm(merit0, returned0);
  const climbed = realmProgress(merit0, returned0);

  const people = board?.people ?? 0;

  // 한 칸 오르는 데 남은 공덕

  // 형: 「이딴 말 지우고」 — 들어오면 아는 것을 적어 두지 않는다

  // 2026-12 프로 정리 — 큰 「0 명」 한자 머리·둥근 카드 여섯·금 메달 카드를 걷고 시안 B(납작한 줄)로.
  const 지금 = rankByNeed(myRealm.need);
  return (
    <div className="pro-page">
      <h1 className="pro-title"><Link href="/settings" aria-label="뒤로">‹</Link>정진 순위</h1>

      <div className="pro-figure">
        <b>{지금.hanja} {지금.name}</b>
        <small>{step ? `${rankByNeed(step.to.need).name}까지 공덕 ${won(step.left)}` : "가장 높은 자리"}</small>
        <span className="rank-bar" aria-hidden><i style={{ width: `${climbed * 100}%` }} /></span>
      </div>

      <p className="pro-sec">자리</p>
      <div className="pro-rows">
        {REALMS.map((r) => {
          const rk = rankByNeed(r.need);
          const on = myRealm.id === r.id;
          return (
            <div key={r.id} className="pro-row" data-on={on ? "1" : undefined} aria-label={`${rk.name} · 공덕 ${won(r.need)}`}>
              <span className="pro-han">{rk.hanja}</span>
              <span>{rk.name}</span>
              {on ? <em data-on="1">지금</em> : <em>{won(r.need)}</em>}
            </div>
          );
        })}
      </div>

      {/* 열 명이 안 되면 머릿수는 적지 않는다 — 「1명」은 빈 동네로 읽혔다(12-23) */}
      <p className="pro-sec">어제 순위{board && board.people >= 10 ? ` · ${won(people)}명` : ""}</p>
      {busy && !board ? (
        <p className="pro-empty">…</p>
      ) : !board ? (
        <p className="pro-empty">순위를 불러오지 못했어요</p>
      ) : rows.length === 0 ? (
        <p className="pro-empty">아직 오른 이가 없어요</p>
      ) : (
        <div className="pro-rows">
          {rows.map((r) => (
            <div key={r.rank} className="pro-row rank-row" data-me={r.me ? "1" : undefined} data-top={r.rank <= 3 ? "1" : undefined}>
              <span className="rank-no">{r.rank}</span>
              <span>{r.name}</span>
              <em>{r.text}</em>
            </div>
          ))}
          {mine && !inList && (
            <div className="pro-row rank-row" data-me="1">
              <span className="rank-no">{mine.rank}</span>
              <span>{mine.name}</span>
              <em>{mine.text}</em>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

