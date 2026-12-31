// 신고 접수 — 브라우저가 reports에 바로 쓰게 두면 같은 계정이 무한히
// 신고를 밀어 넣을 수 있다. 서버가 대상·횟수·자동 보호 조치를 함께 본다.

import { DOC_ID, UID } from "@/lib/uid";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const WINDOW = 7 * 86_400_000;
const HOLD_AT = 3;
const uidOk = (value: unknown) => typeof value === "string" && UID.test(value);
const idOk = (value: unknown) => typeof value === "string" && DOC_ID.test(value);

export async function POST(req: Request) {
  const app = adminApp();
  if (!app) return Response.json({ error: "server-not-ready" }, { status: 503 });
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, "");
  if (!token) return Response.json({ error: "no-token" }, { status: 401 });
  let uid: string;
  try {
    uid = (await getAuth(app).verifyIdToken(token)).uid;
  } catch {
    return Response.json({ error: "bad-token" }, { status: 401 });
  }

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const kind = body?.kind;
  const targetUid = body?.targetUid;
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 300) : "";
  // 법당 사연(공개 초)과 그 댓글에도 신고 길을 낸다.
  // 여태 쪽지·사연판 댓글·인연 셋뿐이라, **사람이 제일 많이 읽는 글**인
  // 법당 사연에는 신고할 데가 없었다.
  const 갈래들 = ["dm", "comment", "post", "yeon", "candle", "candle-comment", "go-msg", "moment"] as const;
  if (
    typeof kind !== "string" ||
    !(갈래들 as readonly string[]).includes(kind) ||
    !uidOk(targetUid) ||
    targetUid === uid ||
    !reason
  )
    return Response.json({ error: "bad-report" }, { status: 400 });

  const db = getFirestore(app);
  const threadId = body?.threadId;
  const postId = body?.postId;
  const commentId = body?.commentId;
  const candleId = body?.candleId;
  const momentId = body?.momentId;

  // 신고자가 실제로 이 대상을 만난 적 있는지를 먼저 본다. 아무 uid를
  // 찍어 신고함을 오염시키는 길은 이 단계에서 막힌다.
  if (kind === "dm") {
    if (!idOk(threadId)) return Response.json({ error: "bad-thread" }, { status: 400 });
    const thread = await db.doc(`dm-threads/${threadId}`).get();
    const members = thread.data()?.members;
    if (!thread.exists || !Array.isArray(members) || !members.includes(uid) || !members.includes(targetUid))
      return Response.json({ error: "not-member" }, { status: 403 });
  } else if (kind === "comment") {
    if (!idOk(postId) || !idOk(commentId)) return Response.json({ error: "bad-comment" }, { status: 400 });
    const comment = await db.doc(`posts/${postId}/comments/${commentId}`).get();
    if (!comment.exists || comment.data()?.authorUid !== targetUid)
      return Response.json({ error: "not-comment" }, { status: 404 });
  } else if (kind === "post") {
    // 게시판 글 본문 — 여태 댓글만 신고할 수 있었다(12-23 점검, 플레이 UGC 정책)
    if (!idOk(postId)) return Response.json({ error: "bad-post" }, { status: 400 });
    const post = await db.doc(`posts/${postId}`).get();
    if (!post.exists || post.data()?.authorUid !== targetUid)
      return Response.json({ error: "not-post" }, { status: 404 });
  } else if (kind === "moment") {
    // 시절인연 사진 — 올리면 바로 걸리는데 신고할 데가 없었다(12-31)
    if (!idOk(momentId)) return Response.json({ error: "bad-moment" }, { status: 400 });
    const m = await db.doc(`moments/${momentId}`).get();
    if (!m.exists || m.data()?.uid !== targetUid)
      return Response.json({ error: "not-moment" }, { status: 404 });
    // 이미 가린 장 — 공개 문서의 held 는 올린 사람이 미리 심을 수 있어 서버 칸으로 가린다(보안 검사)
    if ((await db.doc(`moment-held/${momentId}`).get()).exists) return Response.json({ ok: true, again: true });
  } else if (kind === "candle") {
    // 공개 초만 신고할 수 있다 — 남의 비공개 초는 애초에 안 보인다
    if (!idOk(candleId)) return Response.json({ error: "bad-candle" }, { status: 400 });
    const c = await db.doc(`candles/${candleId}`).get();
    const d = c.data();
    if (!c.exists || d?.uid !== targetUid || d?.visibility !== "public")
      return Response.json({ error: "not-candle" }, { status: 404 });
  } else if (kind === "candle-comment") {
    if (!idOk(candleId) || !idOk(commentId))
      return Response.json({ error: "bad-candle-comment" }, { status: 400 });
    const c = await db.doc(`candles/${candleId}/comments/${commentId}`).get();
    if (!c.exists || c.data()?.uid !== targetUid)
      return Response.json({ error: "not-candle-comment" }, { status: 404 });
  } else if (kind === "go-msg") {
    // 같이가요 단체방 말 — 그 방 사람(글쓴이·함께 가는 사람)만 신고한다(12-25, 플레이 UGC)
    if (!idOk(postId) || !idOk(commentId)) return Response.json({ error: "bad-go-msg" }, { status: 400 });
    const [m, 글, 장부] = await db.getAll(db.doc(`gogo/p_${postId}/msgs/${commentId}`), db.doc(`posts/${postId}`), db.doc(`gogo/p_${postId}`));
    const 사람 = (장부.data()?.people ?? {}) as Record<string, unknown>;
    const 방사람 = 글.data()?.authorUid === uid || !!사람[uid];
    if (!m.exists || m.data()?.uid !== targetUid || !방사람)
      return Response.json({ error: "not-go-msg" }, { status: 404 });
  } else {
    const day = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
    const picks = await db.doc(`yeon-daily/${uid}_${day}`).get();
    const listed = [...(picks.data()?.picks ?? []), ...(picks.data()?.pin ?? [])];
    if (!listed.includes(targetUid)) return Response.json({ error: "not-today" }, { status: 403 });
  }

  const now = Date.now();
  // 같은 사람은 같은 대상에 7일에 한 번만. guard는 kind까지 나눠야
  // 댓글 하나의 신고가 인연 카드에 영향을 주지 않는다.
  const subject =
    kind === "comment"
      ? `${postId}_${commentId}`
      : kind === "post"
        ? String(postId)
      : kind === "moment"
        ? String(momentId)
      : kind === "candle"
        ? String(candleId)
        : kind === "candle-comment" || kind === "go-msg"
          ? `${kind === "go-msg" ? postId : candleId}_${commentId}`
          : kind === "dm"
            ? String(threadId)
            : String(targetUid);
  const guard = db.doc(`report-guards/${kind}_${subject}`);
  const report = db.collection("reports").doc();
  // 쪽지 신고는 신고 순간의 상대 말을 증거로 떠 둔다 — 상대가 탈퇴하면 방의 말이 비워진다(12-23 보안 리뷰).
  // reports 는 관리자만 읽는다
  const 증거 = kind === "dm"
    ? (await db.collection(`dm-threads/${threadId}/messages`).where("uid", "==", targetUid).orderBy("createdAt", "desc").limit(300).get()) // 최근 것부터 — 옛 말로 50칸을 채워 새 말을 숨기지 못하게
        .docs.map((d) => ({ body: String(d.data().body ?? "").slice(0, 500), at: d.data().createdAt?.toMillis?.() ?? 0 }))
    : undefined;
  const outcome = await db.runTransaction(async (tx) => {
    const prior = await tx.get(guard);
    // 한 사람이 하루에 열 건까지 — 계정 하나로 댓글을 줄줄이 가리는 걸 막는다
    const 하루 = db.doc(`report-limits/${uid}_${new Date(now + 9 * 3_600_000).toISOString().slice(0, 10)}`);
    const 쓴수 = Number((await tx.get(하루)).data()?.n ?? 0);
    // 읽기는 쓰기보다 먼저(트랜잭션 규칙)
    const 원문 = kind === "comment" ? (await tx.get(db.doc(`posts/${postId}/comments/${commentId}`))).data()?.body
      : kind === "candle-comment" ? (await tx.get(db.doc(`candles/${candleId}/comments/${commentId}`))).data()?.body
      : kind === "go-msg" ? (await tx.get(db.doc(`gogo/p_${postId}/msgs/${commentId}`))).data()?.text
      : undefined;
    // 글·초 신고도 그 순간의 내용을 떠 둔다(글 본문은 4000자까지라 자르지 않게)
    const 몸 = kind === "post" ? (await tx.get(db.doc(`posts/${postId}`))).data()
      : kind === "candle" ? (await tx.get(db.doc(`candles/${candleId}`))).data()
      : kind === "moment" ? (await tx.get(db.doc(`moments/${momentId}`))).data()
      : undefined;
    const 큰그림 = kind === "moment" ? (await tx.get(db.doc(`moment-photos/${momentId}`))).data() : undefined;
    const 가렸나 = kind === "moment" && (await tx.get(db.doc(`moment-held/${momentId}`))).exists;
    const 떠둠 = 몸 ? {
      snapshot: kind === "post"
        ? { title: String(몸.title ?? "").slice(0, 200), body: String(몸.body ?? "").slice(0, 4000), photo: typeof 몸.photo === "string" ? 몸.photo.slice(0, 500) : null }
        : kind === "moment"
        ? { title: String(몸.place ?? "").slice(0, 100), body: String(몸.what ?? "").slice(0, 300), photo: typeof 몸.thumb === "string" ? 몸.thumb : null }
        : { wish: String(몸.wish ?? "").slice(0, 1000), forName: String(몸.forName ?? "").slice(0, 100) },
    } : {};
    const old = prior.data() ?? {};
    const fresh = typeof old.from === "number" && now - old.from < WINDOW;
    const reporters = fresh && Array.isArray(old.reporters)
      ? old.reporters.filter((x): x is string => typeof x === "string").slice(0, 20)
      : [];
    if (reporters.includes(uid)) return { again: true, count: reporters.length };
    if (쓴수 >= 10) return { limited: true };
    tx.set(하루, { n: 쓴수 + 1 }, { merge: true });
    const next = [...reporters, uid];
    tx.set(guard, { from: fresh ? old.from : now, reporters: next, count: next.length, updatedAt: now }, { merge: true });
    tx.set(report, {
      kind, targetUid, byUid: uid, reason, status: "open", createdAt: FieldValue.serverTimestamp(),
      ...(kind === "dm" ? { threadId, evidence: 증거 ?? [], evidenceAt: now, evidenceCut: (증거?.length ?? 0) >= 300 } : {}),
      ...(kind === "comment" ? { postId, commentId } : {}),
      ...(kind === "post" ? { postId } : {}),
      ...(kind === "moment" ? { momentId } : {}),
      ...(kind === "candle" ? { candleId } : {}),
      ...(kind === "candle-comment" ? { candleId, commentId } : {}),
      ...(kind === "go-msg" ? { postId, msgId: commentId } : {}),
      // 신고 순간의 원문 — 쓴 사람이 탈퇴해 댓글이 비워져도 뒷방이 본다(12-23 보안 리뷰)
      ...(typeof 원문 === "string" ? { original: 원문.slice(0, 1000) } : {}),
      ...떠둠,
    });
    // 신고한 대화는 그 자리에서 멈춘다 — 청소년보호정책에 적어 둔 대로(차단과 같은 상태)
    if (kind === "dm") tx.set(db.doc(`dm-threads/${threadId}`), { status: "blocked" }, { merge: true });
    // 목록은 누구나 읽는 칸이라 표시만 달면 그림이 그대로 읽힌다 — 내용을 서버만 읽는 칸으로 옮긴다. 되돌리기는 yeon/moderate
    if (next.length >= HOLD_AT && kind === "moment" && 몸 && !가렸나) {
      // 아는 칸만 길이를 재어 옮긴다 — 넘치는 문서로 옮기기를 깨뜨려 안 가려지게 하지 못하게. 그림 칸 이름의 ~ 는 손님 문서 이름에 못 쓰는 글자다
      const 글 = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
      tx.set(db.doc(`moment-held/${momentId}`), { heldAt: now, keep: { place: 글(몸.place, 30), what: 글(몸.what, 200), tags: (Array.isArray(몸.tags) ? 몸.tags : []).slice(0, 5).map((t) => 글(t, 40)), thumb: 글(몸.thumb, 220_000) } });
      if (큰그림) {
        tx.set(db.doc(`moment-held/${momentId}~photo`), { heldAt: now, keep: { uid: 글(큰그림.uid, 200), photo: 글(큰그림.photo, 900_000).match(/^data:image\/[\w+.-]+;base64,[A-Za-z0-9+/=]+$/)?.[0] ?? "" } }); // 그림이 아니면 버린다 — 한글로 채워 문서 한도를 넘기면 가리기가 통째로 실패한다
        tx.delete(db.doc(`moment-photos/${momentId}`));
      }
      tx.update(db.doc(`moments/${momentId}`), { held: true, heldAt: now, place: "", what: "", tags: [], thumb: "" });
    }
    if (next.length >= HOLD_AT && kind === "yeon") {
      tx.set(db.doc(`yeon-profiles/${targetUid}`), {
        reportHold: true,
        state: "심사중",
        reportHoldAt: now,
      }, { merge: true });
    }
    // 셋이 신고하면 먼저 가린다 — 사람이 보기 전에 글이 내려간다.
    // 지우지는 않는다. 뒷방이 풀 수 있어야 오신고가 되돌려진다.
    if (next.length >= HOLD_AT && kind === "candle") {
      tx.set(db.doc(`candles/${candleId}`), { held: true, heldAt: now }, { merge: true });
    }
    if (next.length >= HOLD_AT && kind === "candle-comment") {
      tx.set(db.doc(`candles/${candleId}/comments/${commentId}`), {
        held: true,
        body: "검토 중인 댓글입니다.",
      }, { merge: true });
    }
    // 게시판 댓글은 **한 번만 신고돼도** 곧장 가린다 — 형: 「신고하자마자 아묻따 신고된 댓글입니다, 골스처럼」.
    // 지우지는 않는다(원문은 reports 에 남고, 뒷방이 되돌릴 수 있다)
    if (kind === "comment") {
      // 원문은 신고 문서에 고스란히 남긴다 — 뒷방이 보고 되돌릴 수 있게
      if (typeof 원문 === "string") tx.set(report, { original: 원문.slice(0, 1000) }, { merge: true });
      tx.set(db.doc(`posts/${postId}/comments/${commentId}`), {
        deleted: true,
        reported: true,
        body: "신고된 댓글입니다",
      }, { merge: true });
    }
    return { again: false, count: next.length, held: next.length >= HOLD_AT };
  });
  if ("limited" in outcome) return Response.json({ error: "too-many" }, { status: 429 });
  return Response.json({ ok: true, ...outcome });
}
