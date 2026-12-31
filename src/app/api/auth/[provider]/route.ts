// 카카오·네이버 로그인 — 파이어베이스가 직접 안 받는 둘이라 서버가 다리를 놓는다.
// ① 단추 → 여기(code 없음) → 카카오/네이버 동의 화면
// ② 돌아옴(code 있음) → 토큰 교환 → 회원 번호 → 파이어베이스 맞춤 토큰
// ③ /settings#hwadu-ct=… 로 보내면 sync.ts 가 signInWithCustomToken 으로 잇는다.
// 같은 창 안에서만 오가서 설치 앱(WebView)에서도 그대로 된다.
import { NextRequest, NextResponse } from "next/server";
import { getAuth } from "firebase-admin/auth";
import { adminApp } from "@/lib/firebaseAdmin";

type P = {
  authorize: string;
  token: string;
  me: string;
  id: () => string | undefined;
  secret: () => string | undefined;
  pick: (j: Record<string, unknown>) => { id?: string; name?: string };
};

const PROVIDERS: Record<string, P> = {
  kakao: {
    authorize: "https://kauth.kakao.com/oauth/authorize",
    token: "https://kauth.kakao.com/oauth/token",
    me: "https://kapi.kakao.com/v2/user/me",
    id: () => process.env.KAKAO_REST_KEY,
    secret: () => process.env.KAKAO_CLIENT_SECRET,
    pick: (j) => {
      const acc = j.kakao_account as { profile?: { nickname?: string } } | undefined;
      const props = j.properties as { nickname?: string } | undefined;
      return { id: j.id != null ? String(j.id) : undefined, name: acc?.profile?.nickname ?? props?.nickname };
    },
  },
  naver: {
    authorize: "https://nid.naver.com/oauth2.0/authorize",
    token: "https://nid.naver.com/oauth2.0/token",
    me: "https://openapi.naver.com/v1/nid/me",
    id: () => process.env.NAVER_CLIENT_ID,
    secret: () => process.env.NAVER_CLIENT_SECRET,
    pick: (j) => {
      const r = j.response as { id?: string; nickname?: string } | undefined;
      return { id: r?.id, name: r?.nickname }; // 실명(name)은 안 쓴다 — 방침에 「별명만」이라 적었다
    },
  },
};

const STATE = "hwadu-oauth-state";

const NONCE = "hwadu-oauth-n";
const FROM = "hwadu-oauth-from";
/** 돌아갈 자리 — 우리 사이트 안의 길만(「//남의집」 같은 열린 리다이렉트를 막는다) */
const safePath = (v: string | null | undefined) => (v && v.length <= 200 && /^(\/[\w-]+)*\/?(\?[\w=&%-]*)?$/.test(v) ? v : null);

function back(req: NextRequest, hash: string, ok = false) {
  // 떠난 탭이 준 일회용 표를 그대로 돌려준다 — 받는 쪽이 제 것인지 맞춰 본다
  const n = req.cookies.get(NONCE)?.value ?? "";
  // 들어왔으면 떠난 자리로, 못 들어왔으면 까닭을 띄워 주는 내 도량으로
  const to = (ok && safePath(req.cookies.get(FROM)?.value)) || "/settings";
  return NextResponse.redirect(new URL(`${to}#${hash}&n=${encodeURIComponent(n)}`, req.nextUrl.origin));
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const p = PROVIDERS[provider];
  const clientId = p?.id();
  if (!p || !clientId) return back(req, "hwadu-login-error=setup");

  const redirectUri = `${req.nextUrl.origin}/api/auth/${provider}`;
  const code = req.nextUrl.searchParams.get("code");

  // 동의 화면에서 「취소」 — 제공자가 error= 를 달아 돌려보낸다. 다시 떠나게 두면 빠져나올 길이 없다
  if (!code && req.nextUrl.searchParams.get("error")) return back(req, "hwadu-login-error=cancel");

  // ① 떠나기
  if (!code) {
    const state = crypto.randomUUID();
    const u = new URL(p.authorize);
    u.searchParams.set("response_type", "code");
    u.searchParams.set("client_id", clientId);
    u.searchParams.set("redirect_uri", redirectUri);
    u.searchParams.set("state", state);
    const res = NextResponse.redirect(u);
    res.cookies.set(STATE, state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/auth" });
    const n = req.nextUrl.searchParams.get("n") ?? "";
    if (/^[\w-]{8,64}$/.test(n)) res.cookies.set(NONCE, n, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/auth" });
    const from = safePath(req.nextUrl.searchParams.get("from"));
    if (from) res.cookies.set(FROM, from, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/api/auth" });
    else res.cookies.delete({ name: FROM, path: "/api/auth" });
    return res;
  }

  // ② 돌아옴 — 우리가 보낸 사람인지 state 로 확인
  const state = req.nextUrl.searchParams.get("state");
  if (!state || state !== req.cookies.get(STATE)?.value) return back(req, "hwadu-login-error=state");

  try {
    const body = new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, redirect_uri: redirectUri, code, state });
    const secret = p.secret();
    if (secret) body.set("client_secret", secret);
    const t = await fetch(p.token, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    const access = ((await t.json()) as { access_token?: string }).access_token;
    if (!access) return back(req, "hwadu-login-error=token");

    const me = await fetch(p.me, { headers: { Authorization: `Bearer ${access}` } });
    const { id, name } = p.pick((await me.json()) as Record<string, unknown>);
    if (!id) return back(req, "hwadu-login-error=profile");

    const app = adminApp();
    if (!app) return back(req, "hwadu-login-error=setup");
    const auth = getAuth(app);
    const uid = `${provider}:${id}`;
    // 이메일은 안 넣는다 — 구글로 쓰던 같은 메일과 부딪혀 막힌다
    try {
      await auth.getUser(uid);
    } catch {
      await auth.createUser({ uid, displayName: name?.slice(0, 40) || undefined });
    }
    const ct = await auth.createCustomToken(uid, { via: provider });
    const res = back(req, `hwadu-ct=${encodeURIComponent(ct)}`, true);
    res.cookies.delete({ name: FROM, path: "/api/auth" });
    res.cookies.delete({ name: STATE, path: "/api/auth" });
    res.cookies.delete({ name: NONCE, path: "/api/auth" });
    return res;
  } catch {
    return back(req, "hwadu-login-error=server");
  }
}
