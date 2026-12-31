// ─────────────────────────────────────────────────────────────
// 인연 손보기 — 뒷방에서만.
//
// 신고를 받아 쌓기만 하고 손댈 길이 없었다. 신고함에 줄은 뜨는데
// 「처리함」을 눌러도 그건 **신고서에 도장을 찍는 것**이지 그 사람에게
// 아무 일도 일어나지 않는다.
//
// 사진 문턱을 「거부된 것만 뺀다」로 돌려 두었으므로(api/yeon/today),
// 여기서 할 일은 **내리는 것** 셋뿐이다 —
//   photos-off : 사진을 전부 'no' 로 — 판에서 내려간다(프로필은 남는다)
//   stop       : 프로필을 '정지' 로 — 본인과 뒷방만 본다
//   open       : 도로 '활동' 으로
//
// 규칙(firestore.rules)이 아니라 여기서 막는 까닭 —
//   배열 속(photos[].state)은 규칙 언어로 못 들여다본다. 그래서 사진의
//   통과·거부는 처음부터 「서버만 찍는다」로 정해 두었다.
//
// 인증: Authorization: Bearer <파이어베이스 ID 토큰> (뒷방 계정만)
// POST { uid, act: "photos-off" | "stop" | "open" }
// ─────────────────────────────────────────────────────────────

import { DOC_ID, UID } from "@/lib/uid";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { revokeLegacyPhotoUrl } from "@/lib/yeonPhotoServer";
import { ADMIN_UID, isAdminAccount } from "@/lib/config";
import { adminAudit } from "@/lib/adminAudit";
import { 정지표뿐 } from "@/lib/yeonPick";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: Request) {
  const app = adminApp();
  if (!app) return Response.json({ error: "server-not-ready" }, { status: 503 });

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, "");
  if (!token) return Response.json({ error: "no-token" }, { status: 401 });
  let me: { uid: string; email?: string; verified: boolean };
  try {
    const t = await getAuth(app).verifyIdToken(token);
    me = { uid: t.uid, email: t.email, verified: !!t.email_verified };
  } catch {
    return Response.json({ error: "bad-token" }, { status: 401 });
  }
  // 규칙(firestore.rules isAdmin)과 같은 잣대 — 메일로 가리는 쪽은
  // 메일이 확인된 것까지 봐야 한다. 한쪽만 느슨하면 그쪽이 문이 된다.
  const 뒷방 =
    me.uid === ADMIN_UID ||
    (me.verified && isAdminAccount({ uid: me.uid, email: me.email, emailVerified: me.verified }));
  if (!뒷방) return Response.json({ error: "not-admin" }, { status: 403 });

  const body = (await req.json().catch(() => null)) as
    | { uid?: unknown; act?: unknown; path?: unknown; id?: unknown }
    | null;
  // 시절인연 사진 되돌리기 — 가릴 때 서버 칸(moment-held)으로 옮겨 둔 것을 도로 건다(api/report)
  if (body?.act === "moment-show") {
    const id = body.id;
    if (typeof id !== "string" || !DOC_ID.test(id)) return Response.json({ error: "bad-id" }, { status: 400 });
    const db = getFirestore(app);
    const ok = await db.runTransaction(async (tx) => {
      const 장 = db.doc(`moments/${id}`), 글칸 = db.doc(`moment-held/${id}`), 그림칸 = db.doc(`moment-held/${id}~photo`);
      const [m, 글, 그림] = await tx.getAll(장, 글칸, 그림칸);
      if (!m.exists) return false;
      tx.update(장, { ...(글.data()?.keep ?? {}), held: false });
      if (그림.data()?.keep) tx.set(db.doc(`moment-photos/${id}`), 그림.data()!.keep);
      tx.delete(글칸);
      tx.delete(그림칸);
      return true;
    });
    if (!ok) return Response.json({ error: "no-moment" }, { status: 404 });
    await adminAudit(db, { by: me.uid, action: "moment-show", target: id }).catch(() => {});
    return Response.json({ ok: true });
  }
  const uid = typeof body?.uid === "string" ? body.uid : "";
  const act = body?.act;
  const path = typeof body?.path === "string" ? body.path : "";
  if (!UID.test(uid))
    return Response.json({ error: "bad-target" }, { status: 400 });
  const 할것 = ["photos-off", "stop", "open", "photo-ok", "photo-no", "proof-ok", "proof-no"];
  if (typeof act !== "string" || !할것.includes(act))
    return Response.json({ error: "bad-act" }, { status: 400 });

  const db = getFirestore(app);
  const 칸 = db.doc(`yeon-profiles/${uid}`);
  const s = await 칸.get();
  if (!s.exists) return Response.json({ error: "no-profile" }, { status: 404 });

  // ── 한 장씩 통과·반려 ──────────────────────────────────
  // 형: 「사진도 승인제가 필요한데, 내 도량에서 승인제로 할 서버
  //      만들고 어쩌고 해 줄 수 있나?」
  //
  // 배열 속(photos[].state)은 규칙 언어로 못 들여다본다 — 그래서
  // 「제 사진을 제가 통과시키기」를 규칙으로 막을 길이 없다.
  // 사진의 통과·거부는 **서버만** 한다. 그게 이 길이다.
  if (act === "photo-ok" || act === "photo-no") {
    if (!path) return Response.json({ error: "bad-path" }, { status: 400 });
    const result = await db.runTransaction(async tx => {
    const s = await tx.get(칸);
    if (!s.exists) return Response.json({ error: "no-profile" }, { status: 404 });
    const photos = (s.data()!.photos ?? []) as { path?: string; state?: string }[];
    if (!photos.some((f) => f.path === path))
      return Response.json({ error: "no-photo" }, { status: 404 });
    const nextPhotos = photos.map((f) => {
      const { url: _legacyUrl, ...safe } = f as typeof f & { url?: string };
      return f.path === path ? { ...safe, state: act === "photo-ok" ? "ok" : "no" } : safe;
    });
    const approved = nextPhotos.filter((f) => f.state === "ok").length;
    const profile = s.data()!;
    const proofOk = !profile.photoProofRequired || profile.photoProof?.state === "ok";
    const basics =
      typeof profile.sex === "string" && typeof profile.born === "number" &&
      new Date().getFullYear() - profile.born >= 19 &&
      typeof profile.area === "string" && profile.area.trim().length > 0 &&
      typeof profile.line === "string" && profile.line.trim().length > 0;
    const currentState = typeof profile.state === "string" ? profile.state : "심사중";
    const state = approved === 0 && currentState === "활동"
      ? "심사중"
      : act === "photo-ok" && currentState === "심사중" && basics && proofOk
        ? "활동"
        : currentState;
    tx.set(칸, { photos: nextPhotos, approvedPhotoCount: approved, state }, { merge: true });
    return Response.json({ ok: true, state: act === "photo-ok" ? "ok" : "no", profileState: state });
    });
    if (result.ok) {
      await revokeLegacyPhotoUrl(app, path).catch(() => {});
      await adminAudit(db, { by: me.uid, action: act, target: uid, detail: { path } }).catch(() => {});
    }
    return result;
  }

  if (act === "proof-ok" || act === "proof-no") {
    const result = await db.runTransaction(async tx => {
    const s = await tx.get(칸);
    if (!s.exists) return Response.json({ error: "no-profile" }, { status: 404 });
    const proof = s.data()!.photoProof as { path?: string; state?: string } | undefined;
    if (!proof?.path || proof.state !== "pending") return Response.json({ error: "no-proof" }, { status: 404 });
    const profile = s.data()!;
    const approved = Array.isArray(profile.photos)
      ? profile.photos.filter((photo: { state?: string }) => photo.state === "ok").length : 0;
    const basics = typeof profile.sex === "string" && typeof profile.born === "number"
      && new Date().getFullYear() - profile.born >= 19
      && typeof profile.area === "string" && profile.area.trim().length > 0
      && typeof profile.line === "string" && profile.line.trim().length > 0;
    const state = act === "proof-ok" && profile.state === "심사중" && basics && approved > 0 && !profile.reportHold
      ? "활동" : profile.state;
    tx.set(칸, { photoProof: { ...proof, state: act === "proof-ok" ? "ok" : "no" }, state }, { merge: true });
    return Response.json({ ok: true, state: act === "proof-ok" ? "ok" : "no", profileState: state });
    });
    if (result.ok) await adminAudit(db, { by: me.uid, action: act, target: uid }).catch(() => {});
    return result;
  }

  if (act === "photos-off") {
    const result = await db.runTransaction(async tx => {
    const s = await tx.get(칸);
    if (!s.exists) return Response.json({ error: "no-profile" }, { status: 404 });
    const photos = (s.data()!.photos ?? []) as { state?: string }[];
    tx.set(칸,
      {
        photos: photos.map((f) => ({ ...f, state: "no" })),
        approvedPhotoCount: 0,
        // 신고로 사진을 내리면 활동 상태만 남아도 남에게 읽히면 안 된다.
        // 정지는 그대로 — 사진을 내리다가 정지까지 풀지 않는다
        state: s.data()!.state === "정지" ? "정지" : "심사중",
      },
      { merge: true }
    );
    return Response.json({ ok: true, photos: photos.length });
    });
    if (result.ok) await adminAudit(db, { by: me.uid, action: act, target: uid }).catch(() => {});
    return result;
  }

  // 나갔던 사람의 정지 표뿐인 문서 — 풀어 줄 땐 지워야 새로 적을 수 있다(태어난 해가 비어 있어 저장이 막힌다)
  const 나감 = db.doc(`yeon-left/${uid}`);
  if (act === "open" && 정지표뿐(s.data()) && (await 나감.get()).exists) await db.batch().delete(칸).delete(나감).commit();
  else await 칸.set(
    act === "stop"
      ? { state: "정지" }
      // 신고 누적으로 자동 숨김된 사람을 검토해 다시 열 때만 이 표를 푼다.
      : { state: "활동", reportHold: false, reportHoldAt: null },
    { merge: true }
  );
  await adminAudit(db, { by: me.uid, action: act, target: uid }).catch(() => {});
  return Response.json({ ok: true, state: act === "stop" ? "정지" : "활동" });
}
