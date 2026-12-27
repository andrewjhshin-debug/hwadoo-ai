"use client";

// 남은 시간을 1초마다 세는 조각 — **이 조각만** 다시 그린다.
// 화면 전체의 상태로 세면 1초마다 첫 화면이 통째로 다시 그려졌다(12-27).
import { useEffect, useState, type ReactNode } from "react";

export default function Ticking({ until, children }: { until: number; children: (left: number) => ReactNode }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, until - Date.now()));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [until]);
  return children(left);
}
