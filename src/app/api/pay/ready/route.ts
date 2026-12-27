// 카카오페이 결제창 열기 — 주문을 적고 카카오페이 주소를 받아 돌려준다.
// 몸통: { productId, born } · 값은 서버 상품표에서만 온다
import { createHash, randomUUID } from "node:crypto";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { SITE_URL } from "@/lib/config";
import { kakaopay, payOpen } from "@/lib/kakaopay";
import { LOTUS_PRICES } from "@/lib/lotusProducts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const app = adminApp();
  if (!app || !payOpen()) return Response.json({ error: "not-open" }, { status: 503 });
  let uid: string, email: string | null;
  try {
    const t = await getAuth(app).verifyIdToken((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, ""));
    uid = t.uid;
    email = t.email ?? null;
  } catch {
    return Response.json({ error: "bad-token" }, { status: 401 });
  }
  const b = (await req.json().catch(() => null)) as { productId?: unknown; born?: unknown } | null;
  const id = typeof b?.productId === "string" ? b.productId : "";
  if (!Object.hasOwn(LOTUS_PRICES, id)) return Response.json({ error: "bad-product" }, { status: 400 });
  const { n, price } = LOTUS_PRICES[id];
  const 나이 = new Date(Date.now() + 9 * 3_600_000).getUTCFullYear() - Number(b?.born);
  if (!(나이 >= 19 && 나이 < 130)) return Response.json({ error: "age" }, { status: 403 }); // 생년은 적어 두지 않는다

  const db = getFirestore(app);
  // 결제창만 자꾸 여는 것을 막는다 — 안 쓴 주문은 하루 지나면 걷힌다(결제정리)
  const 열어둔것 = await db.collection("orders").where("uid", "==", uid).where("status", "==", "ready").count().get();
  if (열어둔것.data().count >= 20) return Response.json({ error: "too-many" }, { status: 429 });

  const order = randomUUID();
  const buyer = createHash("sha256").update(uid).digest("hex").slice(0, 32); // 카카오페이에는 회원 번호를 그대로 넘기지 않는다
  const 집 = process.env.VERCEL ? SITE_URL : new URL(req.url).origin;
  const r = await kakaopay("ready", {
    partner_order_id: order, partner_user_id: buyer,
    item_name: `화두 연꽃 ${n}개 이용권`, item_code: id, quantity: 1,
    total_amount: price, tax_free_amount: 0,
    approval_url: `${집}/api/pay/return?o=${order}`,
    cancel_url: `${집}/lotus?pay=cancel`, fail_url: `${집}/lotus?pay=fail`,
  });
  if (!r.ok || !r.d.tid || !r.d.next_redirect_mobile_url || !r.d.next_redirect_pc_url) return Response.json({ error: "pay-down" }, { status: 502 });
  await db.doc(`orders/${order}`).create({
    uid, email, productId: id, n, price, buyer, tid: r.d.tid,
    method: "kakaopay", depositor: "카카오페이", status: "ready", createdAt: FieldValue.serverTimestamp(),
  });
  return Response.json({ mobile: r.d.next_redirect_mobile_url, pc: r.d.next_redirect_pc_url });
}
