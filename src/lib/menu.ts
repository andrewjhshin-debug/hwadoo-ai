// ─────────────────────────────────────────────────────────────
// 메뉴 — 앱의 방 전부와 찾는 말. ☰ 판(DoryangMenu)이 이걸 그린다.
// 형(12-31): 「메뉴가 많잖아. 인스타처럼 내 정보에서도 검색해서 메뉴 찾을 수 있게」
// 이름을 몰라도 닿아야 한다 — 「환불」이라 쳐도 연꽃이, 「ㅂㅍㅂ」라 쳐도 백팔배가 나온다.
// 고치면 node scripts/menu-search-check.mjs
// ─────────────────────────────────────────────────────────────

/** [길, 이름, 한자, 찾는 말] */
export type Room = readonly [href: string, name: string, mark: string, words: string];

export const MENU: { title: string; rooms: Room[] }[] = [
  {
    title: "수행",
    rooms: [
      ["/bae", "백팔배", "拜", "108배 절 운동"],
      ["/sambae", "삼귀의", "歸", "삼배 3배 예불 귀의"],
      ["/breath", "호흡", "息", "숨 명상 수식관 불면 잠"],
      ["/mung", "멍", "無", "멍때리기 명상 쉼 빗소리 계곡물"],
      ["/hasim", "하심", "下", "마음 화 미움 내려놓기"],
      ["/mandala", "만다라", "曼", "그림 색칠"],
      ["/walking", "포행", "步", "걷기 걸음 만보 산책"],
      ["/tower", "돌탑", "塔", "돌 쌓기 게임 랭킹"],
      ["/sutra", "외우기", "經", "반야심경 경전 진언 독경 암송"],
      ["/empty", "비움", "空", "무지출 무살생 채식 달력 가계부"],
    ],
  },
  {
    title: "공부",
    rooms: [
      ["/ganhwaseon", "간화선", "禪", "참선 화두 선 명상"],
      ["/masters", "선지식", "師", "스님 큰스님 말씀 법문 명언"],
      ["/learn", "불교 공부", "學", "배움 기초 입문 교리 사성제"],
      ["/room", "사유의 방", "思", "생각 질문 대화"],
      ["/my-hwadu", "화두 던지기", "問", "내 질문 쓰기 올리기"],
      // 형: 「버튼 중에 체험하기 하나 넣고 되살리자」 — 내 도량 「전체 보기」를 걷으며 길이 끊겼던 것을 여기로
      ["/try", "체험하기", "試", "처음 안내 맛보기"],
      ["/archive", "지난 화두", "庫", "기록 답 일기 보관함"],
      ["/goods", "서고", "書", "책 추천 도서"],
    ],
  },
  {
    title: "함께",
    rooms: [
      ["/gathering", "인연", "緣", "게시판 모임 친구 같이 가요 소개팅 글쓰기"],
      ["/pilgrimage", "손잡고 절로", "寺", "사찰 지도 순례 근처 절 찾기 템플스테이 참배 인증"],
      ["/moment", "시절인연", "時", "사진 갤러리"],
      ["/pet", "배웅", "送", "추모 반려동물 강아지 고양이 펫로스 무지개다리"],
      ["/tea", "차 한 잔", "茶", "후원 보시"],
    ],
  },
  {
    title: "나",
    rooms: [
      ["/lotus", "연꽃", "蓮", "충전 결제 환불 카카오페이 구매 잔액 지갑 공양"],
      ["/archive#saved-sentences", "간직한 문장", "藏", "북마크 저장 즐겨찾기"],
      ["/rank", "정진 순위", "進", "랭킹 등수 공덕"],
      ["/draw", "오늘의 운세", "占", "뽑기 점"],
      ["/saju", "산신각", "山", "사주 운세 토정비결 신년운세 궁합"],
      ["/tamjinchi", "불심투자", "投", "탐진치 주식 투자 일지"],
      ["/settings/preferences", "설정", "設", "알림 푸시 소리 음소거 진동 문의 카톡 고객센터 홈 화면 추가"],
    ],
  },
];

/** 목록엔 없고 찾을 때만 나오는 곳 — 아래 띠·공덕 판 안·글 */
const HIDDEN: Room[] = [
  ["/", "오늘의 화두", "話", "홈 첫 화면 물음 뜰"],
  ["/candle", "법당", "堂", "촛불 초 연등 공양 부처님 기도"],
  ["/moktak?lane=moktak", "목탁", "鐸", "공덕 염불 자동 목탁 관세음보살"],
  ["/moktak?lane=yeomju", "염주", "珠", "공덕 팔찌 단주"],
  ["/moktak?lane=bowl", "싱잉볼", "鉢", "공덕 종 소리 명상"],
  ["/moktak?lane=keycap", "키캡", "鍵", "공덕 키보드"],
  ["/moktak?lane=jing", "징", "鉦", "공덕 소리"],
  ["/moktak?lane=drum", "북", "鼓", "공덕 법고 소리"],
  ["/moktak?lane=mani", "마니차", "輪", "공덕 돌리기 옴마니반메훔"],
  ["/letters", "쪽지함", "信", "메시지 대화 채팅 편지"],
  ["/gathering/yeon", "오늘의 인연", "緣", "소개 매칭 프로필"],
  ["/gathering/me", "인연 프로필", "緣", "내 사진 소개 본인 인증"],
  ["/settings", "내 정보", "我", "로그인 로그아웃 탈퇴 회원 계정 법명 닉네임 신도증 메일 알림"],
  ["/about", "서비스 소개", "案", "회사 사업자 정보"],
  ["/terms", "이용약관", "約", "환불 규정"],
  ["/privacy", "개인정보 처리방침", "約", "보안"],
  ["/youth", "청소년 보호", "約", "신고"],
];

const flat = (s: string) => s.toLowerCase().replace(/\s/g, "");
const 첫소리 = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const 초성 = (s: string) => [...s].map((c) => { const k = c.charCodeAt(0) - 0xac00; return k >= 0 && k < 11172 ? 첫소리[Math.floor(k / 588)] : c; }).join("");

/** 이름이 맞는 것 먼저, 그다음 찾는 말이 맞는 것 */
export function findRooms(q: string): Room[] {
  const k = flat(q);
  if (!k) return [];
  const 닿소리만 = /^[ㄱ-ㅎ]+$/.test(k);
  const score = ([, name, mark, words]: Room) => {
    const n = 닿소리만 ? 초성(flat(name)) : flat(name);
    if (n.startsWith(k)) return 0;
    if (n.includes(k) || mark === k) return 1;
    if (닿소리만) return 9;
    // 낱말째 — 붙여 견주면 「절 운동」의 「절운」처럼 없는 말이 걸린다
    const w = words.split(" ").map(flat);
    if (w.some((x) => x.startsWith(k))) return 2;
    return w.some((x) => x.includes(k)) || flat(words).includes(k) && k.length > 2 ? 3 : 9;
  };
  return [...MENU.flatMap((g) => g.rooms), ...HIDDEN].map((r) => [score(r), r] as const)
    .filter(([s]) => s < 9).sort((a, b) => a[0] - b[0]).map(([, r]) => r);
}
