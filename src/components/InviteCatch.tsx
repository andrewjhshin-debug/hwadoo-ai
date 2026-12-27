"use client";

// 초대 고리 받기 — ?ref= 로 들어오면 적어 두었다가, 로그인하면 한 번 서버에 알린다.
import { useEffect } from "react";
import { watchAuth } from "@/lib/sync";
import { pingLotus } from "@/components/LotusCount";
import { 공유판 } from "@/components/NativeShare";
import { auth } from "@/lib/firebase";
import { UID } from "@/lib/uid";

const KEY = "hwadu.invite-ref";

export default function InviteCatch() {
  useEffect(() => {
    try {
      const r = new URLSearchParams(location.search).get("ref");
      if (r && UID.test(r)) localStorage.setItem(KEY, r);
    } catch { /* 못 적으면 그만 */ }
    return watchAuth(async (u) => {
      let ref: string | null = null;
      try { ref = localStorage.getItem(KEY); } catch { /* */ }
      if (!u || !ref) return;
      const r = await fetch("/api/invite", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${await u.getIdToken()}` }, body: JSON.stringify({ ref }) }).catch(() => null);
      if (!r || r.status >= 500) return; // 못 닿았으면 표를 남겨 다음에 다시 — 먼저 지우면 연꽃을 잃는다
      try { localStorage.removeItem(KEY); } catch { /* */ }
      if (r.ok) pingLotus();
    });
  }, []);
  return null;
}

/** 내 초대 링크 판 */
export async function 초대하기(uid: string) {
  const 남은 = async () => {
    try {
      const r = await fetch("/api/invite", { headers: { authorization: `Bearer ${await auth.currentUser!.getIdToken()}` } });
      return r.ok ? ((await r.json()) as { left: number; of: number }) : null;
    } catch { return null; }
  };
  try {
    await 공유판({ title: "화두", text: "이 링크로 화두에 가입하면 우리 둘 다 연꽃 한 송이", url: `https://www.hwa-du.com/?ref=${encodeURIComponent(uid)}` }, { 남은 });
  } catch { /* 닫음 */ }
}
