@AGENTS.md

## 문서부터 본다

라이브러리나 프레임워크 코드를 쓸 때는 **항상 Context7로 최신 문서를 먼저 확인한다.**
기억에 있는 걸로 쓰지 않는다 — 아는 것 같아도 본다.


## Google 로그인 도메인 — 2026-12-01

- 소유자 요청으로 `src/lib/firebase.ts`의 authDomain을 `www.hwa-du.com`으로 변경했다. Google OAuth 웹 클라이언트에 `https://www.hwa-du.com`과 `https://www.hwa-du.com/__/auth/handler`를 추가했고 기존 콜백은 보존했다. Firebase authorizedDomains에도 www가 이미 있다.
- 기존 `next.config.ts`의 `/__/auth/:path*` 프록시와 팝업 우선/네이티브 인증 흐름은 유지한다. HTTPS 핸들러 200과 로컬 타입 검사를 확인했다. 실제 새 로그인 완료·모바일 리다이렉트 실연습은 별도다.
- 코드 커밋은 `9822fee`. 다른 미커밋 카드 화면 작업은 제외하고 이 커밋의 사본으로 Vercel 기존 `hwadoo/hwa-du.com`에 수동 배포했다. Git 원격 push는 하지 않았다. 이후 Git 배포 전에 이 커밋을 포함해야 이전 로그인 주소로 돌아가지 않는다.
