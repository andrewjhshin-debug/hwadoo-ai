// ─────────────────────────────────────────────────────────────
// 아침 문안 발송 — Vercel Cron 이 매일 00:00 UTC(09:00 KST)에 부른다
// (vercel.json 의 "0 0 * * *" 와 같은 시각).
// · CRON_SECRET Bearer 검사 — 미설정이면 차단(fail-closed)
// · FIREBASE_SERVICE_ACCOUNT (JSON 문자열)가 없으면 503 — 아직 준비 전
// · data-only 페이로드 — 알림 표시는 서비스 워커가 한 번만 한다
// · 로그인한 구독자는 문안을 골라 보낸다 — 익음 > 든 날수 > 기본(bellLines.ts)
//   (users/{uid}.store.current 를 읽어 지금 든 화두의 사정을 살핀다)
// · 죽은 토큰(등록 해제·형식 오류)은 장부에서 걷어낸다
// ─────────────────────────────────────────────────────────────

import type { App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { getMessaging, type TokenMessage } from "firebase-admin/messaging";
import { getStorage } from "firebase-admin/storage";
import { adminApp, BATCH, cleanDeadTokens, pushMessage } from "@/lib/firebaseAdmin";
import { dayNameOf } from "@/lib/bellDay";
import { bellLine, dayLine, holdingLine, kstDay, type BellLine } from "@/lib/bellLines";
import { feastOf } from "@/lib/feast";
import { 정지표뿐 } from "@/lib/yeonPick";
import { SITE_URL } from "@/lib/config";
import { 결제정리 } from "@/lib/kakaopay";
import { milestoneMail, sendMail } from "@/lib/mail";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60; // 계정이 늘면 메일 발송에 시간이 걸린다 — 여유를 둔다

const DAY_MS = 24 * 60 * 60 * 1000;

/** 즉석 인증 사진은 매일 한 번, 30일이 지난 것은 원본까지 함께 걷는다. */
async function clearExpiredYeonProofs(app: App, db: ReturnType<typeof getFirestore>, now: number) {
  const expired = await db.collection("yeon-profiles")
    .where("photoProof.expiresAt", "<=", now)
    .limit(100)
    .get();
  let cleared = 0;
  for (const row of expired.docs) {
    const proof = row.get("photoProof") as { path?: unknown; expiresAt?: unknown } | undefined;
    if (typeof proof?.path !== "string" || typeof proof?.expiresAt !== "number" || proof.expiresAt > now) continue;
    // 못 지웠으면 가리키는 칸을 남긴다 — 내일 다시 지운다
    if (!(await getStorage(app).bucket().file(proof.path).delete({ ignoreNotFound: true }).then(() => true, () => false))) continue;
    // 통과한 사람은 **사진만** 걷고 「통과」는 남긴다 — 통째로 지우니 서른 날 뒤엔 조용히 인연에서 빠졌다(12-31 점검)
    // 심사 기다리는 새 사진이 있으면 견줄 것이 사라지니 다시 찍게 한다
    const 새사진 = ((row.get("photos") ?? []) as { state?: string }[]).some((f) => f.state === "pending");
    if ((proof as { state?: unknown }).state === "ok" && !새사진)
      await row.ref.update({ "photoProof.path": FieldValue.delete(), "photoProof.expiresAt": FieldValue.delete() });
    else await row.ref.update({ photoProof: FieldValue.delete() });
    cleared += 1;
  }
  return cleared;
}

/** 신고 사본과, 정지된 채 나간 사람의 정지 표 — 한 해가 지나면 지운다(방침 2절, 형: 「1년으로」 12-31) */
async function 한해지난것(db: ReturnType<typeof getFirestore>, now: number) {
  const 끝 = now - 365 * DAY_MS;
  const 묶음 = await Promise.all([
    db.collection("reports").where("createdAt", "<=", new Date(끝)).limit(200).get(),
    db.collection("moment-held").where("heldAt", "<=", 끝).limit(20).get(), // 큰 그림이라 조금씩
    db.collection("yeon-left").where("at", "<=", 끝).limit(200).get(), // 서버만 쓰는 칸
  ]);
  const wb = db.batch();
  묶음.forEach((s) => s.docs.forEach((d) => wb.delete(d.ref)));
  // 정지 표일 때만 지운다 — 그 사이 풀려 다시 쓰는 프로필이면 표만 걷는다(보안 검사)
  const 프 = 묶음[2].empty ? [] : await db.getAll(...묶음[2].docs.map((d) => db.doc(`yeon-profiles/${d.id}`)));
  프.forEach((d) => { if (정지표뿐(d.data())) wb.delete(d.ref); });
  await wb.commit();
}

// ── 문안 고르기 — 순수 함수들 (서버에서 store 를 방어적으로 읽는다) ──

// 지금 든 화두에서 문안 판별에 필요한 것만 추린 모양
type CurrentSession = {
  receivedAt: number; // 화두를 받은 시각 (epoch ms)
  durationDays: number; // 참구 기간 (0 = 스스로 정함)
  hasJournal: boolean; // 회향(답)을 이미 썼는가
};

// 참구 기간 한글 이름 — src/lib/store.ts 의 durationLabel 과 같은 매핑
function durationLabel(days: number): string {
  if (days === 1) return "하루";
  if (days === 2) return "이틀";
  if (days === 3) return "사흘";
  if (days === 5) return "닷새";
  if (days === 7) return "이레";
  if (days === 21) return "삼칠일";
  if (days === 49) return "사십구일";
  if (days === 108) return "백팔일";
  return `${days}일`;
}

// 받침이 있으면 "이", 없으면 "가" — "하루가 지났습니다 / 삼칠일이 지났습니다"
function subjectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return "이"; // 한글 밖 — 무난한 쪽
  return (code - 0xac00) % 28 === 0 ? "가" : "이";
}

// users/{uid} 문서의 store.current 를 방어적으로 파싱 — 모양이 어긋나면 null
function parseCurrentSession(store: unknown): CurrentSession | null {
  if (!store || typeof store !== "object") return null;
  const current = (store as { current?: unknown }).current;
  if (!current || typeof current !== "object") return null;
  const c = current as Record<string, unknown>;
  if (typeof c.receivedAt !== "number" || typeof c.durationDays !== "number") {
    return null;
  }
  return {
    receivedAt: c.receivedAt,
    durationDays: c.durationDays,
    hasJournal: typeof c.journal === "string" && c.journal.trim().length > 0,
  };
}

type Payload = { title: string; body: string; url: string };

const payload = ({ title, body, to }: BellLine): Payload => ({ title, body, url: SITE_URL + to });

// 이 아침, 이 사람에게 갈 문안 — 우선순위: 익음 > 이름 있는 날 > 든 날수 > 기본
function morningPayload(session: CurrentSession | null, now: number): Payload {
  const 오늘 = kstDay(now), 날 = feastOf(오늘)?.name ?? dayNameOf(오늘);
  if (!session || session.hasJournal) return payload(bellLine("0900", now, 날));

  // 익음 — 잠금이 풀렸는데 아직 답을 쓰지 않았다 (수동(0)은 익는 날이 없다)
  if (session.durationDays >= 1 && now >= session.receivedAt + session.durationDays * DAY_MS) {
    const label = durationLabel(session.durationDays);
    return payload({ title: `${label}${subjectParticle(label)} 지났습니다`, body: "이제 답을 쓸 수 있습니다. 물음이 기다립니다.", to: "/" });
  }
  // 날수는 첫 화면이 세는 것과 같다(store.ts dayCount)
  return payload(dayLine("0900", 날) ?? holdingLine(Math.max(1, Math.floor((now - session.receivedAt) / DAY_MS) + 1), now));
}

// 화두 하루·사흘·이레 익음 메일 — 푸시 구독 여부와 무관하게 로그인 계정
// 전체(users 컬렉션)를 살핀다. 익은 바로 그날 하루만 보낸다(재전송 없음) —
// 답을 쓸 때까지 매일 뜨는 푸시와 달리, 메일은 한 번이면 충분하다.
async function sendMilestoneMails(app: App, now: number): Promise<number> {
  const db = getFirestore(app);
  const auth = getAuth(app);
  // kv(칸마다 최대 60KB)까지 통째로 읽으면 가입자가 늘 때 메모리·60초를 넘긴다 — 쓰는 두 칸만(12-25 점검)
  const snap = await db.collection("users").select("emailOptOut", "store").get();
  let sent = 0;
  for (const doc of snap.docs) {
    if (doc.get("emailOptOut") === true) continue; // 이메일 알림을 끈 계정
    const session = parseCurrentSession(doc.get("store"));
    if (!session || session.durationDays < 1 || session.hasJournal) continue;
    const elapsedDays = Math.floor((now - session.receivedAt) / DAY_MS);
    if (elapsedDays !== session.durationDays) continue; // 익은 바로 그날만
    try {
      const { email } = await auth.getUser(doc.id);
      if (!email) continue;
      if ((await sendMail(email, milestoneMail(session.durationDays))).ok) sent++;
    } catch {
      // 이 사람만 건너뛰고 나머지는 계속
    }
  }
  return sent;
}

/**
 * 조용한 방 걷기 — 아무 말 없이 사흘.
 *
 * 인연이 닿으면 쪽지방이 열린다(api/yeon/hap). 그런데 열어 놓고 아무도
 * 말을 안 거는 방이 쌓이면 쪽지함이 쓸모없어진다 — 열 줄 중 아홉이
 * 「인사도 안 한 사람」이면 아무도 안 연다.
 *
 * 그래서 **한 마디도 오가지 않은 방만** 걷는다. 말이 한 번이라도 오갔으면
 * 그건 사람 사이의 일이지 판이 치울 것이 아니다.
 *
 * 닫는 것은 방을 **지우는 것**이다 — 「닫힘」 표를 남기면 쪽지함이 그걸
 * 또 그려야 하고, 결국 같은 자리를 먹는다. 말이 없었으니 잃을 것도 없다.
 * 닿았던 자국(yeon-matches)은 남긴다 — 다시 뽑히지 않게 하는 근거다.
 */
async function 조용한방걷기(app: App): Promise<number> {
  const db = getFirestore(app);
  const 지금 = Date.now();
  const s = await db
    .collection("yeon-matches")
    .where("closed", "==", false)
    .where("quietUntil", "<", 지금)
    .limit(200)
    .get();
  let 몇 = 0;
  for (const d of s.docs) {
    const thread: string | undefined = d.data().thread;
    try {
      if (thread) {
        const t = await db.doc(`dm-threads/${thread}`).get();
        // 한 마디라도 오갔으면 두고, 표만 내린다
        if (t.exists && (t.data()!.msgCount ?? 0) > 0) {
          await d.ref.set({ closed: true }, { merge: true });
          continue;
        }
        if (t.exists) await t.ref.delete();
      }
      // **thread 칸을 비운다.** 방을 지워 놓고 가리키는 자국만 남기면,
      // 둘이 다시 만나 한쪽이 합장할 때 hap 이 「방은 이미 있다」며 그
      // 죽은 id 를 돌려준다 — 「인연이 닿았습니다」가 뜨는데 쪽지함엔
      // 아무것도 없다. 그 짝은 그 뒤로 영영 새 방을 못 연다.
      await d.ref.set(
        { closed: true, closedAt: 지금, thread: FieldValue.delete() },
        { merge: true }
      );
      몇 += 1;
    } catch {
      // 한 방이 안 닫혀도 나머지는 닫는다
    }
  }
  return 몇;
}

export async function GET(request: Request) {
  // 인증 — 문이 잠겨 있지 않으면 아예 열지 않는다(fail-closed).
  // CRON_SECRET 이 없으면 아무나 이 문을 두드려 전체 발송을 시킬 수 있으므로,
  // 시크릿 미설정은 곧 차단이다 (Vercel 환경변수에 반드시 넣을 것).
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const app = adminApp();
  if (!app) {
    return Response.json({ error: "not configured" }, { status: 503 });
  }

  const db = getFirestore(app);
  const messaging = getMessaging(app);
  await 결제정리(db).catch((e) => console.error("결제정리", (e as Error)?.message));
  await 한해지난것(db, Date.now()).catch((e) => console.error("한해지난것", (e as Error)?.message));
  const proofCleared = await clearExpiredYeonProofs(app, db, Date.now()).catch(() => 0);

  // 화두 하루·사흘·이레 익음 메일 — 푸시 구독 여부와 무관하게 계정 전체를 살핀다.
  // 딱 익은 그날 하루만 보낸다(매일 재전송하지 않는다) — 답을 쓸 때까지
  // 매일 뜨는 푸시와 달리, 메일은 한 번이면 충분하다.
  // (반드시 기다린다 — 서버리스는 응답을 돌려주면 나머지 일을 이어 하지 않는다)
  // **알림 뒤에** 부른다 — 메일이 한 통씩 나가 60초를 다 쓰면 아무도 아침 알림을 못 받는다(12-31 점검)
  const 메일 = () => sendMilestoneMails(app, Date.now()).catch(() => 0);

  // 조용한 방 걷기 — 인연이 닿았는데 사흘 동안 서로 한 마디도 없으면
  // 그 방은 조용히 닫는다(yeonPick.ts QUIET_HOURS).
  // 여기 얹는 까닭 — 크론 한 자리를 더 파면 공짜 판의 몫을 쓴다.
  // 하루 한 번이면 충분한 일이라 아침 문안과 같은 걸음으로 간다.


  // 장부의 토큰 전부 — 문서 ID가 곧 토큰, uid 가 있으면 로그인 구독자다
  const snapshot = await db.collection("push-tokens").get();
  const entries = snapshot.docs.map((d) => {
    const uid = d.get("uid");
    return { token: d.id, uid: typeof uid === "string" && uid ? uid : null };
  });
  if (entries.length === 0) {
    return Response.json({ sent: 0, failed: 0, cleaned: 0, mailed: await 메일(), proofCleared });
  }

  // uid 별 users 문서는 한 번만 읽는다 — 한 사람이 여러 기기로 구독해도
  const uids = [
    ...new Set(
      entries.map((e) => e.uid).filter((u): u is string => u !== null)
    ),
  ];
  const sessions = new Map<string, CurrentSession | null>();
  await Promise.all(
    uids.map(async (uid) => {
      try {
        const userSnap = await db.collection("users").doc(uid).get();
        sessions.set(
          uid,
          parseCurrentSession(userSnap.exists ? userSnap.get("store") : null)
        );
      } catch {
        sessions.set(uid, null); // 못 읽으면 기본 문안으로
      }
    })
  );

  // data-only — notification 필드를 쓰면 브라우저가 한 번 더 띄워 중복된다
  const now = Date.now();
  const messages: TokenMessage[] = entries.map((e) => {
    const data = morningPayload(
      e.uid ? (sessions.get(e.uid) ?? null) : null,
      now
    );
    return pushMessage(e.token, data);
  });

  let sent = 0;
  let failed = 0;
  const dead: string[] = [];

  // 토큰마다 문안이 다르니 sendEach — 500개씩 끊어 보낸다
  for (let i = 0; i < messages.length; i += BATCH) {
    const batch = messages.slice(i, i + BATCH);
    const result = await messaging.sendEach(batch);
    sent += result.successCount;
    failed += result.failureCount;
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

  // 죽은 토큰 청소 — 실패한 묶음은 다음 아침에 다시
  const cleaned = await cleanDeadTokens(db, dead);
  const mailed = await 메일();

  // 조용한 방 걷기 — 푸시·메일을 다 보낸 **뒤**에 한다.
  // 앞에 세우면 60초 한도를 이 일이 먼저 먹어, 사람이 늘수록 아침 문안이
  // 못 나갈 수 있다. 이건 급하지 않은 청소다.
  const 닫은방 = await 조용한방걷기(app).catch(() => 0);
  return Response.json({ sent, failed, cleaned, mailed, closed: 닫은방, proofCleared });
}
