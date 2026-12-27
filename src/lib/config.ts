// ─────────────────────────────────────────────────────────────
// 서비스 설정 — 나중에 바꿀 값들은 전부 여기에 모아 둔다.
// ─────────────────────────────────────────────────────────────

export const SITE_NAME = "화두";
export const SITE_NAME_EN = "HWADU"; // 영문 표기는 hwadu로 통일
// 대표 주소 — Vercel에서 www가 기본(primary)으로 설정되어 있다
export const SITE_URL = "https://www.hwa-du.com";

// 슬로건 — 서비스의 얼굴
export const SLOGAN = "모두가 AI에게 묻는 시대, 화두는 당신에게 묻는다.";
export const SITE_TAGLINE = "AI는 답하지 않습니다. 당신에게 묻습니다.";

// ── 문 여닫기 ────────────────────────────────────────────────
// 형: 「사람들 막 들어온다. 일 커지기 전에 베타테스트라고 두고
//      차 한 잔만 열어두고 연꽃 공양은 일단 닫아. 내가 열라고 하면 바로 열고」
//
// **여는 법은 이 한 줄을 true 로 바꾸는 것뿐이다.** 들머리를 여기저기
// 지워 두면 다시 열 때 빠뜨린다. 문만 잠근다.
export const LOTUS_OPEN = true; // 12-25 카카오페이 재심사 — 구매 화면을 「결제하기」 직전까지 연다. 결제는 PAY_READY 가 잠근다. 앱은 lotus/page.tsx 가 닫아 둔다(플레이 결제 정책)
/** 결제 손잡이 — Vercel 환경변수 NEXT_PUBLIC_PAY_READY=1 이면 열린다(KAKAOPAY_CID·KAKAOPAY_SECRET_KEY 도 함께). 없으면 [결제하기]가 「결제 준비 중」으로 꺼져 있다 */
export const PAY_READY = process.env.NEXT_PUBLIC_PAY_READY === "1";

/** 베타 딱지 — 정식으로 열 때 false */
export const BETA = true;

// 차 한 잔(찻값 결제) 링크 — 주소가 정해지면 여기만 바꾸면 된다.
// null 이면 "찻자리를 마련하고 있습니다"로 표시된다.
// 12-25 형 「결제는 다 닫고 준비중」 — 송금 QR 은 형 개인 카카오페이 지갑이라 사업 대금 길로 쓰지 않는다. 옛 값 https://qr.kakaopay.com/Fdo2KqicH
export const DONATION_URL: string | null = null;

// 문의·광고 이메일 (하이웍스 정리 전까지 gmail로 통일)
export const CONTACT_EMAIL = "admin@ibod.co.kr";
// 카톡 문의 — 형이 만든 1:1 오픈채팅(12-28). 형 번호는 안 보인다. 링크가 바뀌면 여기만.
export const KAKAO_CHAT = "https://open.kakao.com/o/skb6un3i";

// 사업자 정보 — 전자상거래법상 하단 표기 의무. 연락처는 070 회선이 나오면
// 그 번호로 바꾼다(그전까지는 이메일로 갈음).
export const BIZ_NAME = "스바하"; // 상호
export const BIZ_OWNER = "신준혁"; // 대표자
export const BIZ_REG_NO = "265-68-00422"; // 사업자등록번호
export const BIZ_MAIL_ORDER_NO = "제2026-고양덕양구-2084호"; // 통신판매업신고번호
export const BIZ_ADDRESS = "경기도 고양시 덕양구 안진6길 23, 201호 (지축동)"; // 소재지
export const BIZ_PHONE: string | null = "070-7954-1449"; // 2026-12-21 개통

// 계좌이체(무통장입금) 수납 계좌 — PG 승인 전까지 연꽃 공양이 이 계좌로 받는다.
// null 이면 /lotus 결제 단계가 "준비 중" 안내로 표시된다.
export const BANK_INFO: { bank: string; account: string; holder: string } | null = {
  bank: "KB국민은행",
  account: "032901-04-313278",
  holder: "신준혁(스바하)", // 이체 화면에 뜨는 표기 그대로 — 구매자가 헷갈리지 않게
};

// 관리자 계정 UID — 이 계정으로 로그인해야만 /admin 이 열린다.
// (UID는 이름표일 뿐, 공개되어도 권한과 무관 — 권한은 Firestore 규칙이 지킨다)
export const ADMIN_UID = "HvYY1QPhLiMLc5NezM1jt0QdUiM2";

// 뒷방 부계정 — 이메일로 가른다 (규칙에도 같은 이메일이 올라 있어야 한다)
// 형: 「이건 관리자가 아니야, 제외하고 iphonecharging1@gmail.com」 —
// 그 계정으로 **보통 사람처럼** 시험하려는데 뒷방으로 들어가 버렸다.
// 뒷방 주인은 값을 안 치르고 막히지도 않으니, 그 눈으로는 아무것도 안 보인다.
export const ADMIN_EMAILS = ["andrewjhshin@gmail.com"];

// 이 계정이 뒷방 주인인가 — 본계정(UID) 또는 부계정(이메일)
export function isAdminAccount(
  u?: { uid?: string | null; email?: string | null; emailVerified?: boolean | null } | null
): boolean {
  if (!u) return false;
  if (u.uid === ADMIN_UID) return true;
  // 이메일은 Firebase가 확인했다는 표까지 함께 있어야 한다. 화면에서
  // 뒷방 단추만 숨기고 서버의 무료 혜택이 열리면 그쪽이 새 문이 된다.
  return u.emailVerified === true
    && !!u.email
    && ADMIN_EMAILS.includes(u.email.toLowerCase());
}

// 처음 쓰는 계정에 거저 쥐여 주는 연꽃 — 초기엔 후하게.
// dm.ts 가 아니라 여기 둔다. dm.ts 는 ./firebase 를 무는데 그 파일은
// 불러오는 순간 initializeApp() 을 돌려, 서버 라우트가 값 하나 쓰겠다고
// 물면 브라우저용 Firebase 가 서버에서 깨어난다.
// ※ firestore.rules 의 wallets create 가 「정확히 3송이」로 못박고 있다 —
//   이 값을 바꾸면 규칙도 같이 고쳐야 한다.
export const FIRST_GRANT = 3;

// 쪽지(게시판 연등 1:1 서신) — 2026-08-20 전면 개방.
// 닫을 일이 생기면 false 로 — Firestore 규칙의 dmOpen() 도 함께 닫는다.
export const DM_ENABLED = true;

// 웹푸시(아침 문안) VAPID 키 — 파이어베이스 콘솔 > 프로젝트 설정 > 클라우드 메시징
// > 웹 푸시 인증서의 키 쌍(공개값). 키가 오면 여기만 채우면 된다.
// 비어 있는 동안에는 알림 구획이 "준비 중"으로 표시된다.
export const PUSH_VAPID_KEY =
  "BMvP4X-pCjPq_fZPITtyxpaHKHv_IchD-3OfeE2708oT7GLyHfCV_7V_A22qOjInB6DoidkFugjdCFYabxP7Xo8";
