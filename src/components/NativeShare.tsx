"use client";
import { useEffect } from "react";

// ─────────────────────────────────────────────────────────────
// 공유판 — 형(12-27): 「밝은 판으로 가자, 화두 한 줄 나누는 것도 같이」
// navigator.share 자리를 여기서 한 번 채운다 — 앱 곳곳의 공유 단추는 고칠 것이 없다.
//  · 글이 있으면 보낼 한 줄을 위에 미리 보여 준다
//  · 초대면 보상과 남은 초대, 내 링크를 보여 준다
// 카카오톡·더보기는 폰의 기본 공유창(앱=@capacitor/share, 브라우저=원래 navigator.share)으로 넘긴다.
// ponytail: 카톡 바로 보내기는 카카오 JS 키·도메인 등록이 있어야 한다. 키가 생기면 여기 kakao 갈래만 바꾼다.
// ─────────────────────────────────────────────────────────────

type 짐 = { title?: string; text?: string; url?: string };
type 초대 = { 남은: () => Promise<{ left: number; of: number } | null> };
type 다리 = { isNativePlatform?: () => boolean; Plugins?: { Share?: { share(o: 짐 & { dialogTitle?: string }): Promise<unknown> } } };

const 선 = `fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
const 아이콘 = {
  copy: `<svg viewBox="0 0 24 24" ${선}><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/></svg>`,
  kakao: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 4C6.8 4 2.7 7.2 2.7 11.200c0 2.6 1.7 4.8 4.3 6.100l-.9 3.400c-.1.3.2.5.5.300l4-2.7 1.4.1c5.2 0 9.3-3.2 9.3-7.200S17.2 4 12 4z"/></svg>`,
  insta: `<svg viewBox="0 0 24 24" ${선}><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.7"/><circle cx="16.9" cy="7.1" r="1.1" fill="currentColor" stroke="none"/></svg>`,
  sms: `<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 4.500c-5.2 0-9.3 3.3-9.3 7.3 0 2.3 1.4 4.3 3.5 5.7-.1 1.1-.7 2.1-1.5 2.9 1.7-.1 3.3-.7 4.5-1.6.9.2 1.8.3 2.8.3 5.2 0 9.3-3.3 9.3-7.300S17.2 4.5 12 4.500z"/></svg>`,
  more: `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18" cy="12" r="1.9"/></svg>`,
};
const 이름들: [keyof typeof 아이콘, string][] = [["copy", "링크 복사"], ["kakao", "카카오톡"], ["insta", "인스타그램"], ["sms", "메시지"], ["more", "더보기"]];

const 다리얻기 = () => (globalThis as { Capacitor?: 다리 }).Capacitor;
let 원래: ((d?: ShareData) => Promise<void>) | undefined;

export function 공유판(d: 짐, 초대?: 초대): Promise<void> {
  return new Promise((done, fail) => {
    document.querySelector(".share-sheet")?.remove();
    const cap = 다리얻기();
    const 앱안 = !!cap?.isNativePlatform?.();
    const url = d.url ?? location.href;
    let 글 = d.text ?? "";
    const 묶음 = () => [글, url].filter(Boolean).join("\n");

    const 판 = document.createElement("div");
    판.className = "share-sheet";
    판.setAttribute("role", "dialog");
    판.setAttribute("aria-modal", "true");
    판.setAttribute("aria-label", 초대 ? "친구 초대" : "공유");
    const 머리 = 초대
      ? `<h2>친구를 화두에 초대하기</h2>
         <p class="share-gift">친구가 내 링크로 가입하면<br>둘 다 <img src="/obj/lotus-bloom-icon.webp" alt=""> <b>연꽃 한 송이씩</b></p>
         <button type="button" class="share-link" data-k="copy"><span><strong>내 초대 링크</strong><u></u><em></em></span></button>`
      : 글 ? `<p class="share-quote"><q></q><small>화두</small></p>` : "";
    판.innerHTML = `<button type="button" class="share-sheet-scrim" aria-label="닫기"></button>
      <div class="share-sheet-box"><span class="share-sheet-grip" aria-hidden="true"></span>${머리}
        <div class="share-icons">${이름들.map(([k, 이름]) => `<button type="button" data-k="${k}"><i class="share-ico share-${k}">${아이콘[k]}</i><span>${이름}</span></button>`).join("")}</div>
      </div>`;
    // 사람이 쓴 글은 HTML 로 넣지 않는다
    const 줄 = 판.querySelector("q");
    if (줄) 줄.textContent = 글.replace(/^화두\s*[—·]\s*/, "").replace(/\s*·\s*화두$/, "").replace(/\n\s*\n/g, "\n");
    const 주소 = 판.querySelector(".share-link u");
    if (주소) 주소.textContent = url.replace(/^https?:\/\/(www\.)?/, "");
    void 초대?.남은().then((r) => {
      if (!r) return;
      판.querySelector(".share-link em")!.textContent = `남은 초대 ${r.left} / ${r.of}`;
      if (r.left < 1) { 판.querySelector(".share-gift")?.remove(); 글 = ""; } // 다 썼으면 연꽃을 약속하지 않는다
    });

    const 키 = (e: KeyboardEvent) => { if (e.key === "Escape") 닫기(false); };
    // 폰 뒤로가기는 판만 닫는다(Confirm 과 같은 결) — 열 때 층 하나, 붙잡기(capture)로 받아 뒤의 화면엔 안 넘긴다
    let 층 = false;
    try { history.pushState({ ...history.state, hwadooLayer: true }, ""); 층 = true; } catch { /* 못 쌓아도 열린다 */ }
    const 뒤로 = (e: Event) => { if (!층) return; e.stopImmediatePropagation(); 층 = false; 닫기(false); };
    const 걷기 = () => { 판.remove(); window.removeEventListener("keydown", 키); window.removeEventListener("popstate", 뒤로, true); if (층) { 층 = false; window.addEventListener("popstate", (e) => e.stopImmediatePropagation(), { capture: true, once: true }); history.back(); } };
    const 닫기 = (ok: boolean) => { 걷기(); if (ok) done(); else fail(new DOMException("닫음", "AbortError")); };
    window.addEventListener("keydown", 키);
    window.addEventListener("popstate", 뒤로, true);

    const 복사 = async () => { try { await navigator.clipboard.writeText(묶음()); return true; } catch { return false; } };
    const 복사함 = async () => {
      const ok = await 복사();
      const 이름 = 판.querySelector(".share-icons [data-k=copy] span");
      if (이름) 이름.textContent = ok ? "복사됨" : "복사 안 됨";
      if (ok) window.setTimeout(() => { if (판.isConnected) 닫기(true); }, 900);
    };
    판.addEventListener("click", (e) => {
      const t = e.target as HTMLElement;
      if (t.classList.contains("share-sheet-scrim")) return 닫기(false);
      const k = t.closest("[data-k]")?.getAttribute("data-k");
      if (!k) return;
      if (k === "copy") void 복사함();
      // 인스타는 링크를 받는 길이 없다 — 글을 복사해 두고 앱을 연다(붙여 넣으면 된다)
      else if (k === "insta") { void 복사().then(() => 닫기(true)); if (앱안) location.href = "instagram://app"; else window.open("https://www.instagram.com/", "_blank", "noopener"); }
      else if (k === "sms") { const 문자 = `sms:?&body=${encodeURIComponent(묶음())}`; 닫기(true); window.setTimeout(() => { location.href = 문자; }, 80); } // 층을 걷는 뒤로가기와 겹치지 않게
      else {
        const 짐 = { title: d.title, text: 글 || undefined, url };
        const 앱 = 앱안 ? cap?.Plugins?.Share : undefined;
        // 기본 공유창이 없는 곳(카톡 안·컴퓨터)은 복사로
        if (!앱 && !원래) return void 복사함();
        판.remove(); // 층은 폰 공유창이 닫힌 뒤에 걷는다 — 뜨는 중에 뒤로 가면 공유가 끊길 수 있다
        (앱 ? 앱.share({ ...짐, dialogTitle: "공유" }).then(() => {}) : 원래!(짐)).finally(걷기).then(done, fail);
      }
    });
    document.body.appendChild(판);
  });
}

export default function NativeShare() {
  useEffect(() => {
    if (원래 || (navigator as { hwadu?: boolean }).hwadu) return;
    (navigator as { hwadu?: boolean }).hwadu = true;
    원래 = navigator.share?.bind(navigator);
    // 사진 공유는 폰 공유창으로 바로 — 이 판은 글·링크만 다룬다(여태 사진이 빠지고 링크만 갔다)
    navigator.share = (d?: ShareData) => (d?.files?.length && 원래 ? 원래(d) : 공유판(d ?? {}));
  }, []);
  return null;
}
