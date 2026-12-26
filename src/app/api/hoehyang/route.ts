// ─────────────────────────────────────────────────────────────
// 회향 — 하루치를 채운 뒤 넘친 공덕이 한 송이가 되면, 오늘 수행한
// 다른 도반 한 사람에게 연꽃 한 송이가 간다. 보낸 사람은 아무것도 안 받는다.
//
// POST { day }  · Bearer — 한 송이 보낸다. 하루 SEND_CAP 송이까지.
// GET           · Bearer — 받은 송이 수를 돌려주고 0 으로 비운다(팝업 한 번).
//
// 받는 사람 = 오늘 rank-daily 에 줄이 있는 사람(나 빼고) 중 무작위.
// 오늘 아무도 없으면 지난 이레 줄에서 차례로. 그래도 없으면 다음에 다시 보낸다.
// POST { test: true } — 뒷방 주인만. 자기에게 한 송이 보내 길 전체를 시험한다(하루 몫에 안 센다).
// ─────────────────────────────────────────────────────────────

import { getAuth } from "firebase-admin/auth";
import { FieldPath, FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { 지갑열기, 무상기한 } from "@/lib/wallet";
import { isAdminAccount } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SEND_CAP = 5;
const KST = 9 * 3600000;
const dayKey = (back = 0) => new Date(Date.now() + KST - back * 86400000).toISOString().slice(0, 10);

async function token(req: Request) {
  const app = adminApp();
  const h = req.headers.get("authorization") ?? "";
  if (!app || !h.startsWith("Bearer ")) return null;
  try { return await getAuth(app).verifyIdToken(h.slice(7)); } catch { return null; }
}
const who = async (req: Request) => (await token(req))?.uid ?? null;

// 하루 줄(최대 5000)을 읽어 고른다. 보낼 때마다 읽으면 사람 수 × 5000 읽기라 돈이 샌다(12-25 점검) —
// 후보 줄을 이 인스턴스가 60초 들고 있는다. ponytail: 인스턴스마다 따로 든다. 더 늘면 무작위 키 색인으로.
let held: { at: number; uids: string[] } | null = null;
async function pick(db: Firestore, me: string): Promise<string | null> {
  if (!held || Date.now() - held.at > 60_000) {
    const found = new Set<string>();
    // 사람이 적을 때는 오늘 줄이 비어 있기 쉽다 — 이레 안에서 가까운 날부터
    for (const day of Array.from({ length: 7 }, (_, i) => dayKey(i))) {
      const snap = await db.collection("rank-daily").orderBy(FieldPath.documentId())
        .startAt(`${day}_`).endAt(`${day}_\uf8ff`).select("uid").limit(5000).get();
      for (const d of snap.docs) { const u = String(d.get("uid") ?? ""); if (u) found.add(u); }
      if (found.size > 1) break; // 하나뿐이면 그게 보내는 본인일 수 있다 — 더 거슬러 모은다
    }
    held = { at: Date.now(), uids: [...found] };
  }
  const uids = held.uids.filter((u) => u !== me);
  return uids.length ? uids[Math.floor(Math.random() * uids.length)] : null;
}

export async function POST(req: Request) {
  const t = await token(req);
  const uid = t?.uid ?? null;
  if (!uid) return Response.json({ error: "no-auth" }, { status: 401 });
  let body: { day?: unknown; test?: unknown } = {};
  try { body = await req.json(); } catch { /* 빈 몸통 */ }
  const day = dayKey();
  if (body.test === true) {
    if (!isAdminAccount({ uid, email: t?.email, emailVerified: t?.email_verified })) return Response.json({ error: "not-admin" }, { status: 403 });
    const db = getFirestore(adminApp()!);
    const people = await pick(db, uid); // 읽기 먼저 — 실패하면 아무것도 안 바뀐다
    await db.runTransaction(async (tx) => {
      const wallet = db.doc(`wallets/${uid}`);
      const { 지갑: bal } = await 지갑열기(tx, wallet);
      tx.set(wallet, { lotus: bal.lotus + 1, paid: bal.paid, free: bal.free + 1, freeUntil: 무상기한() }, { merge: true });
      tx.set(db.doc(`hoehyang-inbox/${uid}`), { unseen: FieldValue.increment(1), total: FieldValue.increment(1) }, { merge: true });
    });
    return Response.json({ ok: true, test: true, delivered: true, recipientFound: !!people }, { headers: { "Cache-Control": "no-store" } });
  }
  if (body.day !== undefined && body.day !== day) return Response.json({ error: "day-changed" }, { status: 409 });

  const db = getFirestore(adminApp()!);
  const mark = db.doc(`hoehyang-sent/${uid}_${day}`);
  try {
    // 오늘 몫을 다 보냈으면 받는 사람을 찾지 않는다(줄 읽기가 비싸다). 「없음」과 갈라 돌려준다
    const before = await mark.get();
    if (before.exists && Number(before.get("n") ?? 0) >= SEND_CAP) {
      return Response.json({ ok: false, day, sent: SEND_CAP, delivered: false, reason: "cap" }, { status: 429, headers: { "Cache-Control": "no-store" } });
    }
    const to = await pick(db, uid);
    const sent = await db.runTransaction(async (tx) => {
      const seen = await tx.get(mark);
      const n = seen.exists ? Number(seen.get("n") ?? 0) : 0;
      if (n >= SEND_CAP) return { sent: n, delivered: false, reason: "cap" };
      if (!to) return { sent: n, delivered: false, reason: "none" };
      const wallet = db.doc(`wallets/${to}`);
      const box = db.doc(`hoehyang-inbox/${to}`);
      const { 지갑: bal } = await 지갑열기(tx, wallet);
      tx.set(wallet, { lotus: bal.lotus + 1, paid: bal.paid, free: bal.free + 1, freeUntil: 무상기한() }, { merge: true });
      tx.set(box, { unseen: FieldValue.increment(1), total: FieldValue.increment(1) }, { merge: true });
      tx.set(mark, { uid, day, n: n + 1, at: FieldValue.serverTimestamp() }, { merge: true });
      return { sent: n + 1, delivered: true, reason: "" };
    });
    // cap 은 오늘 끝난 일(429), none 은 잠시 받을 사람이 없는 것(409). 둘 다 2xx 가 아니라 옛 화면도 줄을 안 버린다
    return Response.json({ ok: sent.delivered, day, ...sent }, { status: sent.delivered ? 200 : sent.reason === "cap" ? 429 : 409, headers: { "Cache-Control": "no-store" } });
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
