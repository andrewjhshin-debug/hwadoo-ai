// ─────────────────────────────────────────────────────────────
// 글 옆 작은 얼굴 — 본인이 켠 사람만(인연 프로필 avatarOn), 심사 통과한 첫 사진만.
//
// 형: 「익명이고 법명 쓰지만 원하면 내 사진을 프로필로, 인스타처럼 확대는 안 되더라도
//      살짝 보이도록. 상상력을 자극하고 서로 쪽지 보내지」
// 저장소는 읽기가 잠겨 있다 — 서버가 확인하고 짧은 서명 주소로 돌려보낸다.
// 꺼져 있거나 사진이 없으면 404 → 화면은 음양 문양으로 돌아간다.
// ─────────────────────────────────────────────────────────────
import { UID } from "@/lib/uid";
import { getFirestore } from "firebase-admin/firestore";
import { adminApp } from "@/lib/firebaseAdmin";
import { isYeonPhotoPath, shortPhotoUrl } from "@/lib/yeonPhotoServer";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// 12-25 사람 몰릴 때 점검: 법당 좌복·같이 가요는 사진 켠 사람인지 모른 채 얼굴마다 여기를 부른다.
// 대부분 404 인데 캐시가 없어 볼 때마다 함수+DB 읽기가 한 번씩 났다 — CDN 이 1분은 대신 답하게 한다.
// (이 길은 로그인 없이 누구에게나 같은 답이라 public 이어도 새는 것이 없다)
const NONE = { status: 404, headers: { "cache-control": "public, max-age=60, s-maxage=60" } };
// 서명 주소는 5분짜리(READ_FOR_MS)다 — 여태 10분을 캐시해 5~10분 사이엔 죽은 주소로 가 얼굴이 깨졌다.
// CDN 2분 + 브라우저 2분 = 길어야 4분.
const HELD = "public, max-age=120, s-maxage=120";

export async function GET(_req: Request, { params }: { params: Promise<{ uid: string }> }) {
  const uid = (await params).uid.replace("%3A", ":"); // 주소 칸은 콜론이 %3A 로 온다
  if (!UID.test(uid)) return new Response(null, NONE);
  const app = adminApp();
  if (!app) return new Response(null, { status: 503 });
  const d = (await getFirestore(app).doc(`yeon-profiles/${uid}`).get()).data() as
    | {
        avatarOn?: boolean; state?: string; reportHold?: boolean; approvedPhotoCount?: number;
        photoProofRequired?: boolean; photoProof?: { state?: string };
        photos?: { path?: string; state?: string }[];
      }
    | undefined;
  // 형: 「심사중이든 아니든 뜨게 해라. 심사중이라면 사진만 심사중으로」
  // 본인이 켰으면(avatarOn) 프로필 상태와 상관없이 — 심사 통과한 첫 장을 보인다.
  // 통과한 장이 없고 기다리는 장만 있으면 「심사중」 자리표시. **기다리는 사진 자체는 절대 안 내보낸다.**
  // 정지·쉼은 아무것도 안 보인다. 얼굴 인증이 아직이면 진짜 사진 대신 「심사중」
  if (!d?.avatarOn || d.reportHold === true || d.state === "정지" || d.state === "쉼") return new Response(null, NONE);
  // 심사 통과한 사진이면 얼굴 인증 여부와 상관없이 보인다 — 형: 「이건 승인됐는데 왜 대표 프로필 안 떠」
  const 인증대기 = false;
  const first = 인증대기 ? undefined : (d.photos ?? []).find((p) => p.state === "ok" && isYeonPhotoPath(uid, p.path));
  if (!first?.path) {
    const 기다림 = 인증대기 || (d.photos ?? []).some((p) => p.state !== "ok" && p.state !== "no");
    if (!기다림) return new Response(null, NONE);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#efeae3"/><circle cx="32" cy="25" r="10" fill="#d9d1c6"/><path d="M14 54c3-10 10-15 18-15s15 5 18 15" fill="#d9d1c6"/><text x="32" y="60" text-anchor="middle" font-size="9" font-family="sans-serif" fill="#8a7a62">심사중</text></svg>`;
    return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": HELD } });
  }
  const url = await shortPhotoUrl(app, first.path);
  if (!url) return new Response(null, { status: 404 });
  return new Response(null, { status: 302, headers: { location: url, "cache-control": HELD } });
}
