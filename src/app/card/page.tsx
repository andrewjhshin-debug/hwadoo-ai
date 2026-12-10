"use client";

// 신도증 — 我 화면 맨 위와 같은 카드. 옛 길(/card)로 와도 같은 것을 본다.
import Link from "next/link";
import HipRoom from "@/components/HipRoom";
import s from "@/components/ext.module.css";
import c from "@/components/SindoCard.module.css";
import SindoCard, { TempleRow } from "@/components/SindoCard";
import Osaeksil from "@/components/Osaeksil";
import EmptyStamps from "@/components/EmptyStamps";

export default function CardPage() {
  return (
    <HipRoom here="/card" lanes={false} rail="/settings">
      <div className={`${s.wrap} ${c.page}`}>
        <h1 className="pro-title"><Link href="/settings" aria-label="뒤로">‹</Link>신도증</h1>
        <SindoCard />
        <Osaeksil />
        <EmptyStamps />
        <div className="pro-rows"><TempleRow /></div>
      </div>
    </HipRoom>
  );
}
