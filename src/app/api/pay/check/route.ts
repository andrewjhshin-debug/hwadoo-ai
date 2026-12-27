// 답이 끊긴 내 결제 마무리 — 연꽃 화면을 열 때 부른다
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { payKeys, 조회확정 } from "@/lib/kakaopay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const app = adminApp();
  if (!app || !payKeys()) return Response.json({ error: "not-open" }, { status: 503 });
  let uid: string;
  try {
    uid = (await getAuth(app).verifyIdToken((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, ""))).uid;
  } catch {
    return Response.json({ error: "bad-token" }, { status: 401 });
  }
  const db = getFirestore(app);
  const s = await db.collection("orders").where("uid", "==", uid).where("status", "==", "approving").limit(3).get();
  let n = 0, wait = 0;
  for (const d of s.docs) {
    const r = await 조회확정(db, d.ref).catch(() => "wait");
    if (r === "ok") n += d.get("n");
    else if (r === "wait") wait++;
  }
  // 다른 창이나 매일 정리가 먼저 마무리했을 수 있다. 「안 됨」은 그 주문이 정말 안 됐을 때만 말한다 — 아니면 두 번 낸다
  let fail = false;
  const b = (await req.json().catch(() => null)) as { o?: unknown } | null;
  if (!n && typeof b?.o === "string" && /^[0-9a-f-]{36}$/.test(b.o)) {
    const d = (await db.doc(`orders/${b.o}`).get()).data();
    if (d?.uid === uid && d.status === "paid") n = d.n;
    fail = d?.uid === uid && d.status === "failed";
  }
  return Response.json({ n, wait, fail }, { headers: { "cache-control": "no-store" } });
}
