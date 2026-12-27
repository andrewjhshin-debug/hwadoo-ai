// 카카오페이 환불 — 뒷방만. 안 쓴 산 연꽃만큼 돌려준다. 몸통: { id }
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { isAdminAccount } from "@/lib/config";
import { 환불 } from "@/lib/kakaopay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  const app = adminApp();
  // 결제를 다시 닫아도 환불은 돼야 한다 — PAY_READY 는 안 본다
  if (!app || !process.env.KAKAOPAY_CID || !process.env.KAKAOPAY_SECRET_KEY) return Response.json({ error: "not-open" }, { status: 503 });
  try {
    const t = await getAuth(app).verifyIdToken((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, ""));
    if (!isAdminAccount({ uid: t.uid, email: t.email, emailVerified: t.email_verified })) return Response.json({ error: "not-admin" }, { status: 403 });
  } catch {
    return Response.json({ error: "bad-token" }, { status: 401 });
  }
  const b = (await req.json().catch(() => null)) as { id?: unknown } | null;
  if (typeof b?.id !== "string" || !/^[0-9a-f-]{36}$/.test(b.id)) return Response.json({ error: "bad-id" }, { status: 400 });
  return Response.json(await 환불(getFirestore(app), b.id));
}
