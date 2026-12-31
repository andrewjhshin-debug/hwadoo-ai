// ─────────────────────────────────────────────────────────────
// 예불 종 발송 — Vercel 크론(vercel.json)이 하루 다섯 번(KST 04:00 · 07:00 ·
// 11:30 · 15:00 · 18:00) 이 문을 두드린다. 깃허브 액션(bells.yml)은 놓쳤을 때의 덤.
// 처음엔 깃허브만 두드렸는데 몇 시간씩 어긋나 새벽·아침 종이 한 번도 안 나갔다(12-31).
// · 인증: Bearer CRON_SECRET — 미설정이면 차단(fail-closed)
// · 지금 KST 「시」에 든 종을 찾아(slotNow), 그 종을 고른 토큰
//   (push-tokens.bells array-contains)에만 보낸다
// · 둘이 두드리고 Vercel 도 가끔 두 번 부른다 — ops/bells 에 오늘 울린 표를 남겨 한 번만 울린다
// · data-only 페이로드 — 알림 표시는 서비스 워커가 한 번만 한다
// ─────────────────────────────────────────────────────────────

import { getFirestore } from "firebase-admin/firestore";
import { getMessaging, type TokenMessage } from "firebase-admin/messaging";
import { adminApp, BATCH, cleanDeadTokens, pushMessage } from "@/lib/firebaseAdmin";
import { bellLine, kstDay, slotNow } from "@/lib/bellLines";
import { dayNameOf } from "@/lib/bellDay";
import { feastOf } from "@/lib/feast";
import { SITE_URL } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const app = adminApp();
  if (!app) {
    return Response.json({ error: "not configured" }, { status: 503 });
  }

  const now = Date.now();
  const slotId = slotNow(now);
  if (!slotId) {
    return Response.json({ slot: null, sent: 0 });
  }

  const db = getFirestore(app);
  const mark = db.doc("ops/bells");
  const today = kstDay(now);
  const first = await db.runTransaction(async (tx) => {
    if ((await tx.get(mark)).get(slotId) === today) return false;
    tx.set(mark, { [slotId]: today }, { merge: true });
    return true;
  });
  if (!first) {
    return Response.json({ slot: slotId, sent: 0, already: true });
  }
  const messaging = getMessaging(app);

  const snapshot = await db
    .collection("push-tokens")
    .where("bells", "array-contains", slotId)
    .get();
  const tokens = snapshot.docs.map((d) => d.id);
  if (tokens.length === 0) {
    return Response.json({ slot: slotId, sent: 0 });
  }

  const { title, body, to } = bellLine(slotId, now, feastOf(today)?.name ?? dayNameOf(today));
  const data = { title, body, url: SITE_URL + to };
  const messages: TokenMessage[] = tokens.map((token) => pushMessage(token, data));

  let sent = 0;
  const dead: string[] = [];
  for (let i = 0; i < messages.length; i += BATCH) {
    const batch = messages.slice(i, i + BATCH);
    const result = await messaging.sendEach(batch);
    sent += result.successCount;
    result.responses.forEach((r, idx) => {
      const code = r.error?.code ?? "";
      if (
        code === "messaging/registration-token-not-registered" ||
        code === "messaging/invalid-argument"
      ) {
        dead.push(batch[idx].token);
      }
    });
  }
  const cleaned = await cleanDeadTokens(db, dead);

  return Response.json({ slot: slotId, sent, cleaned });
}
