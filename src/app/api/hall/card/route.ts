// ─────────────────────────────────────────────────────────────
// 좌복에 앉은 이 — 살짝 뜨는 작은 카드.
//
// 형: 「앉아 있는 사람 눌리면 대표 프로필? 나이? 절? 이런 거 아주 대강
//      살짝 뜨도록 하고 거기서 바로 쪽지」
// 인연판에 서는 문턱(/api/avatar 와 같다)을 지난 사람만 나이·지역·절을 보인다.
// 아니면 빈 답 — 화면은 좌복에 적힌 법명만 쓴다.
// ─────────────────────────────────────────────────────────────
import { UID } from "@/lib/uid";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const app = adminApp();
  if (!app) return Response.json({ error: "server-not-ready" }, { status: 503 });
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/, "");
  if (!token) return Response.json({ error: "no-token" }, { status: 401 });
  let me = "";
  try { me = (await getAuth(app).verifyIdToken(token)).uid; } catch { return Response.json({ error: "bad-token" }, { status: 401 }); }
  const uid = new URL(req.url).searchParams.get("uid") ?? "";
  if (!UID.test(uid)) return Response.json({ error: "bad-uid" }, { status: 400 });
  // 서로 막은 사이면 아무것도 안 보인다
  const [막1, 막2] = await getFirestore(app).getAll(getFirestore(app).doc(`yeon-blocks/${me}/list/${uid}`), getFirestore(app).doc(`yeon-blocks/${uid}/list/${me}`));
  if (막1.exists || 막2.exists) return Response.json({}, { headers: { "cache-control": "no-store" } });
  const d = (await getFirestore(app).doc(`yeon-profiles/${uid}`).get()).data() as
    | {
        state?: string; reportHold?: boolean; approvedPhotoCount?: number; avatarOn?: boolean;
        photoProofRequired?: boolean; photoProof?: { state?: string };
        sex?: string; born?: number; area?: string; temple?: string; religionOk?: boolean; line?: string;
      }
    | undefined;
  // 심사중이어도 대강은 보인다 — 신고로 묶인 사람만 뺀다
  const 열림 = !!d && d.reportHold !== true && d.state !== "정지" && d.state !== "쉼";
  if (!열림) return Response.json({}, { headers: { "cache-control": "no-store" } });
  const 올해 = new Date(Date.now() + 9 * 3_600_000).getUTCFullYear();
  return Response.json(
    {
      sex: d.sex === "m" || d.sex === "f" ? d.sex : "",
      age: d.born ? 올해 - d.born : 0,
      area: d.area ?? "",
      // 절은 따로 동의한 사람 것만(yeonPick 과 같은 문턱)
      temple: d.religionOk ? (d.temple ?? "") : "",
      photo: !!d.avatarOn,
      // 한 줄 소개 — 좌복 카드 아래에
      line: (d.line ?? "").slice(0, 80),
    },
    { headers: { "cache-control": "no-store" } }
  );
}
