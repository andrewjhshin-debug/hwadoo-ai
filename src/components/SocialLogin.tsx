"use client";
// 구글 단추 밑 카카오·네이버 — 색은 각 회사 규정색(카카오 노랑·네이버 초록)
import { loginWith } from "@/lib/sync";
import s from "./SocialLogin.module.css";

export default function SocialLogin() {
  return (
    <div className={s.row}>
      <button type="button" className={`${s.btn} ${s.kakao}`} onClick={() => loginWith("kakao")}>
        <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.3-2.8c.5.1 1 .1 1.4.1 5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/></svg>
        카카오
      </button>
      <button type="button" className={`${s.btn} ${s.naver}`} onClick={() => loginWith("naver")}>
        <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M15.6 12.8 8.1 2H2v20h6.4V11.2L15.9 22H22V2h-6.4z"/></svg>
        네이버
      </button>
    </div>
  );
}
