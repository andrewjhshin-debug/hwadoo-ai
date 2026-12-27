// ─────────────────────────────────────────────────────────────
// 연꽃 주문 — 뒷방이 읽고 환불하는 자리. 주문은 서버(lib/kakaopay)만 적는다.
// status 가 pending 인 것은 예전 계좌이체 주문이다(지급은 뒷방에서 손으로).
// ─────────────────────────────────────────────────────────────

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { grantLotus } from "./dm";
import { LOTUS_PRICES } from "./lotusProducts";

export type LotusOrder = {
  id: string;
  uid: string;
  email: string | null;
  productId: string;
  n: number; // 연꽃 수
  price: number; // 원
  depositor: string; // 입금자명 — 통장에서 이 이름을 찾는다
  status: "pending" | "paid" | "ready" | "approving" | "failed" | "refunding" | "refunded";
  method?: "kakaopay";
  refundN?: number;
  refundWon?: number;
  createdAt?: { seconds: number };
};

// 뒷방 — 주문 전부 (최신순)
export async function fetchOrders(): Promise<LotusOrder[]> {
  const snap = await getDocs(
    query(collection(db, "orders"), orderBy("createdAt", "desc"))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as LotusOrder);
}

// 지급 전에 송이수·값을 재검증해,
// 조작된 주문(예: 1,000원에 1,000송이)이 사람 손을 속여도 여기서 걸린다.
const VALID_ORDERS = LOTUS_PRICES;

// 입금 확인 — 지갑에 채우고 주문을 paid 로
export async function fulfillOrder(o: LotusOrder): Promise<"넣음" | "이미"> {
  const spec = VALID_ORDERS[o.productId];
  if (!spec || spec.n !== o.n || spec.price !== o.price) {
    throw new Error(
      `상품표와 다른 주문입니다 — ${o.productId} / ${o.n}송이 / ${o.price}원. 지우고 다시 받으십시오.`
    );
  }
  // 여태 **두 번에 나눠** 썼다 — 지갑에 넣고(grantLotus), 그다음 주문을
  // paid 로. 앞이 되고 뒤가 네트워크로 실패하면 주문은 pending 으로 남고,
  // 뒷방에서 [지급]을 다시 누르면 9,000원에 스무 송이가 나갔다.
  // 지갑에 주문 번호를 남겨 **같은 주문으로는 두 번 안 들어가게** 한다.
  const 결과 = await grantLotus(o.uid, o.n, "paid", o.id);
  // 지급이 끝난 뒤에만 도장을 찍는다. 여기서 실패해도 다시 누르면
  // grantLotus 가 「이미」를 돌려주고 도장만 다시 찍힌다 — 두 번 안 나간다
  await updateDoc(doc(db, "orders", o.id), { status: "paid" });
  return 결과;
}

/** 카카오페이 환불 — 안 쓴 산 연꽃만큼. 서버가 셈하고 취소한다 */
export async function refundOrder(id: string): Promise<{ s: "ok" | "none" | "fail" | "wait"; n: number; won: number }> {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  const r = await fetch("/api/pay/refund", {
    method: "POST",
    headers: { authorization: `Bearer ${await u.getIdToken()}`, "content-type": "application/json" },
    body: JSON.stringify({ id }),
  });
  if (!r.ok) throw new Error("환불하지 못했습니다");
  return r.json();
}

// 잘못 들어온 주문 지우기 — 뒷방만
export async function deleteOrder(id: string) {
  await deleteDoc(doc(db, "orders", id));
}
