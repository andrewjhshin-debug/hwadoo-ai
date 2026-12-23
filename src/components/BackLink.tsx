"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/** 방 제목의 ‹ — 온 길로 돌아간다. 주소로 바로 들어왔으면 fallback 으로.
 *  (예전엔 모두 /settings 고정이라 ☰ 로 들어온 방에서 ‹ 와 폰 뒤로가기가 서로 다른 데로 갔다) */
export default function BackLink({ fallback = "/settings" }: { fallback?: string }) {
  const router = useRouter();
  return (
    <Link
      href={fallback}
      aria-label="뒤로"
      onClick={(e) => {
        if (window.history.length > 1) {
          e.preventDefault();
          router.back();
        }
      }}
    >
      ‹
    </Link>
  );
}
