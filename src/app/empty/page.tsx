"use client";

// ─────────────────────────────────────────────────────────────
// 비움(空) — 무지출 · 무살생.
//
// 형: 「달력처럼 한눈에, 글은 빼고」 — 잔디 심기 판 하나로 줄였다.
// 갈래는 위 알약으로 고르고, 칸을 누르면 그날이 찬다. 큰 단추는 오늘 몫.
// 「모두」는 보기만 한다 — 둘 다 채운 날은 진하게, 하나면 옅게.
//
// 점수판이 아니라 일기다. 공덕을 주지 않는다(merit.ts 를 부르지 않는다) —
// 덜어내는 자리에서 다시 모으게 하면 앞뒤가 안 맞는다.
// 장부는 emptiness.ts 가 쥐고, 여기서는 그리기만 한다.
// ─────────────────────────────────────────────────────────────

import Link from "next/link";
import EmptyStamps from "@/components/EmptyStamps";

export default function EmptyPage() {
  return (
    <div className="emp">
      <h1 className="pro-title"><Link href="/settings" aria-label="뒤로">‹</Link>비움</h1>
      <EmptyStamps open="jichul" />
    </div>
  );
}
