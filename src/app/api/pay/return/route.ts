// 카카오페이에서 돌아오는 자리 — 승인하고 연꽃 화면으로 보낸다.
// 카톡에서 결제하고 다른 브라우저로 돌아올 수 있어 로그인은 묻지 않는다. 주문 번호는 맞힐 수 없고, 연꽃은 주문한 계정에만 들어간다.
import { getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { payKeys, 승인 } from "@/lib/kakaopay";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const o = q.get("o") ?? "", pg = q.get("pg_token") ?? "";
  const 가기 = (pay: string) => new Response(null, { status: 303, headers: { location: `/lotus?pay=${pay}`, "cache-control": "no-store" } });
  const app = adminApp();
  if (!app || !payKeys() || !/^[0-9a-f-]{36}$/.test(o) || !/^[\w-]{1,200}$/.test(pg)) return 가기("fail");
  try {
    const r = await 승인(getFirestore(app), o, pg);
    return 가기(r.s === "ok" ? `ok&n=${r.n}` : r.s === "wait" ? `wait&o=${o}` : "fail");
  } catch (e) {
    console.error("pay return", (e as Error)?.message);
    return 가기(`wait&o=${o}`); // 우리 쪽이 넘어졌다 — 실패라고 말하면 두 번 낸다
  }
}
