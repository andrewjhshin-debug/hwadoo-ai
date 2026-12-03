// ─────────────────────────────────────────────────────────────
// 회향 — 하루치를 채운 뒤 넘친 공덕이 한 송이가 되면, 오늘 수행한
// 다른 도반 한 사람에게 연꽃 한 송이가 간다. 보낸 사람은 아무것도 안 받는다.
//
// POST { day }  · Bearer — 한 송이 보낸다. 하루 SEND_CAP 송이까지.
// GET           · Bearer — 받은 송이 수를 돌려주고 0 으로 비운다(팝업 한 번).
//
// 받는 사람 = 오늘 rank-daily 에 줄이 있는 사람(나 빼고) 중 무작위.
// 오늘 아무도 없으면 어제 줄에서. 그래도 없으면 보낸 것으로만 센다.
// ─────────────────────────────────────────────────────────────

import { getAuth } from "firebase-admin/auth";
import { FieldPath, FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { 지갑열기, 무상기한 } from "@/lib/wallet";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SEND_CAP = 5;
const KST = 9 * 3600000;
const dayKey = (back = 0) => new Date(Date.now() + KST - back * 86400000).toISOString().slice(0, 10);

async function who(req: Request): Promise<string | null> {
  const app = adminApp();
  const h = req.headers.get("authorization") ?? "";
  if (!app || !h.startsWith("Bearer ")) return null;
  try { return (await getAuth(app).verifyIdToken(h.slice(7))).uid; } catch { return null; }
}

// ponytail: 하루 줄 전체(최대 5000)를 읽어 고른다. 사람이 늘면 무작위 키 색인으로.
async function pick(db: Firestore, me: string): Promise<string | null> {
  for (const day of [dayKey(), dayKey(1)]) {
    const snap = await db.collection("rank-daily").orderBy(FieldPath.documentId())
      .startAt(`${day}_`).endAt(`${day}_`).select("uid").limit(5000).get();
    const uids = snap.docs.map((d) => String(d.get("uid") ?? "")).filter((u) => u && u !== me);
    if (uids.length) return uids[Math.floor(Math.random() * uids.length)];
  }
  return null;
}

export async function POST(req: Request) {
  const uid = await who(req);
  if (!uid) return Response.json({ error: "no-auth" }, { status: 401 });
  let body: { day?: unknown } = {};
  try { body = await req.json(); } catch { /* 빈 몸통 */ }
  const day = dayKey();
  if (body.day !== undefined && body.day !== day) return Response.json({ error: "day-changed" }, { status: 409 });

  const db = getFirestore(adminApp()!);
  const to = await pick(db, uid);
  const mark = db.doc(`hoehyang-sent/${uid}_${day}`);
  try {
    const sent = await db.runTransaction(async (tx) => {
      const seen = await tx.get(mark);
      const n = seen.exists ? Number(seen.get("n") ?? 0) : 0;
      if (n >= SEND_CAP) return n;
      if (to) {
        const wallet = db.doc(`wallets/${to}`);
        const box = db.doc(`hoehyang-inbox/${to}`);
        const { 지갑: bal } = await 지갑열기(tx, wallet);
        tx.set(wallet, { lotus: bal.lotus + 1, paid: bal.paid, free: bal.free + 1, freeUntil: 무상기한() }, { merge: true });
        tx.set(box, { unseen: FieldValue.increment(1), total: FieldValue.increment(1) }, { merge: true });
      }
      tx.set(mark, { uid, day, n: n + 1, at: FieldValue.serverTimestamp() }, { merge: true });
      return n + 1;
    });
    return Response.json({ ok: true, day, sent }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "write-failed" }, { status: 500 });
  }
}

export async function GET(req: Request) {
  const uid = await who(req);
  if (!uid) return Response.json({ error: "no-auth" }, { status: 401 });
  const db = getFirestore(adminApp()!);
  const box = db.doc(`hoehyang-inbox/${uid}`);
  const got = await db.runTransaction(async (tx) => {
    const s = await tx.get(box);
    const n = s.exists ? Number(s.get("unseen") ?? 0) : 0;
    if (n > 0) tx.set(box, { unseen: 0 }, { merge: true });
    return n;
  });
  return Response.json({ ok: true, got }, { headers: { "Cache-Control": "no-store" } });
}
