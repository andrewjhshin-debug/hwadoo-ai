"use client";
// 로그인 세 갈래 — 내 도량과 로그인 판(LoginSheet)이 같이 쓴다. 색은 각 회사 규정색(카카오 노랑·네이버 초록·구글 흰 바탕)
// 폰에서 제일 많이 쓰는 카카오가 맨 위. 지난번 들어온 길에는 표를 단다 — 딴 단추로 들어오면 새 계정이 생겨 기록이 사라진 줄 안다
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { LAST_LOGIN, loginWith, loginWithGoogle } from "@/lib/sync";
import s from "./SocialLogin.module.css";

const 까닭 = (e: unknown) => {
  const code = (e as { code?: string })?.code ?? "";
  return code === "auth/popup-blocked" ? "팝업이 막혔어요. 브라우저에서 팝업을 허용해 주세요"
    : code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request" ? "창이 닫혔어요. 다시 눌러 주세요"
    : "지금은 들어가지 못했어요. 잠시 뒤 다시 눌러 주세요";
};

export default function SocialLogin({ disabled = false }: { disabled?: boolean }) {
  const [바쁨, 바쁨잡기] = useState(false);
  const [탈, 탈잡기] = useState("");
  const 지난번 = useSyncExternalStore(() => () => {}, () => { try { return localStorage.getItem(LAST_LOGIN); } catch { return null; } }, () => null);
  const 시계 = useRef(0);
  useEffect(() => () => window.clearTimeout(시계.current), []);

  const 구글 = async () => {
    바쁨잡기(true); 탈잡기("");
    // 창이 소리 없이 막히면 「여는 중」에 굳는다 — 열두 셈 뒤 단추를 되돌린다
    시계.current = window.setTimeout(() => { 바쁨잡기(false); 탈잡기("창이 안 열리면 사파리·크롬에서 열어 주세요"); }, 12_000);
    try { await loginWithGoogle(); 탈잡기(""); } catch (e) { 탈잡기(까닭(e)); }
    finally { window.clearTimeout(시계.current); 바쁨잡기(false); }
  };
  const 표 = (k: string) => 지난번 === k && <em>지난번</em>;

  return (
    <div className={s.col}>
      <button type="button" disabled={disabled} className={`${s.btn} ${s.kakao}`} onClick={() => loginWith("kakao")}>
        <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.3-2.8c.5.1 1 .1 1.4.1 5.5 0 10-3.5 10-7.9S17.5 3 12 3z"/></svg>
        카카오로 시작하기{표("kakao")}
      </button>
      <button type="button" disabled={disabled} className={`${s.btn} ${s.naver}`} onClick={() => loginWith("naver")}>
        <svg viewBox="0 0 24 24" aria-hidden><path fill="currentColor" d="M15.6 12.8 8.1 2H2v20h6.4V11.2L15.9 22H22V2h-6.4z"/></svg>
        네이버로 시작하기{표("naver")}
      </button>
      <button type="button" disabled={disabled || 바쁨} className={`${s.btn} ${s.google}`} onClick={() => void 구글()}>
        <svg viewBox="0 0 48 48" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.2 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z"/><path fill="#FBBC05" d="M10.5 28.6a14.5 14.5 0 0 1 0-9.2l-8-6.2a24 24 0 0 0 0 21.6l8-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z"/></svg>
        {바쁨 ? "여는 중" : "구글로 시작하기"}{!바쁨 && 표("google")}
      </button>
      {탈 && <p role="alert" className={s.bad}>{탈}</p>}
      {/* 가입 자리의 동의 고지 — 새 창으로 연다. 쓰던 글이 뒤에 있을 수 있다 */}
      <p className={s.law}>로그인하면 <a href="/terms" target="_blank" rel="noopener">약관</a>·<a href="/privacy" target="_blank" rel="noopener">개인정보 방침</a>에 동의 · 만 19세 이상</p>
    </div>
  );
}
