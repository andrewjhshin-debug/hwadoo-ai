"use client";

// 회향 팝업 — 보낼 때 「회향했습니다」, 받을 때 「회향받았습니다」.
import { useCallback, useEffect, useRef, useState } from "react";
import { auth } from "@/lib/firebase";
import { watchAuth } from "@/lib/sync";
import { HOE_EVENT, loadHoe, takeQueued } from "@/lib/hoehyang";
import { pingLotus } from "@/components/LotusCount";
import { Yeonkkot } from "@/components/icons";
import "./HoehyangPop.css";

type Kind = "sent" | "got";

export default function HoehyangPop() {
  const [shown, setShown] = useState<Kind | null>(null);
  const busy = useRef(false);
  const btn = useRef<HTMLButtonElement>(null);
  const queue = useRef<Kind[]>([]);

  const show = useCallback((k: Kind) => {
    setShown((cur) => { if (cur) { queue.current.push(k); return cur; } return k; });
  }, []);
  const close = () => setShown(queue.current.shift() ?? null);

  const sync = useCallback(async () => {
    const user = auth.currentUser;
    if (!user || busy.current) return;
    busy.current = true;
    try {
      const token = await user.getIdToken();
      const h = { authorization: `Bearer ${token}` };
      // 보낼 것이 있으면 보낸다
      while (loadHoe().queue > 0) {
        const res = await fetch("/api/hoehyang", { method: "POST", headers: { ...h, "content-type": "application/json" }, body: "{}" });
        if (!res.ok) break;
        takeQueued();
        show("sent");
      }
      // 받은 것이 있나
      const r = await fetch("/api/hoehyang", { headers: h, cache: "no-store" });
      const d = r.ok ? await r.json() : null;
      if (d?.got > 0) { pingLotus(); show("got"); }
    } catch { /* 다음 차례에 다시 */ } finally { busy.current = false; }
  }, [show]);

  useEffect(() => {
    const run = () => { void sync(); };
    const vis = () => { if (!document.hidden) run(); };
    const off = watchAuth(() => queueMicrotask(run));
    const t = window.setInterval(run, 60000);
    window.addEventListener(HOE_EVENT, run);
    document.addEventListener("visibilitychange", vis);
    return () => { off(); clearInterval(t); window.removeEventListener(HOE_EVENT, run); document.removeEventListener("visibilitychange", vis); };
  }, [sync]);

  useEffect(() => { if (shown) btn.current?.focus(); }, [shown]);

  if (!shown) return null;
  return (
    <div className="hoe-veil" onClick={close}>
      <section className="hoe-card" data-kind={shown} role="dialog" aria-modal="true" aria-labelledby="hoe-t" onClick={(e) => e.stopPropagation()}>
        <div className="hoe-ring" aria-hidden><Yeonkkot className="hoe-flower" /></div>
        <h2 id="hoe-t">{shown === "sent" ? "회향했습니다" : "회향받았습니다"}</h2>
        <p>廻向</p>
        <button ref={btn} type="button" onClick={close}>{shown === "sent" ? "닫기" : "합장"}</button>
      </section>
    </div>
  );
}
