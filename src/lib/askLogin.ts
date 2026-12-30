// 로그인이 필요한 자리는 어디서든 이 한 줄 — 카카오·네이버·구글을 고르는 판(LoginSheet)이 뜬다.
// 여태는 방마다 구글 창만 띄워, 카카오로 쓰는 사람은 내 도량까지 가야 했다(12-30).
// 답: 들어왔으면 true, 닫았으면 false. 카카오·네이버는 화면을 떠났다 돌아오니 답이 안 온다 — 쓰던 글은 keepDraft 로 먼저 맡길 것.
import { auth } from "@/lib/firebase";

export const LOGIN_EVENT = "hwadu-ask-login";
export type LoginAsk = { say?: string; done: (ok: boolean) => void };

export function askLogin(say?: string): Promise<boolean> {
  if (auth.currentUser) return Promise.resolve(true);
  return new Promise((done) => window.dispatchEvent(new CustomEvent<LoginAsk>(LOGIN_EVENT, { detail: { say, done } })));
}
