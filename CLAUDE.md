@AGENTS.md

## 문서부터 본다

라이브러리나 프레임워크 코드를 쓸 때는 **항상 Context7로 최신 문서를 먼저 확인한다.**
기억에 있는 걸로 쓰지 않는다 — 아는 것 같아도 본다.


## Google 로그인 도메인 — 2026-12-01

- 소유자 요청으로 `src/lib/firebase.ts`의 authDomain을 `www.hwa-du.com`으로 변경했다. Google OAuth 웹 클라이언트에 `https://www.hwa-du.com`과 `https://www.hwa-du.com/__/auth/handler`를 추가했고 기존 콜백은 보존했다. Firebase authorizedDomains에도 www가 이미 있다.
- 기존 `next.config.ts`의 `/__/auth/:path*` 프록시와 팝업 우선/네이티브 인증 흐름은 유지한다. HTTPS 핸들러 200과 로컬 타입 검사를 확인했다. 실제 새 로그인 완료·모바일 리다이렉트 실연습은 별도다.
- 코드 커밋은 `9822fee`. 다른 미커밋 카드 화면 작업은 제외하고 이 커밋의 사본으로 Vercel 기존 `hwadoo/hwa-du.com`에 수동 배포했다. 2026-12-03 회향 배포와 함께 원격에 push 됨.

## 회원 번호(uid)와 로그인 종류 — 2026-12-27

- 회원 번호·짝 열쇠 모양은 `src/lib/uid.ts`(UID·PAIR·DOC_ID)만 쓴다. API 마다 정규식을 새로 적지 않는다. 구글 모양만 적어 카카오·네이버 회원이 호감·쪽지방·사진·초대에서 막혀 있었다.
- 카카오·네이버 회원은 메일이 없다. `email_verified` 로 일반 회원을 거르지 않는다(관리자 확인에만).
- 회원 기능을 점검할 때는 로그인되는지만 보지 말고 **구글·카카오·네이버 회원 각각으로** 기능 끝까지 눌러 본다(에뮬레이터).
