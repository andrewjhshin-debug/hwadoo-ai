// 회원 탈퇴 — 본인이 최근 로그인으로 다시 확인한 경우에만 자기 데이터를 걷는다.
// 주문·결제 장부는 법정 보존 대상일 수 있어 여기서 지우지 않는다.

import { getAuth } from "firebase-admin/auth";
import { getDatabaseWithUrl } from "firebase-admin/database";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { adminApp } from "@/lib/firebaseAdmin";
import { 갖춘지갑 } from "@/lib/wallet";
import { 묶였나 } from "@/lib/yeonPick";

const RTDB_URL = "https://hwadu-9dc7b-default-rtdb.asia-southeast1.firebasedatabase.app"; // hall/people 과 같은 곳

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function deleteSubcollection(ref: FirebaseFirestore.DocumentReference) {
  const rows = await ref.listCollections();
  for (const col of rows) {
    const docs = await col.listDocuments();
    for (let i = 0; i < docs.length; i += 400) {
      const batch = ref.firestore.batch();
      docs.slice(i, i + 400).forEach((doc) => batch.delete(doc));
      await batch.commit();
    }
  }
}

export async function POST(req: Request) {
  const app = adminApp();
  if (!app) return Response.json({ error: "server-not-ready" }, { status: 503 });
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, "");
  if (!token) return Response.json({ error: "no-token" }, { status: 401 });

  let uid = "";
  try {
    const decoded = await getAuth(app).verifyIdToken(token);
    // 탈퇴는 되돌릴 수 없다. 오래된 탭·탈취된 토큰만으로는 못 지우게 한다.
    if (!decoded.auth_time || Date.now() / 1000 - decoded.auth_time > 10 * 60)
      return Response.json({ error: "recent-login-needed" }, { status: 403 });
    uid = decoded.uid;
  } catch {
    return Response.json({ error: "bad-token" }, { status: 401 });
  }

  const db = getFirestore(app);
  const profile = db.doc(`yeon-profiles/${uid}`);

  // 열어 둔 결제창부터 닫는다 — 탈퇴한 뒤에 승인되면 받을 사람 없이 돈만 나간다
  const 열린결제 = await db.collection("orders").where("uid", "==", uid).where("status", "==", "ready").limit(400).get();
  await Promise.all(열린결제.docs.map((d) => d.ref.update({ status: "failed" })));

  // 먼저 화면에서 사라지는 개인정보부터 걷고, 실패하더라도 인증 계정은
  // 마지막까지 남겨 재시도할 수 있게 한다.
  await Promise.all([
    deleteSubcollection(profile),
    deleteSubcollection(db.doc(`yeon-blocks/${uid}`)),
    deleteSubcollection(db.doc(`yeon-owed/${uid}`)),
    deleteSubcollection(db.doc(`yeon-prefs/${uid}`)),
    deleteSubcollection(db.doc(`saju-users/${uid}`)),
  ]);

  const ownDaily = await db.collection("yeon-daily").where("uid", "==", uid).limit(400).get();
  const ownTokens = await db.collection("push-tokens").where("uid", "==", uid).limit(400).get();
  const 내프 = (await profile.get()).data();
  const batch = db.batch();
  // 정지·신고로 묶인 채 나가면 번호와 정지 사실만 남긴다 — 카카오·네이버는 다시 와도 uid 가 같아 정지가 풀렸다.
  // 한 해 뒤 아침 일(/api/push/daily)이 지운다. 방침 2절에 적어 두었다(형: 「1년으로」 12-31)
  if (묶였나(내프)) {
    batch.set(profile, { uid, state: "정지" });
    // 나간 날은 손님이 못 쓰는 칸에 — 프로필에 적으면 미리 옛 날짜를 심어 두고 정지 뒤 저절로 지워지게 할 수 있다(보안 검사)
    batch.set(db.doc(`yeon-left/${uid}`), { at: Date.now() });
  } else {
    batch.delete(profile);
    batch.delete(db.doc(`yeon-left/${uid}`));
  }
  batch.delete(db.doc(`users/${uid}`));
  batch.delete(db.doc(`tower-ranks/${uid}`));
  batch.delete(db.doc(`saju-users/${uid}`));
  batch.delete(db.doc(`yeon-pins/${uid}`));
  ownDaily.docs.forEach((doc) => batch.delete(doc.ref));
  ownTokens.docs.forEach((doc) => batch.delete(doc.ref));
  await batch.commit();

  // 검수(2026-11-24): 순위 줄 — 이제 앱 전체가 공덕을 순위에 올린다(VisitLedger → startRankSync).
  // 지운 사람이 그날 판과 사람 수에 남지 않게 함께 걷는다
  for (;;) {
    const ownRank = await db.collection("rank-daily").where("uid", "==", uid).limit(400).get();
    if (ownRank.empty) break;
    const rb = db.batch();
    ownRank.docs.forEach((d) => rb.delete(d.ref));
    await rb.commit();
    if (ownRank.size < 400) break;
  }
  await db.doc(`rank-sutra/${uid}`).delete().catch(() => {});
  await db.doc(`hoehyang-inbox/${uid}`).delete().catch(() => {});
  const sent = await db.collection("hoehyang-sent").where("uid", "==", uid).limit(400).get();
  if (!sent.empty) { const sb = db.batch(); sent.docs.forEach((d) => sb.delete(d.ref)); await sb.commit(); }

  // 12-17 출시 점검: 방침은 「탈퇴 시 지체 없이 파기」인데 걷지 않던 칸들.
  // 내 글(댓글 줄기째)·시절인연·초·알림·알림 낱말·우리 절·선지식 횟수.
  // 연꽃 지갑·주문은 위 주석대로 결제 장부라 남긴다.
  for (const [col, field] of [["posts", "authorUid"], ["moments", "uid"], ["moment-photos", "uid"], ["candles", "uid"]] as const) {
    for (;;) {
      const own = await db.collection(col).where(field, "==", uid).limit(100).get();
      if (own.empty) break;
      await Promise.all(own.docs.map((d) => db.recursiveDelete(d.ref)));
      if (own.size < 100) break;
    }
  }
  // 12-23 2차 점검: 방침의 「댓글·쪽지·방문한 절」과 같이가요·의견도 걷는다.
  // 하나라도 실패하면 인증 계정을 지우지 않고 500 — 다시 누르면 남은 것부터 이어 걷는다(12-23 보안 리뷰)
  let 실패 = false;
  const 갈래 = (p: Promise<unknown>) => p.catch((e) => { 실패 = true; console.warn("[erase]", e); });
  /** 질의가 빌 때까지 300개씩 */
  const 다 = async (q: () => FirebaseFirestore.Query, each: (b: FirebaseFirestore.WriteBatch, d: FirebaseFirestore.QueryDocumentSnapshot) => void) => {
    for (;;) {
      const snap = await q().limit(300).get();
      if (snap.empty) return;
      const wb = db.batch();
      snap.docs.forEach((d) => each(wb, d));
      await wb.commit();
      if (snap.size < 300) return;
    }
  };
  // 남의 글 아래 내 댓글 — 줄기가 끊기지 않게 지우지 않고 비운다
  await 갈래(다(() => db.collectionGroup("comments").where("authorUid", "==", uid),
    (wb, d) => wb.update(d.ref, { body: "삭제된 댓글입니다", authorUid: null, authorName: null, deleted: true })));
  // 남의 초 아래 내 댓글 — 그쪽은 uid·by 칸을 쓴다
  await 갈래(다(() => db.collectionGroup("comments").where("uid", "==", uid),
    (wb, d) => wb.update(d.ref, { body: "삭제된 댓글입니다", uid: "left", by: "탈퇴한 사용자" })));
  // 쪽지 — 상대의 기록과 신고 증거는 남기고 내 말과 이름만 비운다
  await 갈래((async () => {
    const { FieldValue, FieldPath } = await import("firebase-admin/firestore");
    const rooms = await db.collection("dm-threads").where("members", "array-contains", uid).get();
    for (const room of rooms.docs) {
      // 열린 신고가 걸린 방이면 비우기 전에 내 말을 신고서에 떠 둔다 — 탈퇴로 증거를 지우지 못하게
      const 신고 = await db.collection("reports").where("threadId", "==", room.id).where("status", "==", "open").limit(10).get();
      // 나를 신고한 것만, 아직 증거가 안 떠진 것만 — 남의 증거를 덮지 않고, 재시도가 빈 값으로 덮지 않게
      const 내신고 = 신고.docs.filter((r) => r.data().targetUid === uid && !r.data().evidenceAtErase);
      if (내신고.length) {
        const 말 = (await room.ref.collection("messages").where("uid", "==", uid).orderBy("createdAt", "desc").limit(300).get())
          .docs.map((d) => ({ body: String(d.data().body ?? "").slice(0, 500), at: d.data().createdAt?.toMillis?.() ?? 0 }));
        if (말.length) {
          const eb = db.batch();
          내신고.forEach((r) => eb.update(r.ref, { evidenceAtErase: 말, evidenceEraseAt: Date.now(), evidenceEraseCut: 말.length >= 300 })); // 신고 때 뜬 evidence 는 그대로 둔다
          await eb.commit();
        }
      }
      await 다(() => room.ref.collection("messages").where("uid", "==", uid),
        (wb, d) => wb.update(d.ref, { body: "(탈퇴한 사용자의 쪽지)", uid: "left" }));
      // 방 문서의 내 이름·한 마디·마지막 말도 비운다(상대가 읽을 수 있는 칸)
      const t = room.data() as { requesterUid?: string; ownerUid?: string; lastBy?: string };
      const 고침: Record<string, unknown> = { members: FieldValue.arrayRemove(uid), status: "blocked", pair: FieldValue.delete() };
      if (t.requesterUid === uid) Object.assign(고침, { requesterUid: "left", requesterName: "탈퇴한 사용자", intro: "" });
      if (t.ownerUid === uid) Object.assign(고침, { ownerUid: "left", ownerName: "탈퇴한 사용자" });
      if (t.lastBy === uid) Object.assign(고침, { lastBy: "left", lastText: "" });
      // 한 묶음으로 — 반쯤 걷히고 멈추면 다음 재시도에서 이 방을 못 찾는다(members 가 먼저 빠지면)
      const 읽음 = await db.doc(`dm-read/${room.id}`).get();
      const rb = db.batch();
      rb.update(room.ref, 고침);
      rb.update(room.ref, new FieldPath("readPassUntil", uid), FieldValue.delete(), new FieldPath("lastRead", uid), FieldValue.delete());
      if (읽음.exists) rb.update(읽음.ref, new FieldPath(uid), FieldValue.delete());
      // 서로 연 연락처(번호·카톡) — 방 열쇠와 짝 열쇠 둘 다
      rb.delete(db.doc(`dm-contacts/${room.id}`));
      const 짝 = (room.data() as { pair?: unknown }).pair;
      if (typeof 짝 === "string" && /^[A-Za-z0-9_:-]{6,200}$/.test(짝)) rb.delete(db.doc(`dm-contacts/${짝}`));
      await rb.commit();
    }
    // 방을 안 연 짝(매칭)과 그 연락처도
    const 짝들 = await db.collection("yeon-pairs").where("pair", "array-contains", uid).get();
    for (const p of 짝들.docs) {
      await db.runTransaction(async (tx) => {
        const 둘 = ((p.data() as { pair?: string[] }).pair ?? []).filter((u) => typeof u === "string");
        const 손 = await Promise.all(둘.map((u) => tx.get(db.doc(`yeon-hand/${u}`))));
        // 이 짝을 쥔 「손잡고 절로」 잠금도 함께 — 남은 사람이 유령 짝에 묶이지 않게
        손.forEach((h) => { if (h.exists && h.data()?.pair === p.id) tx.delete(h.ref); });
        tx.delete(db.doc(`dm-contacts/${p.id}`));
        tx.delete(p.ref);
      });
    }
    await db.doc(`yeon-hand/${uid}`).delete();
  })());
  // 절 참배 기록·의견
  for (const col of ["temple-proofs", "feedback"]) {
    await 갈래(다(() => db.collection(col).where("uid", "==", uid), (wb, d) => wb.delete(d.ref)));
  }
  // 같이 가요 — 손 든 명단과 대화방의 내 말
  await 갈래((async () => {
    const { FieldValue, FieldPath } = await import("firebase-admin/firestore");
    const 장부 = await db.collection("gogo").get(); // ponytail: 통째 훑기 — 장부가 수천이 되면 people 색인으로
    for (const g of 장부.docs) {
      const d = g.data() as { people?: Record<string, unknown>; wait?: Record<string, unknown> };
      if (d.people?.[uid] || d.wait?.[uid]) await g.ref.update(new FieldPath("people", uid), FieldValue.delete(), new FieldPath("wait", uid), FieldValue.delete()); // uid 에 「:」가 있어 문자열 경로는 못 쓴다
      await 다(() => g.ref.collection("msgs").where("uid", "==", uid), (wb, m) => wb.delete(m.ref));
    }
  })());
  // 받은 연꽃은 여기서 끝 — 카카오·네이버는 다시 들어와도 uid 가 같아, 아래 장부를 지우면 탈퇴·재가입으로 같은 보상을 쌓을 수 있다(12-31 보안 검사).
  // 지갑은 결제 장부라 남으니 산 몫만 두고 「나갔던 이」 표를 적는다. 초대 보상(/api/invite)이 이 표를 본다
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`wallets/${uid}`), d = await tx.get(ref);
    if (!d.exists) return;
    const { paid } = 갖춘지갑(d.data());
    tx.update(ref, { lotus: paid, paid, free: 0, freeUntil: 0, leftAt: Date.now() });
  });
  // 12-31 방침 대조 — 여기까지도 남던 칸들
  // 사진은 문서가 가리키는 것만 지우면 올리다 만 장·다시 찍은 옛 장이 남는다 — 내 폴더째 비운다
  for (const 폴더 of [`yeon/${uid}/`, `yeon-proof/${uid}/`]) await 갈래(getStorage(app).bucket().deleteFiles({ prefix: 폴더 }));
  // 나눈 답·던진 화두·보내고 받은 호감·합장·손 모음
  for (const [col, field] of [["shared-answers", "uid"], ["thrown", "uid"], ["yeon-likes", "from"], ["yeon-likes", "to"], ["yeon-haps", "from"], ["yeon-haps", "to"], ["candle-cheers", "uid"]] as const) {
    await 갈래(다(() => db.collection(col).where(field, "==", uid), (wb, d) => wb.delete(d.ref)));
  }
  // 문서 이름이 「uid_…」 인 장부
  await 갈래((async () => {
    const { FieldPath } = await import("firebase-admin/firestore");
    for (const col of ["photo-unlock", "sutra-clears", "giving", "gifts", "merit-exchange", "report-limits"]) {
      await 다(() => db.collection(col).where(FieldPath.documentId(), ">=", `${uid}_`).where(FieldPath.documentId(), "<", `${uid}_\uf8ff`), (wb, d) => wb.delete(d.ref));
    }
  })());
  await 갈래(다(() => db.collection("invites").where("ref", "==", uid), (wb, d) => wb.update(d.ref, { ref: "left" })));
  await 갈래(Promise.all([`invites/${uid}`, `invite-counts/${uid}`, `dm-reveal/${uid}`, `temple-lotus/${uid}`, `yeon-proof-challenges/${uid}`].map((p) => db.doc(p).delete())));
  // 법당 좌복 — 열두 시간이면 화면에선 비지만 이름이 남는다. 다섯 초 안에 안 되면 지나간다(탈퇴를 막을 일은 아니다)
  await Promise.race([
    (async () => {
      const 좌복 = getDatabaseWithUrl(RTDB_URL, app).ref("hall-seats");
      const 자리 = ((await 좌복.get()).val() ?? {}) as Record<string, { uid?: string } | null>;
      await Promise.all(Object.entries(자리).filter(([, v]) => v?.uid === uid).map(([k]) => 좌복.child(k).remove()));
    })().catch((e) => console.warn("[erase-seat]", e)),
    new Promise((r) => setTimeout(r, 5000)),
  ]);
  if (실패) return Response.json({ error: "partial", retry: true }, { status: 500 });

  await db.recursiveDelete(db.doc(`alerts/${uid}`)).catch(() => {});
  await Promise.all([`alert-keywords/${uid}`, `temple-members/${uid}`, `zen-asks/${uid}`].map((p) => db.doc(p).delete().catch(() => {})));

  await getAuth(app).deleteUser(uid);
  return Response.json({ ok: true });
}
