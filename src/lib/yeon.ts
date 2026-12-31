// 인연 — 도반(道伴) 찾기.
//
// 형: 「인연으로 데이팅앱 갈 거야. 가입할 때 사진 무조건 넣어야 하고,
//      인연에서 매칭되면 서로 쪽지합 열리게 하고, 가격은 이런 거까지 다」
//
// 설계 전문은 docs/인연-데이팅-설계.md 에 있다. 여기는 그 첫 겹 —
// **사람(프로필)과 사진**이다. 사람이 없으면 매칭도 값도 아무 뜻이 없다.
//
// 왜 「소개팅」이 아니라 「도반」인가 —
//   · 화두 쓰는 사람은 이미 절에 간다. 「같이 갈 사람」은 다음 걸음이지
//     낯선 앱이 아니다
//   · PG 심사에서 데이팅은 고위험 업종이다. 결이 다르면 길이 다르다
//   · 일반 데이팅앱엔 불자 필터가 없다. 여기는 전부가 불자다 — 그게 해자다
//
// 사진은 **바로 안 걸린다.** 올리면 `pending` 이고 뒷방이 통과시켜야 남에게
// 보인다. 문턱이 곧 서비스다 — 이게 없으면 첫 주에 판이 무너진다.
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { uploadPhotoBytes, registerPhoto, photoError, type PhotoProgress } from "./yeonUpload";
import { pingPush } from "@/lib/dm";

/** 사진 한 장 */
export type 사진 = {
  /** 저장소 경로 — 원본은 여기 있고, 남에게는 url 로만 나간다 */
  path: string;
  url: string;
  /** 올리자마자 남에게 보이지 않는다. 뒷방이 본 뒤에 ok */
  state: "pending" | "ok" | "no";
  at: number;
};

/**
 * 고르는 것들 — 전부 **버튼**이다.
 *
 * 형: 「대부분 버튼 식으로 클릭하면 올라가게 하되 주관식도 가능하게」
 *     「심플리시티가 핵심이다. 구구절절 텍스트 많이 넣지 마라」
 *
 * 그래서 이름표는 두 글자·세 글자로만 둔다. 설명은 하나도 달지 않는다 —
 * 「골프」면 골프지, 「골프를 즐깁니다」가 아니다.
 * 목록에 없는 것은 각 줄 끝의 ＋ 로 직접 적는다(같은 칸에 들어간다).
 */
export const 성격들 = [
  "긍정", "상냥", "부드러움", "차분", "유머", "성실", "다정", "솔직",
  "배려", "낙천", "진중", "활발", "섬세", "느긋", "꼼꼼", "털털",
  "경청", "리드", "무던", "열정",
] as const;

export const 취향들 = [
  "골프", "와인", "드라이브", "여행", "맛집", "카페", "등산", "러닝",
  "헬스", "요가", "영화", "공연", "전시", "독서", "음악", "사진",
  "요리", "반려동물", "게임", "캠핑", "바다", "차(茶)",
] as const;

export const 관심들 = [
  "골프", "맛집", "미래", "결혼", "종교", "자기계발", "재테크", "건강",
  "여행", "커리어", "봉사", "명상", "공부", "창업", "집", "가족",
] as const;

export const 데이트들 = [
  "절 나들이", "산책", "맛집", "카페", "드라이브", "전시", "영화",
  "등산", "바다", "공연", "요리", "차 한잔", "템플스테이", "새벽예불",
] as const;

export const MBTI들 = [
  "INTJ", "INTP", "ENTJ", "ENTP",
  "INFJ", "INFP", "ENFJ", "ENFP",
  "ISTJ", "ISFJ", "ESTJ", "ESFJ",
  "ISTP", "ISFP", "ESTP", "ESFP",
] as const;

export const 흡연들 = ["안 함", "가끔", "자주"] as const;
export const 음주들 = ["안 함", "가끔", "즐김"] as const;

export type 인연프로필 = {
  uid: string;
  /** 법명 — 이미 있는 것을 그대로 쓴다. 본명은 받지 않는다 */
  name: string;
  sex: "m" | "f";
  /** 태어난 해 — 만 나이로 보여 준다. 만 19세 미만은 이 판에 못 들어온다 */
  born: number;
  /** 사는 곳 — 시/도 */
  area: string;
  /** 하는 일 — 한 낱말로 */
  job?: string;
  /** 키 (cm) */
  tall?: number;
  mbti?: string;
  smoke?: string;
  drink?: string;
  /** 고른 것 + 직접 쓴 것이 같은 칸에 들어간다 */
  vibe?: string[];   // 성격
  like?: string[];   // 취향
  care?: string[];   // 요즘 관심
  date?: string[];   // 하고 싶은 데이트
  /**
   * 다니는 절 — 가장 강한 연결고리다.
   *
   * 그런데 **민감정보다.** 개인정보보호법 23조는 사상·신념과 함께 종교를
   * 따로 묶고, 「다른 개인정보의 처리에 대한 동의와 **별도로**」 받으라고
   * 한다. 「다니는 절」과 「가고 싶은 절」은 종교를 그대로 말한다.
   * 그래서 이 두 칸은 아래 `religionOk` 가 참일 때만 받고, 참일 때만
   * 남에게 보낸다.
   */
  temple?: string;
  /** 종교 정보(절)를 프로필에 쓰는 데 따로 동의했나 */
  religionOk?: boolean;
  /** 언제 동의했나 — 분쟁 때 이것이 근거다 */
  religionAt?: number;
  /** 가 보고 싶은 절 */
  wantTemple?: string;
  line?: string;
  about?: string;
  /** 물음 답 — 물음 id → 답. 셋 이상 써야 카드가 선다(인터뷰처럼). */
  qa?: Record<string, string>;
  /** 게시판 글 옆에 심사 통과한 첫 사진을 작게 보인다(본인이 켤 때만) */
  avatarOn?: boolean;
  photos: 사진[];
  /** 서버가 승인한 사진 수. 브라우저는 이 숫자를 만들거나 고칠 수 없다. */
  approvedPhotoCount?: number;
  /** 서로 다른 신고가 누적되면 서버가 켜는 임시 숨김 표 */
  reportHold?: boolean;
  /** 즉석 카메라 인증 — 공개 카드에는 절대 쓰이지 않는 관리자 전용 사진 */
  photoProof?: { path: string; gesture: string; state: "pending" | "ok" | "no"; at: number; expiresAt: number };
  /** 새 사진을 올린 뒤 즉석 인증이 통과되어야 공개 카드에 설 수 있다. */
  photoProofRequired?: boolean;
  /** 심사중 → 활동. 쉼은 본인이 끈 것, 정지는 뒷방이 끈 것 */
  state: "심사중" | "활동" | "쉼" | "정지";
  /** 법명을 스스로 한 번 고쳤나 — 그 뒤로는 뒷방을 거친다.
      형: 「한 번 설정하고, 고치는 건 한 번만 고쳐진다고 ⓘ 로 표시.
           승인 받아야 고쳐진다고 써 주고」 */
  nameChanged?: boolean;
  verified?: boolean;
  /** 공덕 요약 — 하루 한 번 구워 둔다. 계급이 곧 꾸준함의 증거다 */
  merit?: { rank: string; total: number; given: number };
  seen?: number;
  at?: number;
};

export const YEON = "yeon-profiles";

/**
 * 인연 물음 — 골드스푼의 일곱 물음을 그대로 빌리고(형: 「골스 참고하라고」),
 * 우리 것 둘(화두·절)을 얹었다. **다 써야 판에 선다.**
 */
// 형: 「프로답게 다시, 이런 예시 글」 — 칸마다 실제 답처럼 읽히는 예시 한 줄
export const 물음들: { id: string; q: string; hint: string }[] = [
  { id: "me", q: "저는 이런 사람이에요", hint: "예) 처음엔 낯을 가리는데 친해지면 말이 많아져요. 친구들은 저보고 차분한 사람이라고 해요." },
  { id: "taste", q: "제 취향은", hint: "예) 담백한 한식이랑 따뜻한 차를 좋아해요. 요즘은 재즈 피아노를 자주 들어요." },
  { id: "ideal", q: "이상형이 어떻게 되나요?", hint: "예) 말보다 행동이 따뜻한 사람이요. 같이 조용히 걸어도 어색하지 않은 사람이면 좋겠어요." },
  { id: "date", q: "연인이 생기면 어떤 데이트를 하고 싶나요?", hint: "예) 아침 일찍 절에 올라가 예불 드리고, 내려와서 국수 한 그릇 먹는 데이트요." },
  { id: "trip", q: "평소 가고 싶은 여행지가 있나요?", hint: "예) 가을에 해인사 가서 팔만대장경 보고, 다음엔 교토의 오래된 절들을 걸어 보고 싶어요." },
  { id: "care", q: "요즘 어떤 것에 관심이 있으세요?", hint: "예) 매일 아침 10분씩 좌선하는 습관을 들이고 있어요. 사찰음식도 배워 보는 중이에요." },
  { id: "rest", q: "휴일을 어떻게 보내세요?", hint: "예) 토요일엔 북한산 둘레길을 걷고, 일요일엔 늦잠 자고 동네 카페에서 책 읽어요." },
  { id: "hwadu", q: "요즘 품고 있는 물음", hint: "예) 나는 왜 남의 말에 이렇게 쉽게 흔들릴까. 그 마음이 어디서 오는지 들여다보는 중이에요." },
  { id: "temple", q: "같이 가 보고 싶은 절", hint: "예) 길상사요. 가을 단풍 들 때 극락전 앞 벤치에 같이 앉아 있고 싶어요." },
];
/** 답 하나의 최소 글자 수 — 형: 「최소 글자 수 둬라, 니가 적당히」 */
export const 답최소 = 20;
/** 「같이 가 보고 싶은 절」은 종교(민감정보) — 절 동의를 켠 사람에게만 묻고, 채비를 셀 때는 안 센다(12-31 방침 대조) */
export const 절물음 = "temple";
export const 물음최소 = 물음들.length - 1;
/** 열 자 넘게 쓴 답만 센다 — 한 글자로 칸을 채우지 못하게 */
export function 답한수(p: Pick<인연프로필, "qa"> | null | undefined): number {
  return Object.entries(p?.qa ?? {}).filter(([k, v]) => k !== 절물음 && (v ?? "").trim().length >= 답최소).length;
}

/**
 * 휴대폰 본인확인을 **문턱으로 세울까** — 한 칸 스위치.
 *
 * 형이 PG(포트원 등) 계약을 맺으면 본인확인도 같이 열린다. 그때
 * 이 한 줄을 true 로 올리면 —
 *   · 프로필에 「휴대폰 본인확인」 줄이 서고
 *   · 확인 전에는 판에 못 서고(모자란것)
 *   · 서버도 뽑기에서 확인 안 된 사람을 빼낸다
 * 지금은 확인할 길이 없으니 꺼 둔다. **꺼 둔 채로 코드는 다 있다** —
 * 로그인 손잡이(firebase.ts)와 같은 수법이다.
 *
 * 왜 필요한가 — 사진과 1:1 쪽지와 오프라인 동행이 오가는 판이다.
 * 만 19세 확인을 태어난 해 고르기 하나에 기대고 있는데, 그건 확인이
 * 아니라 자기 신고다. 청소년보호정책(/youth)에도 「인연 기능을 이용하려면
 * 휴대전화 본인확인을 거쳐야 한다」고 이미 적어 두었다 — 적어 둔 것과
 * 도는 것이 다르면 그게 더 나쁘다.
 */
export const 본인확인_켬 = false;

/** 만 나이 — 생일을 안 받으므로 해로만 센다(보수적으로 한 살 낮춰 본다) */
export function 나이(born: number, 올해 = new Date().getFullYear()): number {
  return Math.max(0, 올해 - born);
}

/** 이 판에 들어올 수 있는가 — 만 19세 이상 */
export function 들어올수있나(born: number): boolean {
  return 나이(born) >= 19;
}

/**
 * 프로필이 남에게 보일 채비가 됐는가 — **아래 `모자란것` 으로 잰다.**
 *
 * 한동안 두 잣대가 따로 있었다. 이쪽은 「통과된 사진(ok)이 있는가」를
 * 보고 아래쪽은 「사진이 있는가」만 봤는데, 화면은 아래쪽만 불렀다.
 * 그래서 본인은 「인연 받기」를 눌러 활동이 되고 다 됐다고 믿는데,
 * 남에게는 안 보였다 — 잣대가 둘이면 반드시 한쪽은 거짓말을 한다.
 * (게다가 사진에 `ok` 를 찍는 코드가 애초에 없었다.)
 *
 * 잣대를 하나로 모은다. 여기는 그 하나를 불러 쓰는 얇은 껍데기다.
 */
export function 채비됐나(p: 인연프로필 | null): boolean {
  return 모자란것(p).length === 0
    && (p?.approvedPhotoCount ?? 0) > 0
    && (!p?.photoProofRequired || p.photoProof?.state === "ok");
}

/** 아직 못 채운 것 — 화면이 그대로 물어보면 된다. **이것이 유일한 잣대다** */
export function 모자란것(p: 인연프로필 | null): string[] {
  const 빠진: string[] = [];
  // 여기서도 한 번 더 버틴다 — 갖추기를 안 거친 문서가 올 수도 있다
  if (!p || !(p.photos ?? []).length) 빠진.push("사진");
  // 성별은 본인 인증에서 받는다 — 지금은 빠진 칸으로 세지 않는다
  if (!p?.born) 빠진.push("나이");
  // 칸 이름은 「거주」인데 모자란 것은 「지역」이라 적고 있었다 —
  // 형이 두 번 짚었다. 같은 것을 두 이름으로 부르면 어느 칸을 채우라는
  // 말인지 모른다. 칸 이름 그대로.
  if (!p?.area) 빠진.push("거주");
  // 형: 「사진이랑 프로필 넣어야 가입」 — 한 마디가 그 프로필이다
  if (!p?.line?.trim()) 빠진.push("한 마디");
  // 형: 「물음별로 상세히 쓰도록, 써야지만 표출되도록」
  // 형: 「물음이란 말 지우고」 — 칸 이름은 「나에 대해」
  if (답한수(p) < 물음최소) 빠진.push("나에 대해");
  if (본인확인_켬 && !p?.verified) 빠진.push("본인확인");
  return 빠진;
}

/**
 * 내 프로필 — **읽는 자리에서 모양을 갖춰 준다.**
 *
 * 형: 「내 프로필 등록이 왜 자꾸 page couldn't load 라고 뜰까」
 * 자가진단(/dev/yeon)이 짚었다:
 *   프로필 읽기 ❌ Cannot read properties of undefined (reading 'length')
 *   시험 사진 치우기 ❌ … (reading 'filter')
 *
 * 까닭 — 프로필저장()은 **고친 칸만** 적는다(merge). 그러니 사진을 한 번도
 * 안 올린 사람의 문서에는 `photos` 칸이 **아예 없다.** 그런데 화면은
 * 그릴 때마다 모자란것(me)을 부르고, 그 안에서 `p.photos.length` 를 읽는다.
 * 없는 것의 길이를 읽으면 그 자리에서 던져지고, 그리는 중에 던져지면
 * **판이 통째로 사라진다.** 브라우저는 그걸 「이 페이지를 불러올 수
 * 없습니다」로 적는다.
 *
 * 부르는 쪽마다 `?? []` 를 붙이는 건 한 군데만 빠뜨려도 도로 터진다.
 * **들어오는 문에서 한 번** 갖춰 보낸다 — 그 뒤로는 늘 배열이다.
 */
export async function 내프로필(): Promise<인연프로필 | null> {
  const u = auth.currentUser;
  if (!u) return null;
  const s = await getDoc(doc(db, YEON, u.uid));
  if (!s.exists()) return null;
  const profile = 갖추기({ uid: u.uid, ...s.data() });
  // 저장된 긴 다운로드 주소는 쓰지 않는다. 내 사진도 서버가 준 짧은
  // 주소로만 미리 본다. 실패해도 프로필 편집 자체는 멈추지 않는다.
  const signed = await fetch("/api/yeon/photo", {
    headers: { authorization: `Bearer ${await u.getIdToken()}` },
    signal: AbortSignal.timeout(12_000),
    cache: "no-store",
  })
    .then((r) => r.ok ? r.json() : null)
    .catch(() => null);
  const byPath = new Map<string, string>(
    Array.isArray(signed?.photos)
      ? signed.photos.filter((x: unknown): x is { path: string; url: string } =>
          !!x && typeof (x as { path?: unknown }).path === "string" && typeof (x as { url?: unknown }).url === "string")
          .map((x: { path: string; url: string }) => [x.path, x.url])
      : [],
  );
  profile.photos = profile.photos.map((photo) => ({ ...photo, url: byPath.get(photo.path) ?? "" }));
  return profile;
}

/** 없는 칸을 빈 것으로 채운다 — 목록 칸은 반드시 배열이어야 한다 */
export function 갖추기(raw: Record<string, unknown>): 인연프로필 {
  const 줄 = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
  return {
    ...(raw as 인연프로필),
    photos: Array.isArray(raw.photos) ? (raw.photos as 사진[]) : [],
    vibe: 줄(raw.vibe),
    like: 줄(raw.like),
    care: 줄(raw.care),
    date: 줄(raw.date),
  };
}

export async function 프로필저장(
  part: Partial<인연프로필>
): Promise<void> {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  await setDoc(
    doc(db, YEON, u.uid),
    { ...part, uid: u.uid, at: serverTimestamp() },
    { merge: true }
  );
}

/**
 * 사진을 **다시 구워서** 올린다.
 *
 * 형: 「사진 한 장 올려 봤는데 안 된다」 — 저장소가 아니라 내 코드가
 * 먼저 막고 있었다. jpg·png·webp 만 받았는데 아이폰이 찍는 것은 HEIC 다.
 *
 * 그래서 **받은 그대로 올리지 않는다.** 브라우저가 열 수 있는 그림이면
 * 무엇이든 받아서 한 번 다시 굽는다. 얻는 것이 셋이다 —
 *  ① HEIC 가 통과한다(사파리는 HEIC 를 그릴 줄 안다. 그려서 JPEG 로 굽는다)
 *  ② **박힌 위치가 떨어져 나간다.** 사진의 EXIF 에는 찍은 자리의 위도·경도가
 *     들어 있다. 얼굴 사진이 오가는 판에서 그건 집 주소다. 다시 구우면
 *     화소만 남고 그 칸은 통째로 사라진다
 *  ③ 긴 변 1600 으로 줄이니 저장소 값도 사람 수만큼 곱해지지 않는다
 * 못 굽는 것(정말 그림이 아닌 것)만 원래대로 올려 보고, 그것도 안 되면
 * 그때 막는다.
 */
async function 다시굽기(file: File): Promise<{ 짐: Blob; 종류: string; 끝: string }> {
  if (file.size === 0 || file.size > 40 * 1024 * 1024)
    throw new Error("빈 파일이거나 너무 큰 사진입니다. 40MB 이하 사진을 선택해 주세요.");

  // 긴 변 한도. 형: 「사진 왜 누리끼리하지? 원본대로 올라가도록」
  //
  // 누런 기는 칠(CSS filter)이 범인이라 걷었다. 그래도 **굽는 값**은
  // 같이 올린다 — 1280·0.86 은 얼굴에서 살결이 뭉개지는 자리다.
  // 1600 으로 올려도 옛날처럼 메모리가 터지지 않는다: 이제는
  // createImageBitmap 이 **처음부터 줄여서 푼다**(원본을 통째로 펴지
  // 않는다). 위험했던 건 크기가 아니라 옛길이었다.
  const 한도 = 1600;
  const 결 = 0.92;

  const 굽기 = async (그림: ImageBitmap | HTMLImageElement, w: number, h: number) => {
    const 배 = Math.max(w, h) > 한도 ? 한도 / Math.max(w, h) : 1;
    const W = Math.max(1, Math.round(w * 배)), H = Math.max(1, Math.round(h * 배));
    // OffscreenCanvas 가 있으면 그쪽으로 — 판(DOM)에 캔버스를 매달지 않으니
    // 다 쓰고 나면 곧바로 치워진다
    if (typeof OffscreenCanvas !== "undefined") {
      const c = new OffscreenCanvas(W, H);
      const x = c.getContext("2d");
      if (!x) return null;
      x.imageSmoothingQuality = "high";
      x.drawImage(그림 as CanvasImageSource, 0, 0, W, H);
      return await c.convertToBlob({ type: "image/jpeg", quality: 결 });
    }
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d");
    if (!x) return null;
    x.imageSmoothingQuality = "high";
    x.drawImage(그림 as CanvasImageSource, 0, 0, W, H);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 결));
    // 다 구웠으면 판을 0×0 으로 줄여 자리를 바로 놓아 준다
    c.width = 0; c.height = 0;
    return blob;
  };

  // ── ① 줄여서 **펴는** 길 (createImageBitmap) ──────────────
  //
  // 형: 「내 프로필 등록이 왜 자꾸 페이지 couldn't load 라고 뜰까」
  //
  // 까닭이 여기 있었다. `new Image()` 로 열면 브라우저가 **원본을 통째로
  // 펼친 뒤** 줄인다. 아이폰 사진 4032×3024 = 1,220만 화소 × 4바이트
  // = **48MB 한 덩이**다. HEIC 푸는 중간 버퍼, 줄인 판, JPEG 굽는 버퍼가
  // 거기 겹친다. 게다가 사진 칸이 여러 장을 받으므로 앞엣것이 아직 안
  // 치워졌는데 다음 것을 편다 — 폰 한 판 몫을 그대로 넘긴다.
  // 그러면 코드가 던지는 게 아니라 **판 그리는 일꾼이 죽는다.**
  // 브라우저는 그걸 「이 페이지를 불러올 수 없습니다」로 적는다.
  // 콘솔에 아무 자국이 없던 까닭이 이것이다 — 오류가 아니라 부고였다.
  //
  // createImageBitmap 에 resizeWidth 를 주면 **처음부터 그 크기로 푼다.**
  // 48MB 짜리 한 덩이가 아예 안 생긴다.
  if (typeof createImageBitmap === "function") {
    let bmp: ImageBitmap | null = null;
    try {
      bmp = await createImageBitmap(file, {
        resizeWidth: 한도,
        resizeQuality: "high",
      } as ImageBitmapOptions);
      // 세로로 긴 사진이면 폭 기준으로 줄인 것이 한도를 넘을 수 있다 —
      // 굽기가 한 번 더 잰다
      const blob = await 굽기(bmp, bmp.width, bmp.height);
      if (blob) return { 짐: blob, 종류: "image/jpeg", 끝: "jpg" };
    } catch {
      /* 이 길이 막히면 아래 옛길로 */
    } finally {
      bmp?.close();
    }
  }

  // ── ② 옛길 — 여기서도 한도는 지킨다 ───────────────────────
  try {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      await new Promise<void>((ok, no) => {
        const timer = setTimeout(() => { img.src = ""; no(new Error("사진 열기 시간 초과")); }, 20_000);
        img.onload = () => { clearTimeout(timer); ok(); };
        img.onerror = () => { clearTimeout(timer); no(new Error("못 연다")); };
        img.src = url;
      });
      const blob = await 굽기(img, img.naturalWidth, img.naturalHeight);
      // 다 썼으면 그림도 놓아 준다
      img.src = "";
      if (!blob) throw new Error("사진 변환 실패");
      return { 짐: blob, 종류: "image/jpeg", 끝: "jpg" };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    throw new Error("사진을 열지 못했어요. JPG·PNG·WEBP로 저장한 사진을 다시 선택해 주세요.");
  }
}

// Retrying the same File resumes registration at the same storage path.
// Keep these checkpoints in memory only; never persist personal photo bytes.
const photoCheckpoints = new WeakMap<File, { uid: string; path: string; uploaded: boolean; blob: Blob; contentType: string }>();

/** 사진을 올린다 — 저장소에 두고, 프로필에는 pending 으로 적는다 */
export async function 사진올리기(file: File, progress?: PhotoProgress): Promise<사진> {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  // 사진이 아닌 것만 막는다. 갈래는 다시 구우면서 맞춘다
  if (!/^image\//.test(file.type) && !/\.(hei[cf]|jpe?g|png|webp)$/i.test(file.name))
    throw new Error("사진 파일만 올릴 수 있습니다");
  if (file.size > 40 * 1024 * 1024) throw new Error("사진이 너무 큽니다 (40MB 까지)");

  let job = photoCheckpoints.get(file);
  if (job && job.uid !== u.uid) throw new Error("계정이 바뀌었어요. 사진을 다시 선택해 주세요.");
  if (!job) {
  const { 짐, 종류, 끝 } = await 다시굽기(file);
  if (!/^image\/(jpeg|png|webp)$/.test(종류))
    throw new Error(`이 사진은 다루지 못합니다 (${종류 || "갈래 모름"})`);
  if (짐.size >= 8 * 1024 * 1024) throw new Error("사진이 너무 큽니다");

    job = { uid: u.uid, path: `yeon/${u.uid}/${crypto.randomUUID()}.${끝}`, uploaded: false, blob: 짐, contentType: 종류 };
    photoCheckpoints.set(file, job);
  }
  const { path } = job;
  try {
    if (auth.currentUser?.uid !== u.uid) throw new Error("계정이 바뀌었어요. 다시 로그인해 주세요.");
    if (!job.uploaded) {
      await uploadPhotoBytes(path, job.blob, job.contentType, progress);
      job.uploaded = true;
    } else progress?.(100);
    // 사진 배열은 Firestore에서 브라우저가 직접 고치지 않는다. 그 길을
    // 열어 두면 콘솔에서 pending을 ok로 바꿔 승인제를 통째로 건널 수 있다.
    const at = Date.now();
    await registerPhoto("/api/yeon/photo", u.uid, { path });
    photoCheckpoints.delete(file);
    return { path, url: "", state: "pending", at };
  } catch (e) {
    // 「사진을 올리지 못했습니다」 한 줄로 삼키면 다음 사람이 또 처음부터
    // 파야 한다. 저장소가 아예 안 열려 있던 것을 찾는 데 한나절을 썼다.
    // **까닭을 그대로 보여 준다** — 고칠 사람이 바로 알아보게.
    throw new Error(photoError(e));
  }
}

/** 사진 한 장을 지운다(목록에서만 — 저장소 청소는 뒷방이 한다) */
export async function 사진빼기(path: string): Promise<void> {
  const u = auth.currentUser;
  if (!u) return;
  const r = await fetch("/api/yeon/photo", {
    method: "DELETE",
    headers: { "content-type": "application/json", authorization: `Bearer ${await u.getIdToken()}` },
    body: JSON.stringify({ path }),
  });
  if (!r.ok) throw new Error("사진을 지우지 못했습니다");
}

export type 인증도전 = { gesture: string; code: string; until: number };

/** 즉석 인증은 갤러리가 아닌 카메라 입력을 쓰고, 공개 사진 칸과 분리한다. */
export async function 인증도전받기(): Promise<인증도전> {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  const r = await fetch("/api/yeon/proof", { headers: { authorization: `Bearer ${await u.getIdToken()}` } });
  if (!r.ok) throw new Error("인증 동작을 불러오지 못했습니다");
  return r.json() as Promise<인증도전>;
}

export async function 인증사진올리기(file: File, challenge: 인증도전, progress?: PhotoProgress): Promise<void> {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  const { 짐, 종류, 끝 } = await 다시굽기(file);
  const path = `yeon-proof/${u.uid}/${crypto.randomUUID()}.${끝}`;
  try {
    await uploadPhotoBytes(path, 짐, 종류, progress);
    await registerPhoto("/api/yeon/proof", u.uid, { path, code: challenge.code });
  } catch (error) { throw new Error(photoError(error)); }
  void pingPush({ kind: "proof" });
}

/** 지역 — 절이 있는 곳 위주로. 리스트가 길면 고르기가 일이 된다 */
export const 지역들 = [
  "서울",
  "경기",
  "인천",
  "강원",
  "대전·세종",
  "충북",
  "충남",
  "대구",
  "경북",
  "부산",
  "울산",
  "경남",
  "광주",
  "전북",
  "전남",
  "제주",
];
