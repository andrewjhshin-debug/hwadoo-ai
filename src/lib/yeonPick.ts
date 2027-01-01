import { FieldPath, getFirestore } from "firebase-admin/firestore";
import type { App } from "firebase-admin/app";
import type { Firestore } from "firebase-admin/firestore";
// 문턱 스위치 하나 — 켜면 확인 안 된 사람은 판에도 못 서고 뽑히지도 않는다
import { 본인확인_켬 } from "@/lib/yeon";
import { ADMIN_UID } from "@/lib/config";
import { isYeonPhotoPath, shortPhotoUrl } from "@/lib/yeonPhotoServer";

// 인연 — 서버끼리 나눠 쓰는 값과 셈.
//
// Next 의 route.ts 는 **핸들러 말고는 못 내보낸다.** 상수나 헬퍼를 거기
// 두면 빌드가 타입에서 막힌다. 나눠 쓸 것은 여기로 뺀다.

/**
 * 그냥 볼 수 있는 수 — **하루 두 사람.**
 *
 * 형: 「하루에 최대 6개 보여지도록 할까? 한 번에 열 수 있고, 연꽃 한
 *      송이로 한 사람 더는 계속 열 수 있게? 그것도 제한은 두자,
 *      하루 4개까지 더?」
 *
 * 왜 하나가 아니라 둘인가 —
 *   하나면 열고 닫으면 끝이라 다시 올 까닭이 얕다. 그렇다고 셋을 주면
 *   연꽃 낼 일이 없어진다. **둘은 아쉬움이 남는 수**다 — 두 사람을 보고
 *   나면 「한 사람만 더」가 생긴다. 그 자리에 연꽃이 있다.
 *
 * 왜 무한이 아닌가 — 무한히 넘기는 판은 사람을 **고르는 물건**으로
 * 만든다. 여기는 절에 같이 갈 사람을 찾는 자리다.
 */
export const FREE_PICKS = 6;
/** 연꽃을 써도 하루 이만큼까지 — 무료 여섯 + 연꽃 넷 */
export const MAX_PICKS = 10;
/** 한 번 뽑힌 사람은 이만큼 지나야 다시 온다 */
export const COOLDOWN_DAYS = 90;
/** 인연이 닿으면 양쪽에 붙는 공덕 — 만남도 수행이다 */
export const MERIT_ON_MATCH = 30;
/** 아무 말 없이 이만큼 지나면 방이 조용히 닫힌다 */
export const QUIET_HOURS = 72;

/** 오늘 — 한국 시각으로 가른다 */
export function today(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

/** 둘을 늘 같은 순서로 — 방 이름이 하나여야 한다 */
export function pairId(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export type 프로필 = {
  uid: string;
  qa?: Record<string, string>;
  name?: string;
  sex?: "m" | "f";
  born?: number;
  area?: string;
  job?: string;
  tall?: number;
  mbti?: string;
  smoke?: string;
  drink?: string;
  vibe?: string[];
  like?: string[];
  care?: string[];
  date?: string[];
  temple?: string;
  wantTemple?: string;
  religionOk?: boolean;
  verified?: boolean;
  line?: string;
  photos?: { path?: string; state: string }[];
  approvedPhotoCount?: number;
  photoProofRequired?: boolean;
  photoProof?: { state?: string };
  reportHold?: boolean;
  merit?: { rank?: string; total?: number };
  state?: string;
  seen?: number;
};

/** 남에게 내보낼 만큼만 — 프로필을 통째로 넘기지 않는다 */
/** 그냥 보이는 사진 수 — 나머지는 「사진 더 보기」 🪷1(이레) */
export const 무료사진 = 2;

/** viewer 가 오면 사진을 무료사진까지만 준다 — photo-unlock/{viewer}_{대상} 이 살아 있으면 다 준다.
 *  viewer 를 안 넘기면(관리자·연 뒤 다시 줄 때) 다 준다 */
export async function 추려서(app: App, p: 프로필, 붙박이 = false, viewer?: string) {
  const approved0 = (p.photos ?? []).filter((f): f is { path: string; state: string } =>
    f.state === "ok" && isYeonPhotoPath(p.uid, f.path)
  );
  let 열림 = !viewer || approved0.length <= 무료사진;
  if (!열림) {
    const u = (await getFirestore(app).doc(`photo-unlock/${viewer}_${p.uid}`).get()).data()?.until;
    열림 = typeof u === "number" && u > Date.now();
  }
  const approved = 열림 ? approved0 : approved0.slice(0, 무료사진);
  const morePhotos = approved0.length - approved.length;
  const photos = (await Promise.all(approved.map((f) => shortPhotoUrl(app, f.path)))).filter((url): url is string => !!url);
  // 인증 뱃지 — 우리식. 신분증 대신 우리가 실제로 확인한 것만 단다.
  // 형: 「왜 뺐지 이거 우리식으로 할수 있나」
  let 절간횟수 = 0;
  // 절 이야기는 따로 동의한 사람 것만(위 temple 과 같은 문턱)
  if (p.religionOk) try { 절간횟수 = (await getFirestore(app).collection("temple-proofs").where("uid", "==", p.uid).count().get()).data().count; } catch { /* 없으면 0 */ }
  const badges = [
    "사진 확인",
    ...(p.photoProof?.state === "ok" ? ["얼굴 인증"] : []),
    // 휴대폰 인증은 서버가 확인하는 길이 생기면 단다 — verified 는 본인이 쓸 수 있는 칸이라 못 믿는다
    ...(절간횟수 > 0 ? [`절 ${절간횟수}번 다녀옴`] : []),
  ];
  return {
    badges,
    uid: p.uid,
    // 붙박이 — 운영자 한 장. 화면이 이걸 보고 카드를 키운다
    pinned: 붙박이 || undefined,
    name: p.name ?? "",
    // 청실홍실의 빛깔을 가르는 데 쓴다 — 청실은 음, 홍실은 양
    sex: p.sex ?? "",
    born: p.born ?? 0,
    area: p.area ?? "",
    // 절은 **따로 동의한 사람 것만** 내보낸다. 동의를 껐는데 옛 값이
    // 문서에 남아 있을 수 있으니, 내보내는 자리에서 한 번 더 막는다 —
    // 지우는 것에 기대지 않는다.
    temple: p.religionOk ? (p.temple ?? "") : "",
    wantTemple: p.religionOk ? (p.wantTemple ?? "") : "",
    job: p.job ?? "",
    tall: p.tall ?? 0,
    mbti: p.mbti ?? "",
    vibe: p.vibe ?? [],
    like: p.like ?? [],
    care: p.care ?? [],
    date: p.date ?? [],
    line: p.line ?? "",
    qa: Object.fromEntries(Object.entries(p.qa ?? {}).filter(([k, v]) => (k !== "temple" || p.religionOk) && typeof v === "string" && v.trim().length >= 20).map(([k, v]) => [k, (v as string).trim().slice(0, 300)])),
    rank: p.merit?.rank ?? "",
    // 승인된 사진만. pending은 관리자 심사 줄 밖으로 절대 나가지 않는다.
    photos,
    // 잠긴 사진 수 — 주소는 안 보낸다(연 뒤에만 서버가 준다)
    morePhotos,
  };
  // 흡연·음주는 **안 보낸다.** 카드에서 먼저 물을 것이 아니다 —
  // 알약이 열두 개면 사람이 안 읽힌다(형: 「심플리시티가 핵심」).
  // 프로필에는 받아 두고, 쪽지가 열린 뒤에 쓸 자리를 따로 둔다.
}

/**
 * 누구를 보낼까 — 점수로 줄을 세운다.
 *
 * 형이 원하는 것은 소개팅이 아니라 **절에 같이 갈 사람**이다.
 * 그래서 절과 지역이 나이·성별보다 앞선다. 성별은 거르는 잣대가 아니라
 * 본인이 원할 때만 좁히는 것이다 — 그래야 「동행 매칭」이 말이 아니라
 * 사실이 된다.
 */
function 점수(나: 프로필, 너: 프로필): number {
  let s = 0;
  // 동의하지 않은 절은 셈에도 안 쓴다 — 안 보여 줄 것으로 짝을 지으면
  // 그 자체가 종교 정보를 쓴 것이다
  const 절 = (p: 프로필, k: "temple" | "wantTemple") => (p.religionOk ? p[k] : undefined);
  if (절(나, "temple") && 절(너, "temple") && 나.temple === 너.temple) s += 50;
  if (나.area && 너.area && 나.area === 너.area) s += 30;
  // 형: 「수행 지우고 MBTI 랑 … 취향도 골프 와인 … 요즘 어떤 것에 관심이」
  // 겹치는 것이 곧 말 붙일 거리다. 관심이 취향보다 세다 — 지금 마음이
  // 가 있는 쪽이라서.
  const 겹 = (a?: string[], b?: string[]) =>
    (a ?? []).filter((x) => (b ?? []).includes(x)).length;
  s += 겹(나.care, 너.care) * 7;
  s += 겹(나.like, 너.like) * 5;
  s += 겹(나.date, 너.date) * 4;
  s += 겹(나.vibe, 너.vibe) * 2;
  // 가 보고 싶은 절이 상대가 다니는 절이면 — 이보다 좋은 구실이 없다
  if (절(나, "wantTemple") && 절(너, "temple") && 나.wantTemple === 너.temple) s += 40;
  if (절(너, "wantTemple") && 절(나, "temple") && 너.wantTemple === 나.temple) s += 40;
  // 계급이 비슷하면 결이 맞는다 — 꾸준함의 결
  const a = 나.merit?.total ?? 0, b = 너.merit?.total ?? 0;
  if (a && b) s += Math.max(0, 12 - Math.abs(Math.log10(a + 1) - Math.log10(b + 1)) * 8);
  // 나이 차 — 멀수록 덜
  if (나.born && 너.born) s += Math.max(0, 14 - Math.abs(나.born - 너.born));
  // 요즘 들른 사람 — 죽은 계정은 보내지 않는다
  const 날 = (Date.now() - (너.seen ?? 0)) / 86_400_000;
  s += 날 < 3 ? 14 : 날 < 14 ? 7 : 날 < 40 ? 2 : -20;
  return s;
}

/** 지금 남 앞에 설 수 있나 — 신고로 가려진 사람은 프로필을 고쳐 「활동」이 되어도 안 선다(12-31 점검) */
export function 설수있나(p: 프로필): boolean {
  return p.state === "활동" && p.reportHold !== true
    && (p.approvedPhotoCount ?? 0) > 0
    && (p.photos ?? []).some((f) => f.state === "ok")
    && (!p.photoProofRequired || p.photoProof?.state === "ok");
}

/** 정지됐거나 신고로 묶인 계정 — 호감·나도·쪽지방·연락처·쪽지 문이 모두 이걸로 가른다 */
export const 묶였나 = (p: FirebaseFirestore.DocumentData | undefined) => p?.state === "정지" || p?.reportHold === true;

/** 정지된 채 나간 사람의 표뿐인 문서인가 — 풀려서 다시 채운 프로필은 아니다 */
export const 정지표뿐 = (p: FirebaseFirestore.DocumentData | undefined) => p?.state === "정지" && p.born === undefined && !p.photos;

/** 이 가운데 나를 막은 사람들 — 막으면 「서로에게」 안 보인다 */
export async function 나를막은이(db: Firestore, uid: string, 누구들: string[]): Promise<Set<string>> {
  if (!누구들.length) return new Set();
  const s = await db.getAll(...누구들.map((x) => db.doc(`yeon-blocks/${x}/list/${uid}`)));
  return new Set(누구들.filter((_, i) => s[i].exists));
}

export async function 뽑기(
  db: Firestore,
  uid: string,
  몇: number,
  /** 오늘 이미 뽑힌 사람 — 연꽃으로 한 장 더 받을 때 겹치지 않게 */
  이미: string[] = []
) {
  const 나s = await db.doc(`yeon-profiles/${uid}`).get();
  if (!나s.exists) return { err: "no-profile" as const };
  const 나 = { uid, ...나s.data() } as 프로필;
  if (나.state !== "활동") return { err: "not-open" as const };
  if (본인확인_켬 && !나.verified) return { err: "need-verify" as const };

  // 내가 막은 사람 · 이미 본 사람
  const [막음, 지난] = await Promise.all([
    db.collection(`yeon-blocks/${uid}/list`).get(),
    db
      .collection("yeon-daily")
      .where("uid", "==", uid)
      .orderBy("day", "desc")
      .limit(COOLDOWN_DAYS)
      .get(),
  ]);
  const 빼기 = new Set<string>([uid]);
  // 운영자는 **붙박이로만** 선다 — 보통 후보 통에서는 뺀다.
  // 안 빼면 사진 달린 '활동' 프로필이 운영자뿐인 판(= 붙박이를 만든 바로
  // 그 상황)에서 첫 뽑기가 운영자를 집어가고, 그러면 붙박이 조건
  // (`!picks.includes(ADMIN_UID)`)이 막아 **큰 카드가 한 번도 안 뜬다.**
  // 덤으로 하루 한 장을 운영자가 먹어 진짜 인연을 그날 못 본다.
  if (ADMIN_UID) 빼기.add(ADMIN_UID);
  이미.forEach((x) => 빼기.add(x));
  막음.forEach((d) => 빼기.add(d.id));
  지난.forEach((d) => (d.data().picks ?? []).forEach((x: string) => 빼기.add(x)));

  // 후보 — 같은 지역을 먼저, 모자라면 전국
  // 번호순으로 삼백 명씩 읽되 **지난번에 만난 사람 다음부터** 읽고, 끝에 닿으면 처음으로 돈다.
  // 늘 맨 앞 삼백만 읽으면 그 뒤 사람은 아무에게도 안 나온다(1-1 점검)
  const 자리 = 지난.docs.flatMap((d) => (d.data().picks ?? []) as string[])[0] ?? uid;
  const 모으기 = async (area?: string) => {
    let q = db.collection("yeon-profiles").where("state", "==", "활동").orderBy(FieldPath.documentId());
    if (area) q = q.where("area", "==", area);
    const 뒤 = (await q.startAfter(자리).limit(300).get()).docs;
    const 앞 = 뒤.length < 300 ? (await q.endBefore(자리).limit(300 - 뒤.length).get()).docs : [];
    return [...뒤, ...앞].map((d) => ({ uid: d.id, ...d.data() }) as 프로필);
  };
  let 후보 = (await 모으기(나.area)).filter((p) => !빼기.has(p.uid));
  if (후보.length < 몇 * 4) {
    const 더 = (await 모으기()).filter((p) => !빼기.has(p.uid));
    const 본 = new Set(후보.map((p) => p.uid));
    후보 = 후보.concat(더.filter((p) => !본.has(p.uid)));
  }
  // 사진이 있는 사람만 — 얼굴 없는 계정은 판에 안 선다.
  // 「통과(ok)된 것만」이었는데 통과를 찍는 코드가 없어 늘 0명이었다.
  후보 = 후보.filter(설수있나);
  if (본인확인_켬) 후보 = 후보.filter((p) => p.verified);
  if (!후보.length) return { picks: [] as string[] };

  후보.sort((a, b) => 점수(나, b) - 점수(나, a));
  // 앞에서부터 묶어 물어본다 — 후보 삼백을 다 읽지 않게. 모자라면 다음 묶음
  const 필요 = Math.max(몇 * 3, 8), 남은: 프로필[] = [];
  for (let i = 0; i < 후보.length && 남은.length < 필요; i += 40) {
    const 묶음 = 후보.slice(i, i + 40);
    const 막은 = await 나를막은이(db, uid, 묶음.map((p) => p.uid));
    남은.push(...묶음.filter((p) => !막은.has(p.uid)));
  }
  후보 = 남은;
  // 위에서 세 배쯤 추린 뒤 그 안에서 섞는다 — 늘 같은 사람만 오면 재미가 없다
  const 통 = 후보.slice(0, Math.max(몇 * 3, 8));
  for (let i = 통.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [통[i], 통[j]] = [통[j], 통[i]];
  }
  return { picks: 통.slice(0, 몇).map((p) => p.uid) };
}

