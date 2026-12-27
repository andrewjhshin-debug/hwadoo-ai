"use client";

// ─────────────────────────────────────────────────────────────
// 연꽃 — 화두 안에서 쓰는 서비스 이용권 구매.
//
// **결제 화면에서는 「공양」이라 부르지 않는다.**
// 심사자는 이 화면 한 장으로 업종을 가른다. 「공양·보시·시주」가 있으면
// 헌금으로 읽히고, 헌금은 심사 가능 PG 가 세 곳뿐인 데다 비고에 「탈세
// 위험」이 붙고 기부금단체 인증을 요구한다 — 우리는 기부금단체가 아니다.
// 그 자리에서 반려된다.
//
// 「공양」이라는 말은 우리 정서의 중심이라 버리지 않는다. 다만 **쓰는
// 자리에만** 둔다 — 법당·초·회향. 결제 화면은 법당이 아니라 상거래 화면이다.
// · [상품 선택] → [결제하기] → 카카오페이 → /api/pay/return 이 승인·지급 → 여기로 돌아온다(?pay=).
//   값과 지급은 서버(lib/kakaopay)만 정한다.
// · 연꽃은 계정 지갑(wallets/{uid})에 지급되므로 로그인이 필수다.
//
// 화면 원칙 — 사는 자리는 망설임이 적어야 한다.
// · 수량은 알약 토글 하나로 고르고, 고른 값은 큰 숫자 하나로만 보여 준다.
//   목록 세 장을 나란히 읽게 하면 값을 견주느라 결정이 늦어진다.
// · 제공·유효기간·환불·쓰임 문구는 전자상거래법이 걸린 자리라
//   한 글자도 줄이지 않았다. 원문 그대로 <details> 안에 접기만 했다.
// ─────────────────────────────────────────────────────────────

import type { 지갑 } from "@/lib/wallet";
import { useEffect, useState } from "react";
import { flowEvent } from "@/lib/flow-events";
import { LIKE, ROOM } from "@/lib/dmLadder";
import Link from "next/link";
import { LOTUS_OPEN } from "@/lib/config";
import { YeonkkotGold } from "@/components/icons";
import type { User } from "firebase/auth";
import { loginWithGoogle, watchAuth } from "@/lib/sync";
import { CONTACT_EMAIL, KAKAO_CHAT, PAY_READY } from "@/lib/config";
import { isIOS } from "@/lib/install";
import { LOTUS_PRICES } from "@/lib/lotusProducts";
import LawLine from "@/components/LawLine";
import { useNativeApp } from "@/components/WebOnly";
import { FIRST_GRANT, getLotus, 내지갑 } from "@/lib/dm";
import { 내자취, 쓰임말, type 자취 } from "@/lib/walletLog";
import { Yeonkkot } from "@/components/icons";
import { doc, getDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { LotusMark } from "@/components/icons";
import BackLink from "@/components/BackLink";
import { 초대하기 } from "@/components/InviteCatch";

// 상품 — 가격은 부가세 포함, 송이당 값이 딱 떨어지게
type Product = {
  id: string;
  n: number;
  price: number;
  each: number; // 송이당 값 — 화면에 그대로 적는다
  label: string;
  pill: string; // 알약 토글에 앉힐 짧은 이름
  best?: boolean;
};

const PRODUCTS: Product[] = [
  {
    id: "lotus-1",
    ...LOTUS_PRICES["lotus-1"],
    each: 1000,
    label: "연꽃 1개 · 이용권",
    pill: "한 송이",
  },
  {
    id: "lotus-10",
    ...LOTUS_PRICES["lotus-10"],
    each: 900,
    label: "연꽃 10개 · 이용권",
    pill: "열 송이",
    best: true,
  },
  {
    id: "lotus-30",
    ...LOTUS_PRICES["lotus-30"],
    each: 800,
    label: "연꽃 30개 · 이용권",
    pill: "서른 송이",
  },
];

// 토글은 빈 자리가 있으면 미완성으로 보인다 — 가장 많이 찾는 갈래를 미리 물려 둔다.
// 고르는 것일 뿐 결제가 아니고, 동의 체크와 카카오페이 단계가 뒤에 있다.
const DEFAULT_PRODUCT =
  PRODUCTS.find((p) => p.best) ?? PRODUCTS[0];

const won = (n: number) => n.toLocaleString("ko-KR") + "원";

/**
 * 지금 내가 쥔 연꽃.
 *
 * 처음엔 「지금 0송이 가지고 있어요」 한 줄로만 적었더니, 사러 온 자리에서
 * 제일 중요한 숫자가 안내문처럼 흘러갔다. 연꽃은 이 도량의 재화다 —
 * 지갑을 열었을 때 잔고가 보이듯 **한 칸으로 서 있어야** 한다.
 *
 * 숫자를 크게 하나, 그 아래 어디에 쓰이는지 한 줄, 뒤로 옅은 금빛 무리.
 * 로그인 전에는 그리지 않는다 — 0 이라고 적으면 '없다'는 말이 되는데
 * 사실은 '아직 모른다'이다.
 */
function MyLotus() {
  const [now] = useState(() => Date.now());
  // 형: 「받은 연꽃 산 연꽃 좋다 회향 받은 연꽃 이런 식으로 구분」 · 「연꽃 모양은 넣지 말고」 — 큰 수 하나 + 납작한 줄
  const [w, setW] = useState<지갑 | null>(null);
  const [uid, setUid] = useState("");
  const [회향, 회향잡기] = useState<number | null>(null);
  useEffect(() => {
    const off = watchAuth((u) => {
      setUid(u?.uid ?? "");
      if (!u) { setW(null); 회향잡기(null); return; }
      void 내지갑().then(setW).catch(() => setW(null));
      void getDoc(doc(db, "hoehyang-inbox", u.uid)).then((d) => 회향잡기(Number(d.get("total") ?? 0))).catch(() => 회향잡기(null));
    });
    return off;
  }, []);
  if (!w) return null;
  const 남은날 = w.free > 0 && w.freeUntil > 0 ? Math.max(0, Math.ceil((w.freeUntil - now) / 86_400_000)) : 0;
  return (
    <div className="w-full">
      <div className="pro-figure">
        <b>{w.lotus.toLocaleString("ko-KR")}송이</b>
        <small>사용할 수 있는 연꽃</small>
      </div>
      <div className="pro-rows">
        <div className="pro-row"><span>산 연꽃</span><em>{w.paid.toLocaleString("ko-KR")}송이</em></div>
        <div className="pro-row"><span>받은 연꽃</span><em>{w.free.toLocaleString("ko-KR")}송이{남은날 > 0 ? ` · ${남은날}일 뒤 사라짐` : ""}</em></div>
        {회향 !== null && <div className="pro-row"><span>회향 받은 연꽃</span><em>지금까지 {회향.toLocaleString("ko-KR")}송이</em></div>}
        <LotusHistory />
        <button type="button" className="pro-row" onClick={() => void 초대하기(uid)}><span>친구 초대</span><em>둘 다 한 송이</em><i aria-hidden>›</i></button>
      </div>
      <p className="pro-note">호감 {LIKE}송이 · 쪽지방 {ROOM}송이. 받은 연꽃부터 씁니다.</p>
    </div>
  );
}

/**
 * 쓴 자취 — 접어 둔다.
 *
 * 서버는 쓸 때마다 wallet-log 에 적어 왔다. 주석에도 「환불·분쟁 때
 * 근거가 된다」고 써 두었는데 **보여 주는 화면이 없었다.**
 * 적어 두는 것과 볼 수 있는 것은 다르다 — 전자상거래법이 말하는
 * 거래기록 열람은 뒤쪽이다.
 * 평소엔 접혀 있다. 잔고를 보러 온 사람에게 장부부터 들이밀 일은 없다.
 */
function LotusHistory() {
  const [열림, 열림잡기] = useState(false);
  const [줄, 줄잡기] = useState<자취[] | null>(null);
  useEffect(() => {
    if (!열림 || 줄) return;
    void 내자취().then(줄잡기).catch(() => 줄잡기([]));
  }, [열림, 줄]);
  return (
    <>
      <button type="button" className="pro-row" onClick={() => 열림잡기((v) => !v)} aria-expanded={열림}>
        <span>사용·교환 내역</span><i aria-hidden style={{ marginLeft: "auto" }}>{열림 ? "−" : "›"}</i>
      </button>
      {열림 && (
        <div className="lotus-log">
          {줄 === null ? <p>불러오는 중</p> : 줄.length === 0 ? <p>내역이 없습니다</p> : (
            <ul>
              {줄.map((r) => (
                <li key={r.id}>
                  <span>{쓰임말(r.why)}</span>
                  <time>{r.at ? new Date(r.at).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" }) : "방금"}</time>
                  <b data-plus={r.n > 0 ? "1" : undefined}>{r.n > 0 ? "+" : ""}{r.n}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

export default function LotusPage() {
  useEffect(() => { flowEvent("lotus_viewed"); }, []);
  // ── 문이 잠겼으면 여기서 멎는다 ──
  // 형이 「일 커지기 전에 연꽃 공양은 일단 닫아」라 했다. 들머리를
  // 여기저기 지우는 대신 **문 하나만** 잠근다 — 열 때 빠뜨릴 데가 없다.
  // 여는 법: `src/lib/config.ts` 의 LOTUS_OPEN 을 true 로.
  const native = useNativeApp(); // 앱에서는 열어도 팔지 않는다 — 디지털 재화는 플레이 결제만 된다
  if (!LOTUS_OPEN || native) return <LotusClosed />;
  return <LotusInner />;
}

/**
 * 연꽃 공양을 닫아 둔 동안 보이는 자리.
 *
 * 한동안 「잠시 닫았습니다」 한 줄만 두었다. 그런데 문을 닫아도 **무엇을
 * 파는 곳인지는 보여야 한다** — 결제 심사(포트원)가 「상품 혹은 서비스가
 * 등록되지 않았거나 상세 설명 및 가격 정보가 확인되지 않아요」로 걸렸다.
 * 전자상거래법이 요구하는 것도 같다: 값과 쓰임과 환불 조건은 사기 전에
 * 보여야 한다.
 *
 * 그래서 **상품은 펴 두고 결제만 잠근다.** 값·송이당 값·쓰임·제공 시점·
 * 유효기간·환불 조건이 전부 이 화면에 있다. 사는 단추 자리에만
 * 「곧 엽니다」가 앉는다.
 */
function LotusClosed() {
  // 앱(플레이)에서는 디지털 재화를 플레이 결제 밖으로 안내하면 안 된다 — 값·계좌 안내를 접는다
  const [native, setNative] = useState(false);
  useEffect(() => { setNative(!!(globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()); }, []);
  if (native) return (
    <div className="pro-page">
      <h1 className="pro-title"><BackLink />연꽃 지갑</h1>
      <MyLotus />
      {/* 「채우기」로 와도 막다른 화면이었다 — 값 없이 쓰임과 받는 길만(12-23 2차 점검) */}
      <div className="pro-rows">
        <div className="pro-row lotus-term"><span>쓰임</span><em>호감 {LIKE}송이(진심 3) · 쪽지방 열기 {ROOM}송이 · 번호·카톡 열기 각 5송이 · 공양</em></div>
        <div className="pro-row lotus-term"><span>받는 길</span><em>하루 공덕 다 채우기 · 회향 · 첫 선물 {FIRST_GRANT}송이</em></div>
        <Link href="/pilgrimage" className="pro-row"><span>절 참배하고 받기</span><i>›</i></Link>
      </div>
      <p className="pro-note">받은 연꽃은 받은 날부터 7일 안에 씁니다. <a href={KAKAO_CHAT} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>카톡 문의</a></p>
    </div>
  );
  return (
    <div className="pro-page">
      <h1 className="pro-title"><BackLink />연꽃 지갑</h1>
      <MyLotus />

      {/* 상품과 값 — 닫혀 있어도 보인다(결제 심사·전자상거래법: 값·쓰임·환불은 사기 전에) */}
      <p className="pro-sec">연꽃 이용권</p>
      <div className="pro-rows">
        {PRODUCTS.map((p) => (
          <div key={p.id} className="pro-row">
            <span>{p.n}송이</span>
            <em>{won(p.price)} · 송이당 {won(p.each)}</em>
          </div>
        ))}
      </div>
      <p className="pro-note">연꽃은 화두 안에서 쓰는 서비스 이용권입니다. 표시 가격은 부가세 포함입니다.</p>

      <p className="pro-sec">사용 기간과 환불</p>
      <div className="pro-rows">
        <div className="pro-row lotus-term"><span>산 연꽃</span><em>결제 확인 후 지급 · 구매일부터 1년 · 7일 안에 쓴 만큼 빼고 전액 환불</em></div>
        <div className="pro-row lotus-term"><span>받은 연꽃</span><em>첫 선물({FIRST_GRANT}송이)·공덕 교환·회향·이벤트 · 받은 날부터 7일 · 환불·양도 안 됨</em></div>
        <div className="pro-row lotus-term"><span>쓰임</span><em>호감 {LIKE}송이(진심 3) · 쪽지방 열기 {ROOM}송이 · 번호·카톡 열기 각자 5송이 · 공양 올리기 · 인연 한 사람 더</em></div>
      </div>
      <p className="pro-note">받은 연꽃부터 먼저 씁니다. <a href={KAKAO_CHAT} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>카톡 문의</a></p>

      <div style={{ marginTop: 24 }}>
        <button type="button" className="pro-btn" disabled>연꽃 구매 준비 중</button>
      </div>
    </div>
  );
}

function LotusInner() {
  const [user, setUser] = useState<User | null>(null);
  const [picked, setPicked] = useState<Product>(DEFAULT_PRODUCT);
  const [agree, setAgree] = useState(false);
  // 태어난 해 — 만 19세 확인. 약관 제1조와 청소년보호정책이 이 판을
  // 만 19세 이상 전용이라 못 박았는데, 결제 흐름은 생년을 **한 번도**
  // 묻지 않았다. 민법 제5조상 법정대리인 동의 없는 미성년 결제는 취소
  // 가능이고, PG 가 심사에서 보는 자리이기도 하다.
  // 게다가 /youth 에 「본인확인은 결제 개시와 함께 도입 예정」이라고
  // 우리가 적어 두었다 — 그 말을 지키지 않고 결제를 먼저 여는 꼴이었다.
  const [born, setBorn] = useState("");
  // 단계 — 고르기(pick) → 카카오페이를 다녀와 지급(done) · 답이 늦으면 확인 중(wait)
  const [step, setStep] = useState<"pick" | "wait" | "done">("pick");
  const [got, setGot] = useState(0); // 이번에 받은 송이 — 지갑도 이 수로 다시 읽는다
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(""); // 돌아온 자리 맨 위 한 줄(그만둠·안 됨)
  const [order, setOrder] = useState(""); // 확인 중인 주문 번호
  // 카카오페이에서 뒤로 돌아오면 멈춘 화면이 그대로 살아난다 — 단추를 풀어 준다
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);

  useEffect(() => watchAuth(setUser), []);

  // 카카오페이에서 돌아왔다 — 주소의 ?pay= 를 읽고 지운다(새로고침에 또 뜨지 않게)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search), pay = q.get("pay");
    if (!pay) return;
    window.history.replaceState(window.history.state, "", "/lotus");
    if (pay === "ok") { setGot(Number(q.get("n")) || 0); setStep("done"); }
    else if (pay === "wait") { setOrder(q.get("o") ?? ""); setStep("wait"); }
    else setNote(pay === "cancel" ? "결제를 그만두었습니다." : "결제가 되지 않았습니다. 다시 시도해 주세요.");
  }, []);

  // 답이 끊긴 결제가 있으면 마무리한다 — 확인 중 화면에서는 몇 번 더 묻는다
  useEffect(() => {
    if (!PAY_READY || !user) return;
    let stop = false, left = step === "wait" ? 6 : 1, timer = 0;
    const look = async () => {
      const r = await fetch("/api/pay/check", { method: "POST", headers: { authorization: `Bearer ${await user.getIdToken()}`, "content-type": "application/json" }, body: JSON.stringify({ o: order }) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (stop) return;
      if (r?.n > 0) { setGot(r.n); setStep("done"); return; }
      if (r?.fail && step === "wait") { setStep("pick"); setNote("결제가 되지 않았습니다. 다시 시도해 주세요."); return; }
      if (--left > 0) timer = window.setTimeout(() => void look(), 4000);
    };
    void look();
    return () => { stop = true; window.clearTimeout(timer); };
  }, [user, step, order]);

  // 결제하기 — 서버가 주문을 적고 카카오페이 주소를 돌려준다. 그 창으로 간다.
  const handlePay = async () => {
    if (busy) return;
    setError("");
    setNote("");
    if (!user) {
      setError("연꽃은 계정 지갑에 지급됩니다 — 먼저 로그인해 주세요.");
      return;
    }
    if (!agree) {
      setError("구매조건 확인 및 결제진행에 동의해 주세요.");
      return;
    }
    const 해 = Number(born);
    const 올해 = new Date().getFullYear();
    if (!/^\d{4}$/.test(born) || 해 < 1900 || 해 > 올해) {
      setError("태어난 해를 네 자리로 적어 주세요.");
      return;
    }
    if (올해 - 해 < 19) {
      setError("만 19세 미만은 결제할 수 없습니다.");
      return;
    }
    flowEvent("checkout_started");
    setBusy(true);
    try {
      const r = await fetch("/api/pay/ready", {
        method: "POST",
        headers: { authorization: `Bearer ${await user.getIdToken()}`, "content-type": "application/json" },
        body: JSON.stringify({ productId: picked.id, born: 해 }),
      });
      if (!r.ok) throw new Error(String(r.status));
      const url = await r.json();
      window.location.href = isIOS() || /Android/i.test(navigator.userAgent) ? url.mobile : url.pc;
    } catch {
      setError("카카오페이를 열지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
      setBusy(false);
    }
  };

  return (
    <div className="pro-page flex-1">
      <h1 className="pro-title"><BackLink />연꽃 지갑</h1>
      {/* 결제하고 온 사람이 먼저 볼 것은 됐는지다 — 지갑 위에 세운다 */}
      {note && step === "pick" && <p role="status" className="mb-6 text-center text-[13px] leading-6 text-[var(--pro-bad)]">{note}</p>}
      {step !== "pick" && (
        <section role="status" className="rise mb-8 rounded-[14px] border border-gold/40 bg-gold/5 px-5 py-9 text-center">
          <p className="break-keep font-serif text-[18px] leading-8 text-hanji">
            {step === "done" ? `연꽃 ${got}송이를 넣었습니다` : "결제를 확인하고 있습니다"}
          </p>
          <p className="mt-2 break-keep text-[12.5px] leading-7 text-hanji-dim">
            {step === "done" ? "구매일부터 1년 · " : "확인되면 연꽃이 들어옵니다. 다시 결제하지 마세요. "}
            <a href={KAKAO_CHAT} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>카톡 문의</a>
          </p>
          {step === "done" && (
            <Link href="/gathering" className="mt-7 inline-block rounded-full bg-[#1c1a17] px-6 py-3 text-[13px] font-semibold text-white">
              인연 게시판으로
            </Link>
          )}
        </section>
      )}
      <header className="rise flex flex-col items-center">
        {/* 사러 온 자리에서 제일 먼저 궁금한 것은 「지금 내가 몇 송이인가」다.
            아래 지갑 칸까지 내려가야 보이던 것을 머리에 올렸다. */}
        <MyLotus key={got} />
      </header>

      {step === "pick" ? (
        <>
          {/* ── 수량 — 알약 하나에 셋 ── */}
          <div
            role="group"
            aria-label="연꽃 수량"
            className="rise rise-d1 mt-8 flex rounded-full border border-ink-3 bg-ink-2/50 p-1"
          >
            {PRODUCTS.map((p) => {
              const on = picked.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setPicked(p)}
                  aria-pressed={on}
                  className={`flex-1 rounded-full py-2.5 text-[13px] tracking-[0.1em] transition-colors ${
                    on
                      ? "bg-hanji text-ink"
                      : "text-hanji-faint hover:text-hanji-dim"
                  }`}
                >
                  {p.pill}
                </button>
              );
            })}
          </div>

          {/* ── 고른 값 — 숫자 하나만 크게 ── */}
          <div className="rise rise-d1 mt-9 flex flex-col items-center">
            <Yeonkkot className="h-7 w-7" />
            <p className="mt-4 font-serif text-[68px] font-light leading-none text-hanji">
              {picked.n}
              <span className="ml-2 font-sans text-[13px] tracking-[0.25em] text-hanji-faint">
                송이
              </span>
            </p>
            <p className="mt-5 font-serif text-[22px] text-gold">
              {won(picked.price)}
            </p>
            <p className="mt-2 text-[11.5px] tracking-wide text-hanji-faint">
              송이당 {won(picked.each)}
            </p>
          </div>

          {/* ── 쓰임 한 줄 요약 — 자세한 원문은 아래 접힌 자리에 그대로 있다 ── */}
          <div className="rise rise-d2 mt-7 flex flex-wrap justify-center gap-2 text-[11.5px]">
            <span className="rounded-full border border-ink-3 px-3 py-1 text-hanji-dim">
              호감 1송이 · 쪽지방 3송이
            </span>
            <span className="rounded-full border border-gold/40 px-3 py-1 text-gold-soft">
              첫 계정 {FIRST_GRANT}송이 무료
            </span>
          </div>

          {/* ── 안내 — 법으로 적어야 하는 자리라 한 글자도 줄이지 않고 접기만 했다 ── */}
          <details className="rise rise-d2 group mt-6 rounded-[14px] border border-ink-3 bg-ink-2/50 px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between text-[12.5px] text-hanji-dim marker:hidden">
              <span>연꽃의 쓰임 · 제공 · 환불 안내</span>
              <svg
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="h-3.5 w-3.5 text-gold-soft transition-transform group-open:rotate-180"
              >
                <path d="M3 4.5 6 7.5 9 4.5" />
              </svg>
            </summary>
            <p className="mt-4 break-keep border-t border-ink-3/60 pt-4 text-[13px] leading-7 text-hanji-dim">
              연꽃은 화두 안에서 쓰는 디지털 재화입니다.
            </p>
            <ul className="mt-3 space-y-2 break-keep text-[13px] leading-7 text-hanji-dim">
              <li>
                · <span className="text-hanji">호감</span> — 인연 게시판·오늘의 인연·법당에서
                얼굴을 눌러 호감을 보낼 때 1송이(진심 3송이). 상대가 「나도」를 누르면 청실홍실이
                이어지고, 쪽지방은 먼저 여는 쪽이 3송이를 한 번 내면 그 뒤 무제한 무료입니다.
                번호·카톡 열기는 각자 5송이(둘 다 내면 9송이), 둘 다 열어야 보입니다.
              </li>
              <li>
                · <span className="text-hanji">처음 오신 분께</span> — 첫 계정에
                연꽃 {FIRST_GRANT}송이를 무료로 드립니다.
              </li>
            </ul>
            <ul className="mt-4 space-y-1.5 border-t border-ink-3/60 pt-4 break-keep text-[12px] leading-6 text-hanji-faint">
              <li>· 제공 시점 — 결제 확인 후 수취 계정에 지급됩니다.</li>
              <li>· 유효기간 — 구매일부터 1년.</li>
              <li>
                · 환불 — 사용하지 않은 연꽃은 결제일로부터 7일 이내 전액
                환불됩니다. 일부 사용 시 남은 수량 기준으로 환불합니다. <a href={KAKAO_CHAT} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>카톡 문의</a> ·{" "}
                {CONTACT_EMAIL}
              </li>
              {/* 검수(2026-11-24): 오타 「섮여」→「섞여」 */}
              <li>
                · 무상으로 받은 연꽃(첫 선물 · 공덕을 바꾸어 받은 것 ·
                이벤트)은 환불·현금화·양도되지 않습니다. 둘이 섞여 있으면
                무상분을 먼저 쓴 것으로 봅니다.
              </li>
            </ul>
          </details>

          {/* ── 주문 정보 — 받는 계정과 동의 ── */}
          <section className="rise rise-d3 mt-6 rounded-[14px] border border-ink-3 bg-ink-2/50 px-5 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
              <span className="text-hanji-faint">받는 계정</span>
              {user ? (
                <span className="text-hanji">
                  {user.email ?? "로그인 계정"}
                </span>
              ) : (
                <button
                  onClick={() => loginWithGoogle().catch(() => {})}
                  className="rounded-full border border-ink-3 px-4 py-1.5 text-[12px] text-hanji-dim transition-colors hover:border-gold/40 hover:text-hanji"
                >
                  구글로 로그인
                </button>
              )}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-ink-3/60 pt-4">
              <span className="text-[12px] text-hanji-dim">태어난 해</span>
              <input
                inputMode="numeric"
                maxLength={4}
                placeholder="1990"
                value={born}
                onChange={(e) => setBorn(e.target.value.replace(/\D/g, "").slice(0, 4))}
                className="w-24 rounded-lg border border-ink-3 bg-transparent px-3 py-2 text-center text-[13px] tabular-nums text-hanji outline-none focus:border-gold/60"
              />
            </div>
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[12px] leading-5 text-hanji-dim">
              <input
                type="checkbox"
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#D9B45B]"
              />
              <span className="break-keep">
                만 19세 이상이며, 주문 내용과 위의 제공·환불 안내를
                확인했고 결제 진행에 동의합니다.
              </span>
            </label>
            {error && (
              <p className="mt-3 text-[12px] leading-6 text-[var(--pro-bad)]">
                {error}
              </p>
            )}
            <button
              onClick={handlePay}
              disabled={!PAY_READY || busy}
              className="btn-obang mt-5 w-full rounded-full py-3.5 text-[13px] tracking-[0.2em] text-hanji transition-opacity enabled:hover:opacity-90 disabled:opacity-40"
            >
              {busy ? "카카오페이 여는 중" : <>결제하기 · {won(picked.price)}</>}
            </button>
            {!PAY_READY && <p className="mt-2 text-center text-[11.5px] text-hanji-faint">결제 준비 중</p>}
          </section>
        </>
      ) : null}

      <div className="mt-10 text-center">
        <Link
          href="/"
          className="text-xs tracking-[0.2em] text-hanji-faint transition-colors hover:text-hanji-dim"
        >
          ← 화두로 돌아가기
        </Link>
      </div>
      <LawLine />
    </div>
  );
}
