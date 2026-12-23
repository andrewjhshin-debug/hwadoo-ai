// ─────────────────────────────────────────────────────────────
// 연지원(蓮池院) — 수행자들이 글을 쓰고 이야기를 나누는 뜰.
// 글쓰기·댓글은 로그인한 사람만 (익명 악플 방지). 관리자는 무엇이든 내릴 수 있다.
// ─────────────────────────────────────────────────────────────

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { anonName } from "./anonName";
import { loadStore } from "./store";
import { pingPush } from "./dm";
import { rankHanjaFor } from "./badges";
import { 내프로필 } from "./yeon";
import { 알림울리기 } from "./alerts";

// 게시판 종류 — 연지원(community, 기본) / 차담회(gathering)
export type Board = "community" | "gathering" | "pet" | "petvow"; // petvow = 배웅 오재의 「생명에게 회향」 다짐 한 줄(셈에만 쓴다) // pet = 배웅(떠난 아이에게 남긴 편지를 나눈 것)

// 인연 글의 갈래 — 동행(기본, 절에 함께 가는 인연) · 도반 찾기(연애와 무관한
// 수행 동무) · 울력·봉사(절 일손 모집). 옛 글(category 없음)은 '동행'으로 본다.
export type GatheringCategory = "together" | "companion" | "service" | "intro" | "worry" | "free";

export const GATHERING_CATEGORIES: {
  key: GatheringCategory;
  label: string;
  hint: string;
}[] = [
  // 형: 「도반 찾기 울력봉사 셀소 자유 … 맨 뒤에 같이 가요」
  { key: "companion", label: "도반 찾기", hint: "사경·예불 등 함께할 수행" },
  { key: "service", label: "울력·봉사", hint: "절 일손을 모읍니다" },
  { key: "intro", label: "셀프 소개", hint: "나를 소개합니다" },
  { key: "worry", label: "마음 고민", hint: "연애·사람·일 — 털어놓기" },
  { key: "free", label: "자유", hint: "" },
  { key: "together", label: "같이 가요", hint: "절에 함께 갈 이" },
];

export function categoryLabel(c?: GatheringCategory | null): string {
  return GATHERING_CATEGORIES.find((g) => g.key === c)?.label ?? "같이 가요";
}

export type Post = {
  id: string;
  title: string;
  body: string;
  authorName: string;
  authorUid: string;
  gender?: "m" | "f" | null; // 음양 문양 — m=陽, f=陰 (안 골랐으면 없음)
  rankHanja?: string | null; // 걸음 뱃지 한 글자(尋·跡·牛) — 쓸 때의 걸음을 스냅샷
  deleted?: boolean; // 내려진 글 — 자리는 남고 댓글도 남는다
  hapjang: number;
  commentCount: number;
  views?: number; // 몇 명이 열어 봤는가
  board?: Board;
  createdAt?: { seconds: number };
  // ── 모임(gathering) 전용 — 절에 함께 가는 약속 (전부 선택) ──
  category?: GatheringCategory | null; // 갈래 — 없으면 '동행'으로 본다
  templeName?: string | null; // 어느 절로
  meetDate?: string | null; // 언제 — "2026-08-25" 꼴
  meetTime?: string | null; // 몇 시에 — "10:30" 꼴
  capacity?: number | null; // 같이 가요 — 몇 명까지(글쓴이 포함)
  meetPlace?: string | null; // 같이 가요 — 어디서 만나 어떻게 가나
  openChatUrl?: string | null; // 오픈채팅 링크 — open.kakao.com 만 허용
  lantern?: boolean; // 연등 — 연꽃 한 송이로 목록 맨 위에 밝힌 글
  bumpUntil?: number; // 끌어올림 — 🪷3 로 하루 맨 위(서버만 쓴다)
  photo?: string | null; // 배웅 — 떠난 아이 사진(기기에서 줄인 JPEG dataURL, 25k 글자 안)
  avatar?: boolean; // 글쓴이가 「글에 내 사진」을 켰다 — /api/avatar/{uid}
};

export type Comment = {
  id: string;
  body: string;
  authorName: string;
  authorUid: string;
  gender?: "m" | "f" | null; // 음양 문양
  rankHanja?: string | null; // 걸음 뱃지 한 글자(尋·跡·牛) — 쓸 때의 걸음을 스냅샷
  deleted?: boolean; // 지운 댓글 — '삭제된 댓글입니다'로 자리만 남는다
  parentId?: string | null; // 대댓글이면 어느 댓글에 단 것인지
  up?: number; // 좋아요
  down?: number; // 싫어요
  createdAt?: { seconds: number };
};

// ── 글 ──────────────────────────────────────────────────

// 한 번에 보여 주는 글 수
const PAGE = 60;

// ── 마지막으로 본 목록을 적어 둔다 ────────────────────────────
//
// 글이 「지워졌다」고 느끼는 일이 있었다. 실제로는 하나도 안 지워졌고,
// 읽어 오는 길이 한 번 막혔을 뿐이었다. 그런데 화면에는 빈 목록이 떴다 —
// 사람 눈에는 그게 곧 「내 글이 사라졌다」다.
//
// 그래서 성공할 때마다 목록을 서랍에 적어 둔다. 다음에 못 읽어 오면
// 빈 화면 대신 **마지막으로 본 목록**을 내놓는다. 낡은 것을 보여 주는 편이
// 없는 것처럼 보이는 것보다 낫다 — 글은 서버에 그대로 있으니까.
const CACHE_KEY = "hwadu.posts.cache.v1";

function cacheKey(board: Board) {
  return `${CACHE_KEY}.${board}`;
}

function putCache(board: Board, posts: Post[]) {
  try {
    window.localStorage.setItem(cacheKey(board), JSON.stringify(posts.slice(0, 60)));
  } catch {
    /* 서랍이 막혀도 목록은 이미 보여 줬다 */
  }
}

/** 마지막으로 본 목록 — 없으면 빈 배열 */
export function cachedPosts(board: Board = "community"): Post[] {
  try {
    const raw = window.localStorage.getItem(cacheKey(board));
    if (!raw) return [];
    const v = JSON.parse(raw) as unknown;
    return Array.isArray(v) ? (v as Post[]) : [];
  } catch {
    return [];
  }
}

/** 다음 장 — 형: 「게시물이 만 개 쌓이면?」 지우지 않는다. 처음엔 최신 60, 내리면 60씩 더 */
export async function fetchMorePosts(board: Board, afterSeconds: number): Promise<Post[]> {
  const snap = await getDocs(
    query(
      collection(db, "posts"),
      where("board", "==", board),
      orderBy("createdAt", "desc"),
      startAfter(new Timestamp(afterSeconds, 0)),
      limit(PAGE)
    )
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Post);
}

export async function fetchPosts(board: Board = "community"): Promise<Post[]> {
  let posts: Post[];
  try {
    // board는 서버에서 거른다. 한쪽 게시판에 글이 몰려도 다른 쪽이 밀려나지 않는다.
    // ※ Firestore 복합 색인 필요 — posts: board(오름) + createdAt(내림).
    const snap = await getDocs(
      query(
        collection(db, "posts"),
        where("board", "==", board),
        orderBy("createdAt", "desc"),
        limit(PAGE)
      )
    );
    posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Post);
  } catch {
    // 색인이 아직 없으면 예전 방식으로 물러선다 — 글이 하나도 안 보이는 일은 없게.
    return sweepLegacy(board, []);
  }

  // board 필드가 붙기 전의 옛 글은 연지원 소속인데 where로는 잡히지 않는다.
  // 옛 글은 모두 board가 붙은 글보다 오래되었으므로, 목록이 덜 찼을 때만 훑어 합친다.
  // (옛 글에 board: "community"를 채워 넣는 일회성 정리가 끝나면 이 갈래는 지워도 된다)
  if (board === "community" && posts.length < PAGE) {
    const merged = await sweepLegacy(board, posts);
    putCache(board, merged);
    return merged;
  }
  const out = posts.slice(0, PAGE);
  putCache(board, out);
  return out;
}

// 최신 200개를 받아 board로 거른 뒤 이미 받은 글과 합친다 (board 없는 옛 글 포함)
async function sweepLegacy(board: Board, found: Post[]): Promise<Post[]> {
  const snap = await getDocs(
    query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(200))
  );
  const posts = [...found];
  const seen = new Set(posts.map((p) => p.id));
  for (const d of snap.docs) {
    const p = { id: d.id, ...d.data() } as Post;
    if ((p.board ?? "community") === board && !seen.has(p.id)) posts.push(p);
  }
  posts.sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0));
  const out = posts.slice(0, PAGE);
  putCache(board, out);
  return out;
}

export async function createPost(title: string, body: string, board: Board = "community", extra: { photo?: string | null } = {}) {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  return addDoc(collection(db, "posts"), {
    title,
    body,
    authorName: anonName(), // 익명 — 쓸 때마다 무작위 낱말 이름
    authorUid: u.uid,
    hapjang: 0,
    commentCount: 0,
    board,
    ...(extra.photo ? { photo: extra.photo } : {}),
    createdAt: serverTimestamp(),
  });
}

/** 내 글을 아주 지운다(사진까지) — 배웅처럼 사진이 실린 글은 자리만 남기는 deletePost 로는 사진이 남는다 */
export async function removePost(id: string) {
  await deleteDoc(doc(db, "posts", id));
}

export async function bowToPost(id: string) {
  await updateDoc(doc(db, "posts", id), { hapjang: increment(1) });
}

// 조회 — 글을 열 때 한 번 올린다 (같은 세션의 재열람은 화면이 거른다)
export async function viewPost(id: string) {
  await updateDoc(doc(db, "posts", id), { views: increment(1) });
}

// ── 모임 — 절에 함께 가는 약속 (board: "gathering" 재활용) ─────────
// 오픈채팅 링크는 카카오 오픈챗 주소만 받는다 — 아무 링크나 실리지 않게.
export function isOpenChatUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === "https:" && u.hostname === "open.kakao.com";
  } catch {
    return false;
  }
}

// 인연 글감 다듬기 — 만들기·고치기가 같은 잣대를 쓴다.
// 제목·본문 필수 — 절·날짜·시간은 선택. 글에 링크는 싣지 않는다.
function refineGathering(input: {
  title: string;
  body: string;
  templeName?: string;
  meetDate?: string; // "YYYY-MM-DD" (선택)
  meetTime?: string; // "HH:MM" (선택)
  capacity?: number;
  meetPlace?: string;
}) {
  const title = input.title.trim().slice(0, 60);
  const body = input.body.trim().slice(0, 1000);
  if (!title || !body) throw new Error("제목과 내용을 적어 주십시오");
  if (/https?:\/\/|open\.kakao/i.test(title) || /https?:\/\/|open\.kakao/i.test(body))
    throw new Error("글에는 링크를 실을 수 없습니다");
  const templeName = input.templeName?.trim().slice(0, 30) ?? "";
  const meetDate = input.meetDate?.trim() ?? "";
  if (meetDate && !/^\d{4}-\d{2}-\d{2}$/.test(meetDate))
    throw new Error("날짜가 올바르지 않습니다");
  const meetTime = input.meetTime?.trim() ?? "";
  if (meetTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(meetTime))
    throw new Error("시간이 올바르지 않습니다");
  const capacity = Number.isInteger(input.capacity) && input.capacity! >= 2 && input.capacity! <= 30 ? input.capacity! : null;
  const meetPlace = input.meetPlace?.trim().slice(0, 60) ?? "";
  if (/https?:\/\/|open\.kakao/i.test(meetPlace)) throw new Error("글에는 링크를 실을 수 없습니다");
  return {
    title,
    body,
    templeName: templeName || null,
    meetDate: meetDate || null,
    meetTime: meetTime || null,
    capacity,
    meetPlace: meetPlace || null,
  };
}

// 인연 글을 올린다 — 제목·내용 필수, 절·날짜·시간은 선택.
// 자격(로그인 + 1회향)은 화면이 먼저 거른다 — 여기서는 형식만 지킨다.
export async function createGathering(input: {
  title: string;
  body: string;
  templeName?: string;
  meetDate?: string;
  meetTime?: string;
  capacity?: number;
  meetPlace?: string;
  category?: GatheringCategory;
}) {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  const g = refineGathering(input);
  // 「글에 내 사진」을 켠 사람이면 글에 표를 단다(사진은 서버가 확인해 보여 준다)
  let avatar = false;
  try { avatar = !!(await 내프로필())?.avatarOn; } catch { /* 없으면 문양 */ }
  const 새글 = await addDoc(collection(db, "posts"), {
    avatar,
    title: g.title,
    body: g.body,
    authorName: anonName(),
    authorUid: u.uid,
    gender: loadStore().gender ?? null, // 음양 문양 — 프로필처럼 걸린다
    rankHanja: rankHanjaFor(loadStore().history.length, u) ?? null,
    category: input.category ?? "together",
    hapjang: 0,
    commentCount: 0,
    board: "gathering" as Board,
    templeName: g.templeName,
    meetDate: g.meetDate,
    meetTime: g.meetTime,
    capacity: g.capacity,
    meetPlace: g.meetPlace,
    createdAt: serverTimestamp(),
  });
  // 키워드 건 사람들에게 — 형: 「진관사 걸어 두면 누가 진관사 쓰면 알림」
  알림울리기({ kind: "post", postId: 새글.id });
  return 새글;
}

// 인연 글을 고친다 — 작성자(또는 뒷방)만. 권한의 최종 잣대는 Firestore 규칙.
export async function updateGathering(
  id: string,
  input: {
    title: string;
    body: string;
    templeName?: string;
    meetDate?: string;
    meetTime?: string;
    capacity?: number;
    meetPlace?: string;
    category?: GatheringCategory;
  }
) {
  const g = refineGathering(input);
  await updateDoc(doc(db, "posts", id), {
    title: g.title,
    category: input.category ?? "together",
    body: g.body,
    templeName: g.templeName,
    meetDate: g.meetDate,
    meetTime: g.meetTime,
    capacity: g.capacity,
    meetPlace: g.meetPlace,
    // 문양이 없던 옛 글도 고쳐 저장하면 지금 고른 음양이 붙는다
    gender: loadStore().gender ?? null,
    rankHanja: rankHanjaFor(loadStore().history.length, auth.currentUser) ?? null,
  });
}

// ── 좋아요(합장) — 계정당 한 번 ─────────────────────────────
// posts/{id}/likes/{uid} 문서 하나가 '눌렀음'의 증거다.

export async function fetchMyLike(postId: string): Promise<boolean> {
  const u = auth.currentUser;
  if (!u) return false;
  try {
    const snap = await getDoc(doc(db, "posts", postId, "likes", u.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// 합장을 올린다 — 이미 눌렀으면 false (셈은 하나만 오른다)
export async function likePost(postId: string): Promise<boolean> {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  const ref = doc(db, "posts", postId, "likes", u.uid);
  const snap = await getDoc(ref);
  if (snap.exists()) return false;
  await setDoc(ref, { createdAt: serverTimestamp() });
  await updateDoc(doc(db, "posts", postId), { hapjang: increment(1) });
  알림울리기({ kind: "like", postId }); // 인연판 호감 알림
  return true;
}

// 합장을 거둔다 — 다시 누르면 원래대로 (토글)
export async function unlikePost(postId: string): Promise<boolean> {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  const ref = doc(db, "posts", postId, "likes", u.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return false;
  await deleteDoc(ref);
  await updateDoc(doc(db, "posts", postId), { hapjang: increment(-1) });
  return true;
}

// 연등을 단다 — 연꽃 차감(dm.ts spendLotus)은 부르는 쪽의 몫.
// 작성자만 달 수 있다 — 권한의 최종 잣대는 Firestore 규칙.
export async function lightLantern(id: string) {
  await updateDoc(doc(db, "posts", id), { lantern: true });
}

// 글을 내린다 — 지우지 않고 '삭제된 글입니다'로 자리만 남긴다.
// 댓글은 그대로 살아 있다 (대화의 흔적은 지워지지 않는다).
export async function deletePost(id: string) {
  await updateDoc(doc(db, "posts", id), {
    deleted: true,
    title: "삭제된 글입니다",
    body: "작성자가 내린 글입니다.",
    templeName: null,
    meetDate: null,
    meetTime: null,
    gender: null,
    rankHanja: null,
    // 내린 글에 오픈채팅 주소·만날 곳이 남아 공개로 읽혔다(12-23 점검)
    openChatUrl: null,
    meetPlace: null,
    capacity: null,
  });
}

// ── 댓글 ────────────────────────────────────────────────

export async function fetchComments(postId: string): Promise<Comment[]> {
  const snap = await getDocs(
    query(collection(db, "posts", postId, "comments"), orderBy("createdAt", "asc"))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Comment);
}

// 한 글 안에서는 한 사람 = 한 이름.
// 글쓴이면 글의 이름을, 이미 댓을 달았으면 그 첫 이름을 그대로 잇는다 —
// 글이 다르면 매번 새 무작위 이름 (글마다 새 옷, 글 안에서는 한 얼굴).
async function nameInPost(postId: string, uid: string): Promise<string | null> {
  try {
    const post = await getDoc(doc(db, "posts", postId));
    if (post.exists() && post.data().authorUid === uid) {
      const n = post.data().authorName;
      if (typeof n === "string" && n) return n;
    }
    const prev = await getDocs(
      query(
        collection(db, "posts", postId, "comments"),
        where("authorUid", "==", uid),
        limit(1)
      )
    );
    const d = prev.docs[0];
    const n = d?.data().authorName;
    return typeof n === "string" && n ? n : null;
  } catch {
    return null; // 못 찾으면 새로 뽑는다
  }
}

export async function addComment(
  postId: string,
  body: string,
  parentId?: string
) {
  const u = auth.currentUser;
  if (!u) throw new Error("로그인이 필요합니다");
  const kept = await nameInPost(postId, u.uid);
  const 새댓글 = await addDoc(collection(db, "posts", postId, "comments"), {
    body,
    authorName: kept ?? anonName(), // 이 글에서 처음이면 무작위 새 이름
    authorUid: u.uid,
    gender: loadStore().gender ?? null, // 음양 문양
    rankHanja: rankHanjaFor(loadStore().history.length, u) ?? null,
    parentId: parentId ?? null,
    up: 0,
    down: 0,
    createdAt: serverTimestamp(),
  });
  await updateDoc(doc(db, "posts", postId), { commentCount: increment(1) });
  void pingPush({ kind: "comment", postId }); // 글쓴이에게 알림
  알림울리기({ kind: "comment", postId, commentId: 새댓글.id }); // 인연판 활동 알림
}

// 댓글 좋아요/싫어요 — 오르내림을 함께 받는다 (좋아요↔싫어요 갈아타기,
// 다시 누르면 거두기). 계정당 하나의 손길은 화면이 지킨다.
export async function voteComment(
  postId: string,
  commentId: string,
  deltas: { up?: number; down?: number }
) {
  const patch: Record<string, unknown> = {};
  if (deltas.up) patch.up = increment(deltas.up);
  if (deltas.down) patch.down = increment(deltas.down);
  if (Object.keys(patch).length === 0) return;
  await updateDoc(doc(db, "posts", postId, "comments", commentId), patch);
}

// 댓글을 지운다 — '삭제된 댓글입니다'로 자리만 남긴다 (답글은 그대로).
// 셈(commentCount)은 자리가 남으므로 줄이지 않는다.
export async function deleteComment(postId: string, commentId: string) {
  await updateDoc(doc(db, "posts", postId, "comments", commentId), {
    deleted: true,
    body: "삭제된 댓글입니다",
  });
}

// ── 다른 수행자들의 답 (동의를 받아 공유된 회향) ──────────────────────
// 화두별로, 동의한 이들의 답만 모은다. 익명(낱말 이름)으로만 남는다.

export type SharedAnswer = {
  id: string;
  hwaduId: string;
  answer: string;
  authorName: string;
  uid?: string | null; // 나눈 이 (로그인 전이면 null) — 승인 알림의 수신인
  status?: "pending" | "approved" | "rejected";
  createdAt?: { seconds: number };
};

// 회향한 답을 나눔에 부친다 (동의 시에만 호출).
// 곧바로 남에게 보이지 않는다 — 뒷방에서 한 번 걸러진 뒤에야 열린다.
export async function shareAnswer(hwaduId: string, answer: string) {
  const trimmed = answer.trim();
  if (!trimmed) return;
  await addDoc(collection(db, "shared-answers"), {
    hwaduId,
    answer: trimmed.slice(0, 500),
    authorName: anonName(), // 익명 — 낱말 이름
    authorUid: auth.currentUser?.uid ?? null,
    uid: auth.currentUser?.uid ?? null, // 승인 알림의 수신인
    status: "pending", // 검수 대기
    createdAt: serverTimestamp(),
  });
}

// 이 화두에 다른 수행자들이 남긴 답 — 검수를 통과한 것만
export async function fetchSharedAnswers(
  hwaduId: string
): Promise<SharedAnswer[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, "shared-answers"),
        where("hwaduId", "==", hwaduId),
        where("status", "==", "approved"),
        orderBy("createdAt", "desc"),
        limit(12)
      )
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SharedAnswer);
  } catch {
    return [];
  }
}

// ── 뒷방 전용 — 나눔에 부쳐진 답의 검수 ──────────────────────────

export async function fetchAllSharedAnswers(): Promise<SharedAnswer[]> {
  const snap = await getDocs(
    query(collection(db, "shared-answers"), orderBy("createdAt", "desc"), limit(200))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as SharedAnswer);
}

export async function approveSharedAnswer(id: string) {
  await updateDoc(doc(db, "shared-answers", id), { status: "approved" });
}

// 거절이 곧 숨김이다 — 목록에서 빠지되 문서는 남아, 되살릴 수 있다
export async function rejectSharedAnswer(id: string) {
  await updateDoc(doc(db, "shared-answers", id), { status: "rejected" });
}

// 숨긴(거절한) 답을 대기로 되살린다 — 다시 검수대에 오른다
export async function restoreSharedAnswer(id: string) {
  await updateDoc(doc(db, "shared-answers", id), { status: "pending" });
}

// 답의 오탈자 손질 — 글만 고쳐 쓴다 (작성자·상태는 그대로)
export async function updateSharedAnswer(id: string, answer: string) {
  const trimmed = answer.trim().slice(0, 500);
  if (!trimmed) return;
  await updateDoc(doc(db, "shared-answers", id), { answer: trimmed });
}

// 영구 삭제 — 숨김(거절) 목록에서 한 번 더 지울 때만 부른다
export async function deleteSharedAnswer(id: string) {
  await deleteDoc(doc(db, "shared-answers", id));
}

// 내가 나눔에 부쳐 승인된 회향의 수
export async function fetchMyApprovedAnswerCount(uid: string): Promise<number> {
  try {
    const snap = await getDocs(
      query(collection(db, "shared-answers"), where("uid", "==", uid))
    );
    return snap.docs.filter((d) => d.data().status === "approved").length;
  } catch {
    return 0;
  }
}

/** 글 끌어올리기 — 🪷3, 하루 맨 위. 글쓴이만(서버가 본다) */
export async function bumpPost(postId: string): Promise<number | "need-lotus" | null> {
  const u = auth.currentUser;
  if (!u) return null;
  const r = await fetch("/api/post-bump", {
    method: "POST",
    headers: { authorization: `Bearer ${await u.getIdToken()}`, "content-type": "application/json" },
    body: JSON.stringify({ post: postId }),
  }).catch(() => null);
  if (!r) return null;
  if (r.status === 402) return "need-lotus";
  const j = (await r.json().catch(() => null)) as { bumpUntil?: number } | null;
  return r.ok && j?.bumpUntil ? j.bumpUntil : null;
}

