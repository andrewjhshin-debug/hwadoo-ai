"use client";

// 회향 팝업 — 보낼 때 「회향했습니다」, 받을 때 「회향받았습니다」.
import { useCallback, useEffect, useRef, useState } from "react";
import { auth } from "@/lib/firebase";
import { watchAuth } from "@/lib/sync";
import { HOE_EVENT, hoeWait, hoeWaiting, loadHoe, takeQueued } from "@/lib/hoehyang";
import { pingLotus } from "@/components/LotusCount";
import { Yeonkkot } from "@/components/icons";
import "./HoehyangPop.css";

type Delivery = { sent: number; received: number };
// 서버 dayKey 와 같은 날(KST)
const kstDay = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

export default function HoehyangPop() {
  const [notice, setNotice] = useState<Delivery | null>(null);
  const busy = useRef(false);
  // 받을 사람이 없으면(none) 5분 쉰다 — 목탁 칠 때마다 줄을 읽지 않게
  const rest = useRef({ uid: "", until: 0 });

  const sync = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || busy.current) return;
    busy.current = true;
    const delivered: Delivery = { sent: 0, received: 0 };
    try {
      const token = await user.getIdToken();
      const h = { authorization: `Bearer ${token}` };
      // 보낼 것이 있으면 보낸다
      while (auth.currentUser === user && loadHoe().queue > 0 && !(rest.current.uid === user.uid && Date.now() < rest.current.until) && !hoeWaiting(user.uid, kstDay())) {
        const res = await fetch("/api/hoehyang", { method: "POST", headers: { ...h, "content-type": "application/json" }, body: "{}" });
        const result = await res.json().catch(() => ({}));
        if (result.reason === "cap") { hoeWait(user.uid, String(result.day ?? kstDay())); break; }
        if (result.reason === "none") { rest.current = { uid: user.uid, until: Date.now() + 5 * 60000 }; break; }
        if (!res.ok || result.delivered !== true) break;
        // 서버가 이미 보냈다 — 그 사이 계정이 바뀌어도 줄에서는 뺀다(안 빼면 다음에 또 보낸다)
        takeQueued();
        if (auth.currentUser !== user) break;
        delivered.sent += 1;
      }
      // 받은 것이 있나 — 화면이 숨어 있으면 안 읽는다(읽으면 비워져서 알림을 못 본다)
      if (auth.currentUser !== user || document.hidden) return;
      const r = await fetch("/api/hoehyang", { headers: h, cache: "no-store" });
      const d = r.ok ? await r.json() : null;
      if (auth.currentUser === user && d?.got > 0) { pingLotus(); delivered.received = d.got; }
    } catch { /* 다음 차례에 다시 */ } finally {
      busy.current = false;
      if (auth.currentUser === user && (delivered.sent || delivered.received)) {
        setNotice(delivered);
      }
    }
  }, []);

  useEffect(() => {
    const run = () => { void sync(); };
    const vis = () => { if (!document.hidden) run(); };
    const off = watchAuth(() => { setNotice(null); queueMicrotask(run); });
    const t = window.setInterval(vis, 600000); // 사람이 몰려도 서버가 버티게 — 10분, 숨은 화면은 쉼
    window.addEventListener(HOE_EVENT, run);
    document.addEventListener("visibilitychange", vis);
    return () => { off(); clearInterval(t); window.removeEventListener(HOE_EVENT, run); document.removeEventListener("visibilitychange", vis); };
  }, [sync]);

  useEffect(() => {
    if (!notice) return;
    // 숨은 화면에서 뜬 알림은 본 적이 없다 — 화면이 다시 보일 때부터 센다
    let timer = 0;
    const start = () => { if (!document.hidden && !timer) timer = window.setTimeout(() => setNotice(null), 5200); };
    start();
    document.addEventListener("visibilitychange", start);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", start); };
  }, [notice]);

  return (
    <div className="hoe-status" role="status">
      {notice && <div className="hoe-toast">
        <Yeonkkot className="hoe-flower" />
        <div>
          {notice.sent > 0 && <p>도반에게 연꽃 {notice.sent}송이를 회향했어요</p>}
          {notice.received > 0 && <p>도반이 회향한 연꽃 {notice.received}송이가 도착했어요</p>}
        </div>
      </div>}
    </div>
  );
}
