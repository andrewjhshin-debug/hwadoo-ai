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
        // 검색·남의 링크로 바로 들어온 손님은 back 이 사이트 밖이다 — 그땐 fallback 으로.
        // canGoBack 은 우리 사이트 안의 앞 화면이 있을 때만 참이다(referrer 는 앱 안 이동을 몰라 못 쓴다)
        const nav = (window as { navigation?: { canGoBack: boolean } }).navigation;
        if (nav ? nav.canGoBack : window.history.length > 1) {
          e.preventDefault();
          router.back();
        }
      }}
    >
      ‹
    </Link>
  );
}
