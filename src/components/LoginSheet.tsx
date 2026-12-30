"use client";
// 로그인 판 — askLogin() 이 부르면 뜬다. layout 에 한 번만 놓인다.
// <dialog> 라 어느 판 위에서도 맨 위에 서고(z 다툼 없음) 초점·Esc 를 브라우저가 맡는다.
import { useCallback, useEffect, useRef, useState } from "react";
import SocialLogin from "@/components/SocialLogin";
import { LOGIN_EVENT, type LoginAsk } from "@/lib/askLogin";
import { watchAuth } from "@/lib/sync";
import s from "./LoginSheet.module.css";

export default function LoginSheet() {
  const [ask, setAsk] = useState<LoginAsk | null>(null);
  const cur = useRef<LoginAsk | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  // 폰 뒤로가기는 판만 닫는다 — Confirm 과 같은 결(열 때 층 하나, popstate 가 답을 돌려준다)
  const layered = useRef(false);
  const answer = useRef(false);

  const settle = useCallback((ok: boolean) => {
    cur.current?.done(ok);
    cur.current = null;
    setAsk(null);
  }, []);
  const close = useCallback((ok: boolean) => {
    if (!cur.current) return;
    if (!layered.current) { settle(ok); return; }
    answer.current = ok;
    window.history.back();
  }, [settle]);

  useEffect(() => {
    const onAsk = (e: Event) => {
      cur.current?.done(false); // 앞선 물음이 남아 있으면 매듭짓는다
      cur.current = (e as CustomEvent<LoginAsk>).detail;
      if (!layered.current) {
        try { window.history.pushState({ ...window.history.state, hwadooLayer: true }, ""); layered.current = true; } catch { /* 못 쌓아도 판은 열린다 */ }
      }
      setAsk(cur.current);
    };
    // 붙잡기로 먼저 받고 다른 판엔 안 넘긴다 — 뒤의 글·법당 판이 같이 접히지 않게
    const onPop = (e: PopStateEvent) => {
      if (!layered.current) return;
      e.stopImmediatePropagation();
      layered.current = false;
      const ok = answer.current;
      answer.current = false;
      settle(ok);
    };
    window.addEventListener(LOGIN_EVENT, onAsk);
    window.addEventListener("popstate", onPop, true);
    return () => { window.removeEventListener(LOGIN_EVENT, onAsk); window.removeEventListener("popstate", onPop, true); };
  }, [settle]);
  useEffect(() => watchAuth((u) => { if (u) close(true); }), [close]);
  useEffect(() => { if (ask && !box.current?.open) box.current?.showModal(); }, [ask]);

  if (!ask) return null;
  return (
    <dialog ref={box} className={s.box} aria-label="로그인"
      onCancel={(e) => { e.preventDefault(); close(false); }}
      onClick={(e) => { if (e.target === e.currentTarget) close(false); }}>
      <div className={s.in}>
        <p className={s.say}>{ask.say ?? "로그인"}</p>
        <SocialLogin />
        <button type="button" className={s.later} onClick={() => close(false)}>다음에</button>
      </div>
    </dialog>
  );
}
