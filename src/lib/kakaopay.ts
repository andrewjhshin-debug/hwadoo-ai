// ─────────────────────────────────────────────────────────────
// 카카오페이 단건결제 — 서버 전용. 명세: developers.kakaopay.com/docs/payment/online/single-payment
//
// 돈이 오가는 자리라 지키는 것 셋 —
//  ① 값은 서버 상품표에서만 온다. 브라우저는 상품 이름만 보낸다.
//  ② 연꽃은 카카오페이가 「승인됨」이라 답하고 금액·주문번호가 맞을 때만, 주문 하나에 한 번만 준다.
//  ③ 답이 끊기면(시간 초과) 실패로 치지 않는다. 「approving」으로 두고 주문조회로 확인한다.
//
// 주문 상태: ready → approving → paid → refunding → refunded · 안 되면 failed
// 열쇠: KAKAOPAY_CID · KAKAOPAY_SECRET_KEY (Vercel 환경변수). 없으면 결제가 안 열린다.
// ─────────────────────────────────────────────────────────────

import { FieldValue, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { PAY_READY } from "./config";
import { 지갑열기 } from "./wallet";

const API = process.env.KAKAOPAY_API ?? "https://open-api.kakaopay.com"; // 가짜 서버로 시험할 때만 바꾼다

/** 열쇠가 있나 — 새 결제를 닫아도 이미 시작한 결제의 마무리·환불은 이것만 본다 */
export const payKeys = () => !!process.env.KAKAOPAY_CID && !!process.env.KAKAOPAY_SECRET_KEY;
export const payOpen = () => PAY_READY && payKeys();

type 금액 = { total?: number };
export type 답 = {
  tid?: string; aid?: string; status?: string; partner_order_id?: string; payment_method_type?: string;
  next_redirect_pc_url?: string; next_redirect_mobile_url?: string;
  amount?: 금액; canceled_amount?: 금액;
};
/** 확실 = 카카오페이가 「안 됨」이라고 답했다. 거짓이면 됐는지 안 됐는지 모른다 */
type 결과 = { ok: true; d: 답 } | { ok: false; 확실: boolean; code?: number };

export async function kakaopay(길: "ready" | "approve" | "order" | "cancel", 몸: Record<string, unknown>): Promise<결과> {
  try {
    const r = await fetch(`${API}/online/v1/payment/${길}`, {
      method: "POST",
      headers: { authorization: `SECRET_KEY ${process.env.KAKAOPAY_SECRET_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ cid: process.env.KAKAOPAY_CID, ...몸 }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const d = await r.json().catch(() => null);
    if (r.ok && d) return { ok: true, d };
    console.error("kakaopay", 길, r.status, d?.error_code, d?.extras?.method_result_code);
    return { ok: false, 확실: r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429, code: d?.error_code };
  } catch (e) {
    console.error("kakaopay", 길, (e as Error)?.name);
    return { ok: false, 확실: false };
  }
}

/** 승인된 주문에 연꽃을 넣는다 — 몇 번을 불러도 한 번만 들어간다 */
async function 지급(db: Firestore, ref: DocumentReference, d: 답): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const o = (await tx.get(ref)).data();
    if (!o) return false;
    if (["paid", "refunding", "refunded"].includes(o.status)) return true;
    if (d.amount?.total !== o.price || d.partner_order_id !== ref.id) {
      console.error("kakaopay 금액·주문번호 다름", ref.id);
      return false;
    }
    const wallet = db.doc(`wallets/${o.uid}`);
    const { 지갑: w } = await 지갑열기(tx, wallet);
    tx.set(wallet, { lotus: w.lotus + o.n, paid: w.paid + o.n, free: w.free, freeUntil: w.freeUntil }, { merge: true });
    tx.set(db.collection(`wallet-log/${o.uid}/list`).doc(), { n: o.n, paid: o.n, free: 0, why: "buy", order: ref.id, at: FieldValue.serverTimestamp() });
    tx.update(ref, { status: "paid", paidAt: Date.now(), payBy: d.payment_method_type ?? null });
    return true;
  });
}

export type 결제상태 = "ok" | "fail" | "wait";

/** 승인 답을 못 받은 주문을 카카오페이에 물어 마무리한다 */
export async function 조회확정(db: Firestore, ref: DocumentReference, 거절됨 = false): Promise<결제상태> {
  const o = (await ref.get()).data();
  const r = await kakaopay("order", { tid: o?.tid });
  if (!r.ok) return "wait";
  if (r.d.status === "SUCCESS_PAYMENT") return (await 지급(db, ref, r.d)) ? "ok" : "wait";
  // 결제창은 15분이면 닫힌다 — 한 시간이 지나도 승인이 아니면 안 된 것이다
  const 지났다 = Date.now() - (o?.approvingAt ?? Date.now()) > 3_600_000;
  if (!거절됨 && !지났다 && !["FAIL_AUTH_PASSWORD", "QUIT_PAYMENT", "FAIL_PAYMENT", "CANCEL_PAYMENT"].includes(r.d.status ?? "")) return "wait";
  // 같은 주소가 두 번 열려 다른 쪽이 먼저 승인했을 수 있다 — paid 는 건드리지 않는다
  return db.runTransaction(async (tx) => {
    const s = (await tx.get(ref)).get("status");
    if (s === "paid") return "ok" as const;
    if (s === "approving") tx.update(ref, { status: "failed" });
    return "fail" as const;
  });
}

/** 손님이 카카오페이에서 돌아왔다 — 승인하고 연꽃을 넣는다 */
export async function 승인(db: Firestore, id: string, pgToken: string): Promise<{ s: 결제상태; n: number }> {
  const ref = db.doc(`orders/${id}`);
  const o = await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (d?.method !== "kakaopay") return null;
    if (d.status === "ready") tx.update(ref, { status: "approving", approvingAt: Date.now() });
    return d;
  });
  if (!o) return { s: "fail", n: 0 };
  if (o.status === "paid") return { s: "ok", n: o.n };
  if (o.status !== "ready" && o.status !== "approving") return { s: "fail", n: 0 };
  const r = await kakaopay("approve", { tid: o.tid, partner_order_id: id, partner_user_id: o.buyer, pg_token: pgToken, total_amount: o.price });
  if (r.ok) return { s: (await 지급(db, ref, r.d)) ? "ok" : "wait", n: o.n };
  // 거절을 믿는 것은 처음 부른 승인뿐이다 — 두 번째면 앞의 것이 아직 처리 중일 수 있다
  return { s: await 조회확정(db, ref, r.확실 && o.status === "ready"), n: o.n };
}

/** 환불 — 안 쓴 산 연꽃만큼(약관 7조). 지갑에서 먼저 빼고, 카카오페이가 거절하면 되돌린다 */
export async function 환불(db: Firestore, id: string): Promise<{ s: "ok" | "none" | "fail" | "wait"; n: number; won: number }> {
  const ref = db.doc(`orders/${id}`);
  const o = await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (d?.method !== "kakaopay") return null;
    if (d.status === "refunding") {
      // 두 번 눌렀거나 앞 환불이 아직 가는 중일 수 있다 — 바로 또 부르면 일부 환불이 두 번 나간다
      const 가는중 = Date.now() - d.refundAt < 120_000;
      if (!가는중) tx.update(ref, { refundAt: Date.now() });
      return { ...d, 이어서: true, 가는중 } as unknown as typeof d;
    }
    if (d.status !== "paid") return null;
    const wallet = db.doc(`wallets/${d.uid}`);
    const { 지갑: w } = await 지갑열기(tx, wallet);
    const n = Math.min(d.n, w.paid, w.lotus);
    if (n <= 0) return { ...d, refundN: 0, refundWon: 0 } as typeof d;
    const won = n === d.n ? d.price : Math.floor((d.price / d.n) * n);
    tx.set(wallet, { lotus: w.lotus - n, paid: w.paid - n, free: w.free, freeUntil: w.freeUntil }, { merge: true });
    tx.set(db.collection(`wallet-log/${d.uid}/list`).doc(), { n: -n, paid: -n, free: 0, why: "refund", order: id, at: FieldValue.serverTimestamp() });
    tx.update(ref, { status: "refunding", refundN: n, refundWon: won, refundAt: Date.now() });
    return { ...d, refundN: n, refundWon: won } as typeof d;
  });
  if (!o) return { s: "fail", n: 0, won: 0 };
  const n = o.refundN as number, won = o.refundWon as number;
  if (n === 0) return { s: "none", n, won };
  const 취소됐나 = async () => {
    const q = await kakaopay("order", { tid: o.tid });
    return q.ok ? (q.d.canceled_amount?.total ?? 0) >= won : null; // null = 모름
  };
  const 마침 = async () => { await ref.update({ status: "refunded" }); return { s: "ok" as const, n, won }; };

  if (o.가는중) return { s: "wait", n, won };
  if (o.이어서) { // 지난번에 답을 못 받았다 — 이미 취소됐는지부터 본다
    const 됨 = await 취소됐나();
    if (됨 === null) return { s: "wait", n, won };
    if (됨) return 마침();
  }
  const r = await kakaopay("cancel", { tid: o.tid, cancel_amount: won, cancel_tax_free_amount: 0 });
  if (r.ok) return 마침();
  const 됨 = await 취소됐나();
  if (됨) return 마침();
  if (됨 === null || !r.확실) return { s: "wait", n, won };
  // 확실히 거절 — 연꽃을 되돌린다
  await db.runTransaction(async (tx) => {
    if ((await tx.get(ref)).get("status") !== "refunding") return;
    const wallet = db.doc(`wallets/${o.uid}`);
    const { 지갑: w } = await 지갑열기(tx, wallet);
    tx.set(wallet, { lotus: w.lotus + n, paid: w.paid + n, free: w.free, freeUntil: w.freeUntil }, { merge: true });
    tx.set(db.collection(`wallet-log/${o.uid}/list`).doc(), { n, paid: n, free: 0, why: "refund-back", order: id, at: FieldValue.serverTimestamp() });
    tx.update(ref, { status: "paid" });
  });
  return { s: "fail", n, won };
}

/** 하루 한 번(cron) — 답이 끊긴 결제를 마무리하고, 결제창만 열고 그만둔 주문을 걷는다 */
export async function 결제정리(db: Firestore): Promise<number> {
  if (!payKeys()) return 0;
  let 지급수 = 0;
  const 표 = db.collection("orders");
  const [멈춘것, 요즘것] = await Promise.all([
    표.where("status", "==", "approving").limit(50).get(),
    표.where("approvingAt", ">", Date.now() - 2 * 86_400_000).limit(300).get(), // 「안 됨」으로 닫은 것도 이틀은 다시 묻는다
  ]);
  const 볼것 = [...멈춘것.docs, ...요즘것.docs.filter((d) => d.get("status") === "failed")];
  const 끝 = Date.now() + 20_000; // 뒤에 아침 알림이 기다린다. 못 본 것은 내일
  for (let i = 0; i < 볼것.length && Date.now() < 끝; i += 10)
    for (const s of await Promise.all(볼것.slice(i, i + 10).map((d) => 조회확정(db, d.ref).catch(() => "wait")))) if (s === "ok") 지급수++;
  // ready 는 승인을 부른 적이 없으니 돈이 나갔을 수 없다
  const 버린것 = await db.collection("orders").where("status", "==", "ready").limit(300).get();
  const 어제 = Date.now() - 86_400_000;
  await Promise.all(버린것.docs.filter((d) => (d.get("createdAt")?.toMillis?.() ?? Infinity) < 어제).map((d) => d.ref.delete()));
  return 지급수;
}
