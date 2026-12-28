<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# 화두 (hwadoo-ai)

> Claude·Codex·Gemini 공통 규칙 파일. 위 Next.js 블록은 `next dev`가 다시 써 넣으므로 지우지 않는다.

## 기술 스택
- Next.js 16 (App Router, `src/app`) + React 19 + TypeScript + Tailwind 4
- Firebase(`hwadu-9dc7b`): Auth·Firestore·Storage·Realtime DB. 규칙은 `firestore.rules`, `storage.rules`, `database.rules.json`
- Android 앱: Capacitor (`android/`, `capacitor.config.ts`), CI는 `.github/workflows/android.yml`
- 배포: Vercel(`hwa-du.com`). 매일 0시 푸시 cron(`vercel.json`). 오류 수집: Sentry

## 명령
- 개발: `npm run dev` / 타입 검사: `npx tsc --noEmit` / 린트: `npm run lint` / 빌드: `npm run build`
- 규칙 배포: `npm run rules:deploy` (콘솔에 손으로 붙여넣지 않는다. 블록이 통째로 빠진 사고가 있었다)
- 화면별 검사 스크립트: `scripts/*-test.mjs`, `scripts/*-check.mjs`

## 폴더
- `src/app` 화면·API(`src/app/api`), `src/components` 공용 컴포넌트, `src/lib` 로직·firebase
- `docs/` 기획·브랜드·출시 점검표(`RELEASE-CHECKLIST.md`)·인수인계(`AI-HANDOFF.md`)

## 금지
- `.env*` 등 키·비밀을 커밋하거나 `public/`에 두지 않는다.
- 운영 배포(git push, vercel 배포, 규칙 배포)와 운영 DB 변경은 소유자 승인 전에 하지 않는다.
- 바탕화면 `화두 서명키 (지우지 마)` 폴더는 앱 서명키다. 건드리지 않는다.
- 출처 모르는 미커밋 변경은 다른 작업자의 것이다. 되돌리거나 내 커밋에 섞지 않는다.

## 자동 검사와 배포 전 리뷰 (Claude Code 훅, `.claude/settings.json`)
- 코드(.md 제외)가 바뀐 채 턴이 끝나면 `npx tsc --noEmit`이 자동으로 돈다. 실패하면 고칠 때까지 끝낼 수 없다.
- `git push`·`vercel`·`firebase deploy`·`rules:deploy`는 지금 작업 트리에 대한 Codex 리뷰 기록이 없으면 막힌다.
  배포 전에 `node scripts/codex-review.cjs`로 리뷰받고, 지적 사항을 소유자에게 보고한 뒤 승인을 받는다.
  리뷰어는 사장님이 고른다(챗젬클). **기본값은 `scripts/reviewers.txt`**: `claude`=클로드로만(지금 기본, 2026-12-12 사장님 지시), `gemini`=클로드+제미나이, `codex+gemini`=클로드+코덱스+제미나이.
  - 사장님이 "이번엔 제미나이도 같이" → 그 한 번만 `--with-gemini`. "챗GPT도 같이 검증해" → `--with-codex`(셋 다). "클로드로만" → `--claude-only`.
  - 사장님이 "앞으로 기본은 ~로" 하면 `scripts/reviewers.txt`를 그 값으로 바꾸고 커밋한다. 사장님 말 없이 바꾸지 않는다.
  - Codex를 쓰는 리뷰에서 Codex가 사용 한도에 걸리면 자동으로 Gemini만으로 진행하고 그 사실을 보고한다.
- **git 목줄(`.githooks/pre-push`)은 도구와 상관없이 걸린다.** 누가 push 하든 검사 통과와 Codex 리뷰 기록이 없으면 막힌다. 새로 클론했으면 `git config core.hooksPath .githooks`로 켠다.
- Codex·Gemini가 직접 작업할 때도 같은 순서(검사 통과 → 다른 AI 리뷰 → 소유자 승인 → 배포)를 따른다.

## 회의 구조 — 큰 일은 역할을 나눠서 한다 (2026-12-28 사장님 지시)

- **언제:** 사장님이 "회의로 해", "회의해", "전원회의"라고 하면 한다. 그런 말이 없어도 새 기능이나 여러 화면·데이터 구조를 함께 바꾸는 큰 일이면 한다. 문구·색·작은 버그처럼 한두 군데 고치는 일은 회의 없이 바로 한다.
- **의장(이 방의 클로드):** 일을 나누고, 의견이 갈리면 정하고, 끝까지 책임진다. 사장님께는 의장만 보고한다.
- **조사·기획:** 하위 에이전트(Agent 도구)로 동시에 돌린다. 조사는 지금 코드·기존 결정·사실을 찾고, 기획은 방법과 순서를 짠다. 필요한 역할만 부르고, 파일은 고치지 않는다.
- **제작:** 의장이 직접 한다. 나눠 맡길 때는 같은 파일을 둘이 만지지 않게 한다.
- **검수:** 만들지 않은 새 하위 에이전트가 한다. 만든 쪽의 결론은 알려 주지 않고 요구 사항과 바뀐 코드만 준다. 오류와 빠진 것을 찾는다.
- **종합:** 의장이 지적을 직접 확인해 맞는 것만 고치고, 검사를 다시 돌린다.
- **제미나이:** 사장님이 말할 때만 부른다. 부르는 법은 위 「자동 검사와 배포 전 리뷰」를 따른다.
- 회의를 해도 검사·배포 전 리뷰·승인 규칙은 그대로다. 보고는 "무엇을 정했나 / 무엇을 고쳤나 / 사장님이 정할 것"만 짧게 한다.
