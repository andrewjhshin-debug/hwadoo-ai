"use client";

// ─────────────────────────────────────────────────────────────
// 인연 — 내 프로필.
//
// 형: 「가입할 때 사진이랑 프로필 넣어야 가입되는 걸로」
//     「수행 지우고 MBTI 랑 / 직업이랑 만나이 거주 / 키 cm 흡연 음주」
//     「성격 : 긍정 상냥 부드러운 등등 많이 / 취향도 골프 와인 드라이브
//      여행 맛집 카페 / 인연을 맺게 되면 어떤 데이트를 하고 싶나요 /
//      평소 가고 싶었던 절이 있나요 / 요즘 어떤 것에 관심이 있으세요」
//     「대부분 버튼 식으로 클릭하면 올라가게 하되 주관식도 가능하게」
//     「심플리시티가 핵심이다. 구구절절 텍스트 많이 넣거나 그러지 마라」
//
// 그래서 이름표는 두세 글자, 설명은 한 줄도 없다. 고르는 것은 전부
// 알약이고, 없는 것은 줄 끝 ＋ 로 직접 적으면 같은 칸에 들어간다.
// 못 채운 것만 맨 위에 알약으로 뜨고, 다 채우면 그 줄이 사라진다.
// ─────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import FaceLive from "@/components/FaceLive";
import { flowEvent } from "@/lib/flow-events";
import HipRoom from "@/components/HipRoom";
import { watchAuth } from "@/lib/sync";
import InyeonNav, { YeonDoor } from "@/components/InyeonNav";
import { loadMe, setName } from "@/lib/me";
import {
  YEON,
  type 인연프로필,
  성격들,
  취향들,
  관심들,
  데이트들,
  MBTI들,
  흡연들,
  음주들,
  지역들,
  나이,
  들어올수있나,
  모자란것,
  채비됐나,
  본인확인_켬,
  사진빼기,
  사진올리기,
  인증도전받기,
  인증사진올리기,
  type 인증도전,
  프로필저장,
  내프로필,
  물음들,
  물음최소,
  절물음,
  답최소,
  답한수,
} from "@/lib/yeon";

/** 사진은 다섯 장까지 — 형: 「한 5개 정도만 서버에 저장되도록 일단」
    더 받아도 고르는 일이 일이 되고, 저장소 값도 사람 수만큼 곱해진다 */
const 사진칸 = 5;

export default function MyInyeonProfile() {
  const [me, setMe] = useState<인연프로필 | null>(null);
  const [있나, 있나잡기] = useState<boolean | null>(null);
  // 첫 읽기가 끝났나 — 판을 한 번 새로 세우는 잣대. me 로 가르면 프로필 없는 새 사람은
  // 첫 저장 순간(null→값) 판이 통째로 다시 서서 쓰던 칸이 날아간다
  const [읽힘, 읽힘잡기] = useState(false);
  const [올리는중, 올리는중잡기] = useState(false);
  const 사진잠금 = useRef(false);
  const [사진진행, 사진진행잡기] = useState("");
  const [실패사진, 실패사진잡기] = useState<{ file: File; error: string }[]>([]);
  const 사진계정 = useRef<string | null>(null);
  const [탈, 탈잡기] = useState("");
  const 파일 = useRef<HTMLInputElement | null>(null);
  const [인증, 인증잡기] = useState<인증도전 | null>(null);
  /** 얼굴 인증 판이 떠 있나 */
  const [얼굴판, 얼굴판잡기] = useState(false);
  const [법명, 법명잡기] = useState("");
  const [이름말, 이름말잡기] = useState(false);
  const [이름탈, 이름탈잡기] = useState("");
  const [저장중, 저장중잡기] = useState(false);
  const [저장됨, 저장됨잡기] = useState(false);
  const router = useRouter();
  /** 법명은 스스로 **한 번만** 고친다 — 그 뒤로는 뒷방을 거친다 */
  const 이름잠김 = !!me?.nameChanged;
  /** 칸에 적히는 글자 — 누르기 전까지는 장부에 안 적는다 */
  const [이름초, 이름초잡기] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const n = loadMe()?.name ?? "";
      법명잡기(n);
      이름초잡기(n);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  /** 법명이 인연 프로필에 없으면 한 번 적어 준다.
      법명은 브라우저 장부(me.ts)에 있고 인연 카드는 프로필의 name 을
      읽는다. 둘을 이어 주는 코드가 없어서, 법명을 고친 적 없는 사람은
      남에게 **「이름 없는 이」**로 떴다. */
  const 법명맞추기 = useCallback(async (p: 인연프로필 | null) => {
    const 내이름 = loadMe()?.name?.trim();
    if (!p || !내이름 || p.name === 내이름) return;
    try {
      await 프로필저장({ name: 내이름 });
    } catch {
      /* 못 적어도 판은 돈다 */
    }
  }, []);

  const 다시읽기 = useCallback(async () => {
    const owner = 사진계정.current;
    // **반드시 잡는다.** 규칙이 막거나 그물이 끊기면 여기서 던져지는데,
    // 부르는 쪽이 `void 다시읽기()` 라 아무도 안 받는다 — 삼켜지지 않은
    // 넘어짐이 되어 판 밖으로 나간다.
    try {
      const p = await 내프로필();
      if (사진계정.current !== owner) return;
      setMe(p);
      읽힘잡기(true);
      if (p?.photos?.length && p.photos.every(photo => !photo.url)) {
        탈잡기(prior => prior || "등록된 사진의 미리보기를 불러오지 못했어요. 새로고침 후에도 같으면 문의해 주세요.");
      }
      if (p?.name) 법명잡기(p.name);
      else void 법명맞추기(p);
    } catch (e) {
      if (사진계정.current !== owner) return;
      읽힘잡기(true);
      탈잡기(e instanceof Error ? e.message : "프로필을 읽지 못했습니다");
    }
  }, []);

  useEffect(() => {
    return watchAuth((u) => {
      if (사진계정.current !== (u?.uid ?? null)) {
        실패사진잡기([]);
        setMe(null);
        읽힘잡기(false);
      }
      사진계정.current = u?.uid ?? null;
      있나잡기(!!u);
      if (u) void 다시읽기();
    });
  }, [다시읽기]);

  const 고치기 = async (part: Partial<인연프로필>) => {
    탈잡기("");
    const 다음 = { ...(me ?? ({} as 인연프로필)), ...part };
    setMe(다음);
    try {
      // ── 다 채우면 **저절로 선다** ────────────────────────
      // 형: 「인연 받기를 눌러야 활동이 된다 — 어쩌라고?」
      //
      // 맞는 말이다. 다 채운 사람에게 단추 하나를 더 누르게 할 까닭이
      // 없다. 안 누르면 아무에게도 안 보이는데, 안 보인다는 것도 안
      // 알려 준다 — 문턱이 아니라 **함정**이었다.
      // 채워지는 그 순간 판에 선다. 쉬고 싶으면 아래에서 내리면 된다.
      const 설수있나 = 채비됐나(다음);
      const 심사중 = 모자란것(다음).length === 0 && !설수있나 && 다음.state !== "쉼";
      const 처음서나 = 설수있나 && 다음.state !== "활동" && 다음.state !== "쉼";
      await 프로필저장(처음서나 ? { ...part, state: "활동" } : 심사중 ? { ...part, state: "심사중" } : part);
      if (처음서나) {
        setMe({ ...다음, state: "활동" });
        // 방금 섰다는 것은 말해 준다 — 조용히 서면 선 줄을 모른다
        탈잡기("");
      }
      return true;
    } catch (e) {
      탈잡기(e instanceof Error ? e.message : "저장하지 못했습니다");
      return false;
    }
  };

  /** 법명 고치기 — 브라우저 장부와 인연 프로필 둘 다 */
  const 이름고치기 = async (raw: string) => {
    const 새 = raw.trim();
    이름탈잡기("");
    if (!새 || 새 === 법명) return;
    const bad = setName(새);
    if (bad) {
      이름탈잡기(bad);
      return;
    }
    법명잡기(새);
    이름초잡기(새);
    await 고치기({ name: 새, nameChanged: true });
    이름말잡기(true);
  };

  /** 저장 — 다 찼으면 판에도 세운다 */
  // 형: 「저장했습니다 말고 실제 저장 페이지랑 보여지는 페이지랑 구분지어」
  // — 저장이 되면 그 자리에 머물지 않고 **남이 보는 내 장**으로 간다
  const 저장하기 = async () => {
    if (저장중) return;
    저장중잡기(true);
    저장됨잡기(false);
    try {
      if (await 고치기({})) { flowEvent("profile_saved"); 저장됨잡기(true); router.push("/gathering/me/view"); }
    } finally {
      저장중잡기(false);
    }
  };

  const [크게, 크게잡기] = useState(false);
  /** 지금 앞에 선 장 */
  const [장, 장잡기] = useState(0);
  /** 옆으로 미는 손가락이 내려앉은 자리 */
  const 민다 = useRef<number | null>(null);
  const 장수 = me?.photos?.length ?? 0;

  const 사진고르기 = async (fs: FileList | File[] | null) => {
    if (!fs?.length || 사진잠금.current) return;
    사진잠금.current = true;
    탈잡기("");
    올리는중잡기(true);
    const owner = 사진계정.current;
    const failed = 실패사진.filter(x => !Array.from(fs).includes(x.file));
    try {
      const 이미 = me?.photos ?? [];
      const 받을 = Array.from(fs).slice(0, Math.max(0, 사진칸 - 이미.length));
      for (const file of Array.from(fs).slice(받을.length)) failed.push({ file, error: "사진 다섯 장이 찼어요. 기존 사진을 지운 뒤 다시 시도해 주세요" });
      for (const [index, f] of 받을.entries()) {
        if (사진계정.current !== owner) break;
        사진진행잡기(`${index + 1}/${받을.length}장 · 사진 준비 중`);
        try {
          await 사진올리기(f, percent => 사진진행잡기(`${index + 1}/${받을.length}장 · ${percent === 100 ? "등록 확인 중" : `${percent}%`}`));
          flowEvent("photo_registered");
        } catch (e) {
          flowEvent("photo_failed");
          failed.push({ file: f, error: e instanceof Error ? e.message : "등록하지 못했어요" });
        }
        // **한 장 굽고 한 번 쉰다.**
        // 잇달아 구우면 앞엣것이 아직 안 치워졌는데 다음 것을 편다 —
        // 폰에서 판 그리는 일꾼이 거기서 죽는다(형이 본 그 창).
        // 한 박자 비워 주면 브라우저가 그 사이에 치운다.
        await new Promise((r) => setTimeout(r, 120));
      }
      // 심사 줄에는 사진올리기()가 서버를 통해 직접 적는다. 여기서 배열을
      // 다시 쓰면 브라우저가 승인 상태를 바꿀 수 있는 문이 도로 열린다.
      // 목록 갱신은 finally에서 성공·부분 실패 모두 한 번만 한다.
    } catch (e) {
      탈잡기(e instanceof Error ? e.message : "사진을 올리지 못했어요. 다시 시도해 주세요.");
    } finally {
      // Earlier successful photos must appear even if a later file failed.
      await 다시읽기();
      if (사진계정.current === owner) 실패사진잡기(failed);
      사진잠금.current = false;
      사진진행잡기("");
      올리는중잡기(false);
      if (파일.current) 파일.current.value = "";
    }
  };

  const 인증시작 = async () => {
    try { 인증잡기(await 인증도전받기()); } catch (e) { 탈잡기(e instanceof Error ? e.message : "인증을 시작하지 못했습니다"); }
  };
  const 얼굴찍힘 = async (file: File) => {
    얼굴판잡기(false);
    await 인증사진고르기(null, file);
  };
  const 인증사진고르기 = async (fs: FileList | null, 바로?: File) => {
    const file = 바로 ?? fs?.[0];
    if (!file || !인증 || 사진잠금.current) return;
    사진잠금.current = true;
    사진진행잡기("인증 사진 준비 중");
    올리는중잡기(true);
    try { await 인증사진올리기(file, 인증, percent => 사진진행잡기(`인증 사진 · ${percent === 100 ? "등록 확인 중" : `${percent}%`}`)); 인증잡기(null); await 다시읽기(); }
    catch (e) { 탈잡기(e instanceof Error ? e.message : "인증 사진을 올리지 못했습니다"); }
    finally { 사진잠금.current = false; 사진진행잡기(""); 올리는중잡기(false); }
  };

  if (있나 !== false && !읽힘) return <HipRoom here="/gathering/me" lanes={false} rail="/gathering"><p role="status" className="p-6 text-center text-sm text-hanji-faint">불러오는 중…</p></HipRoom>;
  if (있나 === false)
    return (
      <HipRoom here="/gathering/me" lanes={false} rail="/gathering">
        <div className="hip-yeon">
          <InyeonNav />
          <YeonDoor />
        </div>
      </HipRoom>
    );

  const 빠진 = 모자란것(me);
  const 올해 = new Date().getFullYear();

  return (
    <HipRoom here="/gathering/me" lanes={false} rail="/gathering">
      {/* 형: 「백 번을 눌러도 저장 안 된다」 — 저장은 됐는데 칸들이 프로필을 읽기 **전**에 그려져
          빈 값으로 굳어 있었다(다시 열면 꺼져 보이고, 빈 답칸을 벗어나면 빈 값으로 덮어썼다).
          프로필이 읽힌 순간 한 번 새로 세운다 */}
      <div className="hip-yeon" key={읽힘 ? "loaded" : "empty"}>
        <p className="hip-yeon-head">因緣 · 내 프로필</p>

        {/* 빠진 칸 알약은 걷었다 — 형: 「이딴 말 지우고」 */}

        {/* ── 사진 ── **가운데 한 장.**
            형: 「사진은 가운데 하나만 두고 ＋랑 돋보기 넣어서
                 사진 추가랑 최종본 보기」

            석 장을 나란히 깔았더니 판의 첫 화면이 빈 네모 셋이었다 —
            아직 아무것도 안 올린 사람에게 「셋을 채워야 한다」는 숙제를
            먼저 보여 준 셈이다. 얼굴은 하나면 된다. 나머지는 돋보기
            안에 있다. */}
        <div className="hip-mepic">
          {/* ── 사진은 **겹쳐 쌓인다** ─────────────────────────
              형: 「＋는 사진 늘어나면 겹치면서 옆으로 스르르 넘어가는
                   기능 넣고」 「살짝씩 뒤로 겹치고, 옆으로 넘기면 그
                   사진으로 넘어가도록」

              장수를 뱃지로 적던 것은 걷었다 — 「2」라는 글자는 두 장이
              있다는 **말**이지 두 장이 **보이는** 것이 아니다.
              뒤에 한 뼘씩 물려 세우면 몇 장인지가 눈에 그냥 보이고,
              옆으로 밀면 그 장이 앞으로 온다. */}
          <div
            className="hip-mepic-stage"
            onPointerDown={(e) => { 민다.current = e.clientX; }}
            onPointerMove={(e) => {
              if (민다.current === null) return;
              const dx = e.clientX - 민다.current;
              if (Math.abs(dx) < 44) return;
              민다.current = null;
              if (장수 < 2) return;
              장잡기((v) => (dx < 0 ? (v + 1) % 장수 : (v - 1 + 장수) % 장수));
            }}
            onPointerUp={() => { 민다.current = null; }}
            onPointerCancel={() => { 민다.current = null; }}
          >
            {장수 === 0 && <span data-empty="1" style={{ "--d": 0 } as React.CSSProperties}><i aria-hidden>얼굴</i></span>}
            {(me?.photos ?? []).map((f, i) => {
              // 앞에서부터 셋만 그린다 — 넷째부터는 어차피 안 보인다
              const d = (i - 장 + 장수) % 장수;
              if (d > 2) return null;
              return (
                <span
                  key={f.path}
                  data-state={f.state}
                  data-front={d === 0 ? "1" : undefined}
                  style={{ "--d": d } as React.CSSProperties}
                  onClick={() => { if (d > 0) 장잡기(i); }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.url} alt="" draggable={false} />
                  {d === 0 && <u>{f.state === "ok" ? "승인됨" : f.state === "no" ? "재등록" : "심사 중"}</u>}
                </span>
              );
            })}

            {/* 형: 「＋랑 돋보기는 오른쪽 아래 정도에 그냥 배경 없이」 */}
            <div className="hip-mepic-acts">
              <button
                onClick={() => 파일.current?.click()}
                disabled={올리는중 || 장수 >= 사진칸}
                aria-label="사진 추가"
              >
                {올리는중 ? "…" : "＋"}
              </button>
            </div>
          </div>

          {/* 몇 째 장인가 — 글자 대신 점 */}
          {장수 > 1 && (
            <div className="hip-mepic-dots" aria-hidden>
              {(me?.photos ?? []).map((f, i) => (
                <i key={f.path} data-on={i === 장 ? "1" : undefined} onClick={() => 장잡기(i)} />
              ))}
            </div>
          )}

          {/* 형: 「돋보기 말고 최종본 내 프로필 보기」 — 누르면 남이 보는 카드가 그대로 뜬다 */}
          {/* 「남이 보는 나」 단추는 걷었다 — 형: 「이딴 말 지우고」 */}
          {/* 형: 「대표 사진 프로필사진으로 설정 이런 식으로」 */}
          <label className="hip-yeon-avatar-on">
            <span>대표 사진을 프로필 사진으로</span>
            <input type="checkbox" checked={!!me?.avatarOn} onChange={(e) => void 고치기({ avatarOn: e.target.checked })} />
          </label>

          {사진진행 && <p role="status" aria-live="polite" className="mt-3 text-center text-xs text-hanji-dim">{사진진행}</p>}
          {실패사진.length > 0 && (
            <div className="mt-3 rounded-2xl border border-rose-200 bg-white/60 p-3 text-xs" role="status">
              <p>{실패사진.length}장 등록 실패</p>
              <ul className="mt-2 space-y-1">{실패사진.map(({ file, error }, i) => <li key={i} className="break-words">{file.name} · {error}</li>)}</ul>
              <div className="mt-3 flex justify-center gap-5">
                <button type="button" disabled={올리는중} onClick={() => { flowEvent("photo_retry"); void 사진고르기(실패사진.map(x => x.file)); }}>실패한 사진만 재시도</button>
                <button type="button" disabled={올리는중} onClick={() => 실패사진잡기([])}>닫기</button>
              </div>
            </div>
          )}
          <input
            ref={파일}
            type="file"
            accept="image/*,.heic,.heif"
            multiple
            hidden
            onChange={(e) => 사진고르기(e.target.files)}
          />
          <div className="mt-5 text-center">
            {!인증 ? (
              me?.photoProof?.state === "pending" ? (
                <p className="text-[11px] tracking-[0.08em] text-hanji-faint">인증 사진을 심사 중입니다</p>
              ) : me?.photoProof?.state === "ok" ? (
                <p className="text-[11px] tracking-[0.08em] text-[#a9792a]">즉석 사진 인증 완료</p>
              ) : (
                <button type="button" onClick={인증시작} className="text-[11px] tracking-[0.16em] text-hanji-faint underline underline-offset-4">
                  즉석 사진 인증
                </button>
              )
            ) : (
              <div className="space-y-2 rounded-2xl border border-gold/25 bg-white/45 px-4 py-3 text-[12px] text-hanji-dim">
                <p>지금 카메라에서 <b>{인증.gesture}</b></p>
                <p className="text-[10px] text-hanji-faint">인증 사진은 관리자만 확인하고 30일 뒤 지웁니다.</p>
                {/* 형: 「개인 id 사진 올릴 때 이걸로 증명하게」
                    몸짓만으로는 인쇄한 사진으로도 흉내가 난다. 눈을
                    감았다 뜨는 것은 못 흉내낸다 — 깜박임을 보고 그
                    순간을 찍는다. 갤러리에서 고를 길은 두지 않는다. */}
                <button type="button" onClick={() => 얼굴판잡기(true)} className="font-semibold text-[#1c1a17] underline underline-offset-4">얼굴 인증 시작</button>
              </div>
            )}
          </div>
        </div>

        {얼굴판 && 인증 && (
          <FaceLive
            gesture={인증.gesture}
            onShot={(f) => void 얼굴찍힘(f)}
            onClose={() => 얼굴판잡기(false)}
          />
        )}

        {/* ── 돋보기 — **남이 보는 내 카드** ─────────────────
            형: 「돋보기 눌리면 남이 보는 전체 내 프로필 어떻게 보이는지
                 보여주고」

            여태 여기는 「올린 사진 목록」이었다. 그건 **내가 가진 것**을
            보여 주는 판이지 **남이 보는 것**이 아니다. 인연 판에 서는
            그 카드를 그대로 세운다 — 같은 CSS(.hip-yeon-card)를 쓰므로
            글자 크기 하나까지 진짜와 같다. 손은 안 걸어 둔다(보는 판이다).
            여기서 사진도 뺄 수 있게 한 장씩 ✕ 를 얹는다. */}
        {크게 && (
          <div
            className="hip-yeon-big"
            role="dialog"
            aria-label="남이 보는 내 프로필"
            onClick={() => 크게잡기(false)}
          >
            <div onClick={(e) => e.stopPropagation()}>
              <button className="hip-mepic-x" onClick={() => 크게잡기(false)} aria-label="닫기">✕</button>

              {(() => {
                const 보일사진 = (me?.photos ?? []).filter((f) => f.state !== "no");
                const 태그 = [
                  me?.temple ? { t: me.temple, 절: true } : null,
                  me?.wantTemple ? { t: `${me.wantTemple} ↗`, 절: true } : null,
                  me?.date?.[0] ? { t: me.date[0] } : null,
                  me?.job ? { t: me.job } : null,
                  me?.mbti ? { t: me.mbti } : null,
                  ...(me?.care ?? []).map((x) => ({ t: x })),
                  ...(me?.like ?? []).map((x) => ({ t: x })),
                  me?.tall ? { t: `${me.tall}cm` } : null,
                ].filter(Boolean) as { t: string; 절?: boolean }[];
                const 살 = me?.born ? 나이(me.born, 올해) : 0;
                return (
                  <div className="hip-yeon-card hip-mepic-peek">
                    <div className="hip-yeon-face">
                      {보일사진.length > 1 && (
                        <span className="hip-yeon-ticks" aria-hidden>
                          {보일사진.map((f, i) => (
                            <i key={f.path} data-on={i === (장 % 보일사진.length) ? "1" : undefined} />
                          ))}
                        </span>
                      )}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {보일사진.length ? (
                        <img src={보일사진[장 % 보일사진.length].url} alt="" draggable={false} />
                      ) : (
                        <em />
                      )}
                      <span className="hip-yeon-who">
                        <b>{me?.name || 법명 || "이름 없는 이"}</b>
                        {살 > 0 && <i>{살}</i>}
                        {me?.area && <u>{me.area}</u>}
                      </span>
                    </div>
                    <div className="hip-yeon-tags">
                      {태그.slice(0, 6).map((c, i) => (
                        <span key={`${c.t}${i}`} data-temple={c.절 ? "1" : undefined}>
                          {c.t}
                        </span>
                      ))}
                    </div>
                    {me?.line && <p className="hip-yeon-line">{me.line}</p>}
                  </div>
                );
              })()}

              {/* 남에게는 안 보이는 자리 — 여기서만 사진을 뺀다 */}
              {/* 「올린 사진 N장 · 눌러서 빼기」는 걷었다 — 바로 아래 사진이
                  깔리고 한 장마다 ✕ 가 얹힌다. 보면 아는 것을 글로 적은 줄이었다.
                  형: 「의미 정보가 전달되도록만 하고 나머지 다 지우고」 */}
              <div>
                {(me?.photos ?? []).map((f) => (
                  <span key={f.path} data-state={f.state}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={f.url} alt="" />
                    <button
                      disabled={올리는중}
                      onClick={() => void 사진빼기(f.path).then(() => 다시읽기()).catch(error => 탈잡기(error instanceof Error ? error.message : "사진을 지우지 못했어요."))}
                      aria-label="사진 빼기"
                    >
                      ✕
                    </button>
                    {f.state === "no" && <u>내려감</u>}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {탈 && <p className="hip-yeon-bad">{탈}</p>}

        {/* 법명은 브라우저 장부에 있다. 그리는 첫 판에 바로 읽으면
            서버가 그린 글자와 달라져 리액트가 판을 다시 짠다. 뜬 뒤에 읽는다 */}
        {/* ── 법명 ── 형: 「저기서 아이디도 고칠 수 있게」
            「고치는 거 귀찮으니까 한 번 설정하고, 고치는 건 한 번만
             고쳐진다고 ⓘ 로 표시. 승인 받아야 고쳐진다고 써 주고」

            법명은 남이 나를 부르는 이름이다. 아무 때나 갈리면 어제 쪽지를
            주고받은 사람이 오늘 딴 사람이 된다. **한 번만** 스스로 고치고,
            그 뒤로는 뒷방을 거친다. */}
        {/* 형: 「이거 아이디 고치면 고친다고, 고치기나 승인하기 뭐 이렇게
                 해야지」
            칸에 글자만 바꾸면 **아무 일도 안 일어난 것처럼** 보였다
            (칸을 벗어날 때 조용히 적히고 있었다). 고치는 일은 한 번뿐인
            일이라 더 그렇다 — 누르는 자리를 따로 둔다. */}
        <div className="hip-yeon-name-row">
          <input
            className="hip-yeon-name-in"
            value={이름초}
            disabled={이름잠김}
            maxLength={12}
            aria-label="법명"
            placeholder="법명"
            onChange={(e) => 이름초잡기(e.target.value)}
          />
          {!이름잠김 && 이름초.trim() !== 법명 && 이름초.trim() !== "" && (
            <button
              type="button"
              className="hip-yeon-name-go"
              onClick={() => void 이름고치기(이름초)}
            >
              고치기
            </button>
          )}
          {이름잠김 && (
            <button
              type="button"
              className="hip-yeon-name-go"
              data-ask="1"
              onClick={() => 이름말잡기(true)}
            >
              승인 요청
            </button>
          )}
          <button
            type="button"
            className="hip-yeon-ii"
            aria-label="법명 안내"
            onClick={() => 이름말잡기((v) => !v)}
          >
            i
          </button>
        </div>
        {이름말 && (
          <p className="hip-yeon-name-say">
            {이름잠김
              ? "이미 한 번 고쳤습니다. 더 고치려면 문의로 알려 주세요 — 승인 뒤에 바뀝니다."
              : "법명은 한 번만 고칠 수 있습니다."}
          </p>
        )}
        {이름탈 && <p className="hip-yeon-bad">{이름탈}</p>}

        {/* ── 한 낱말로 끝나는 것들 ── */}
        {/* 성별 칸은 걷었다 — 형: 「나중에 인증할 거니까 이건 없어야지」. 본인 인증에서 받아 적는다 */}

        <div className="hip-yeon-row">
          <b>나이</b>
          <select
            value={me?.born ?? ""}
            onChange={(e) => 고치기({ born: Number(e.target.value) })}
            aria-label="태어난 해"
          >
            {/* 빈 칸은 **말없이** 둔다 — 형: 「고르기 이딴 거 쓰지 말고
                그냥 암말 하지 말고」. 고르라는 말은 화살표가 이미 하고 있다 */}
            <option value=""></option>
            {Array.from({ length: 62 }, (_, i) => 올해 - 19 - i).map((y) => (
              <option key={y} value={y}>
                만 {나이(y, 올해)}세 · {y}년생
              </option>
            ))}
          </select>
        </div>
        {me?.born != null && !들어올수있나(me.born) && (
          <p className="hip-yeon-bad">만 19세 이상만 설 수 있습니다</p>
        )}

        <div className="hip-yeon-row">
          <b>거주</b>
          <select
            value={me?.area ?? ""}
            onChange={(e) => 고치기({ area: e.target.value })}
            aria-label="사는 곳"
          >
            {/* 빈 칸은 **말없이** 둔다 — 형: 「고르기 이딴 거 쓰지 말고
                그냥 암말 하지 말고」. 고르라는 말은 화살표가 이미 하고 있다 */}
            <option value=""></option>
            {지역들.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>

        <div className="hip-yeon-row">
          <b>직업</b>
          <input
            defaultValue={me?.job ?? ""}
            onBlur={(e) => 고치기({ job: e.target.value.trim().slice(0, 20) })}
            maxLength={20}
            aria-label="직업"
          />
        </div>

        <div className="hip-yeon-row">
          <b>키</b>
          <select
            value={me?.tall ?? ""}
            onChange={(e) => 고치기({ tall: Number(e.target.value) })}
            aria-label="키"
          >
            {/* 빈 칸은 **말없이** 둔다 — 형: 「고르기 이딴 거 쓰지 말고
                그냥 암말 하지 말고」. 고르라는 말은 화살표가 이미 하고 있다 */}
            <option value=""></option>
            {Array.from({ length: 61 }, (_, i) => 140 + i).map((c) => (
              <option key={c} value={c}>
                {c} cm
              </option>
            ))}
          </select>
        </div>

        {/* 형: 「한마디 말고 내 소개 이렇게 쓸 수 있도록 하고, 칸 더 넓히고,
            내 소개는 키 바로 밑에」 — 한 줄로는 사람이 안 읽힌다 */}
        <div className="hip-yeon-row hip-yeon-row-wide">
          <b>내 소개</b>
          <textarea
            className="hip-yeon-intro"
            rows={4}
            defaultValue={me?.line ?? ""}
            onBlur={(e) => 고치기({ line: e.target.value.trim().slice(0, 200) })}
            maxLength={200}
            aria-label="내 소개"
          />
        </div>



        {/* ── 물음 — 인터뷰처럼. 셋 이상 써야 판에 선다 ──
            형: 「사람들이 글을 쓰도록 유도하려면 인터뷰나 물음별로 상세히, 써야지만 표출되도록」 */}
        <div className="hip-yeon-qa-edit">
          <p className="hip-yeon-qa-count"><b>{답한수(me)}</b> / {물음최소}</p>
          {물음들.filter((m) => m.id !== 절물음 || me?.religionOk).map((m) => (
            <label key={m.id}>
              <b>Q. {m.q}</b>
              <textarea
                rows={2}
                maxLength={300}
                placeholder={m.hint}
                defaultValue={me?.qa?.[m.id] ?? ""}
                onInput={(e) => { const n = e.currentTarget.value.trim().length; e.currentTarget.dataset.short = n > 0 && n < 답최소 ? "1" : ""; }}
                onBlur={(e) => {
                  const v = e.target.value.trim().slice(0, 300);
                  if ((me?.qa?.[m.id] ?? "") === v) return;
                  고치기({ qa: { ...(me?.qa ?? {}), [m.id]: v } });
                }}
              />
              {/* 형: 「최소 글자 수 둬라」 — 스무 자 넘어야 답으로 센다 */}
              <small className="hip-qa-min">{답최소}자 이상</small>
            </label>
          ))}
        </div>

        <하나 이름="MBTI" 목록={MBTI들} 값={me?.mbti} 고치기={(v) => 고치기({ mbti: v })} />
        <하나 이름="흡연" 목록={흡연들} 값={me?.smoke} 고치기={(v) => 고치기({ smoke: v })} />
        <하나 이름="음주" 목록={음주들} 값={me?.drink} 고치기={(v) => 고치기({ drink: v })} />

        {/* ── MultiSelect 고르는 것들 — 없는 것은 ＋ 로 ── */}
        {/* 형: 「이거 선택은 각각 총 5개까지」 — 스물을 다 고르면 그건
            성격이 아니라 목록이다. 넷 다 다섯까지. */}
        <MultiSelect 이름="성격" 목록={성격들} 값={me?.vibe} 최대={5} 고치기={(v) => 고치기({ vibe: v })} />
        <MultiSelect 이름="취향" 목록={취향들} 값={me?.like} 최대={5} 고치기={(v) => 고치기({ like: v })} />
        <MultiSelect 이름="관심" 목록={관심들} 값={me?.care} 최대={5} 고치기={(v) => 고치기({ care: v })} />
        <MultiSelect 이름="데이트" 목록={데이트들} 값={me?.date} 최대={5} 고치기={(v) => 고치기({ date: v })} />

        {/* ── 절 ── 여기부터는 **따로 동의**를 받는다.
            개인정보보호법 23조가 종교를 민감정보로 묶고, 다른 동의와
            별도로 받으라고 한다. 「다니는 절」은 종교를 그대로 말한다.
            끄면 두 칸이 잠기고, 이미 적은 것도 남에게 안 나간다. */}
        <label className="hip-yeon-agree">
          <input
            type="checkbox"
            checked={!!me?.religionOk}
            onChange={(e) =>
              고치기(
                e.target.checked
                  ? { religionOk: true, religionAt: Date.now() }
                  // **끄면 적어 둔 것도 지운다.**
                  // 「안 보낸다」로만 두었더니 절 이름이 문서에 그대로
                  // 남았다. 동의를 물린 사람의 종교를 계속 갖고 있는 것은
                  // 안 내보내도 **보관**이다 — 법이 말하는 것은 수집·이용·
                  // 보관 전부다. 물리면 그 자리에서 비운다.
                  : { religionOk: false, temple: "", wantTemple: "", ...(me?.qa?.[절물음] ? { qa: { ...me.qa, [절물음]: "" } } : {}) }
              )
            }
          />
          <span>절 이름을 프로필에 씁니다</span>
        </label>
        {/* 고지 접이는 걷었다 — 형: 「무엇을 받나 이딴 말 지우고」.
            법이 요구하는 「알 수 있게 하라」는 개인정보처리방침(/privacy)이
            받는다. 같은 말을 판마다 붙이면 아무도 안 읽는다. */}

        <div className="hip-yeon-row" data-off={!me?.religionOk ? "1" : undefined}>
          <b>다니는 절</b>
          <input
            defaultValue={me?.temple ?? ""}
            disabled={!me?.religionOk}
            onBlur={(e) => 고치기({ temple: e.target.value.trim().slice(0, 30) })}
            maxLength={30}
            aria-label="다니는 절"
          />
        </div>

        <div className="hip-yeon-row" data-off={!me?.religionOk ? "1" : undefined}>
          <b>가고 싶은 절</b>
          <input
            defaultValue={me?.wantTemple ?? ""}
            disabled={!me?.religionOk}
            onBlur={(e) =>
              고치기({ wantTemple: e.target.value.trim().slice(0, 30) })
            }
            maxLength={30}
            aria-label="가고 싶은 절"
          />
        </div>

        {/* 휴대폰 본인확인 — 스위치가 켜졌을 때만 선다(yeon.ts 본인확인_켬).
            업체(포트원 등)가 붙기 전에는 이 줄 자체가 안 뜬다. */}
        {본인확인_켬 && (
          <div className="hip-yeon-row">
            <b>본인확인</b>
            {me?.verified ? (
              <span className="hip-yeon-done">마쳤습니다</span>
            ) : (
              <button
                className="hip-yeon-verify"
                onClick={() => 탈잡기("본인확인 창을 준비 중입니다")}
              >
                휴대폰으로 확인
              </button>
            )}
          </div>
        )}

        <div className="hip-yeon-go">
          {/* 형: 「다 썼는데 왜 저장이 안 되지. 인연 받기 말고 저장으로 고치고」
              칸마다 손을 떼면 이미 저장된다. 그런데 **눌러서 끝내는 자리**가
              없으니 다 쓰고도 끝난 줄을 모른다. 이 단추가 그 자리다 —
              늘 눌리고, 다 찼으면 판에도 세운다. */}
          <button
            data-on={me?.state === "활동" ? "1" : undefined}
            disabled={저장중}
            onClick={저장하기}
          >
            {저장중 ? "저장하는 중" : 저장됨 ? "보러 가는 중" : "저장"}
          </button>
        </div>

        {/* 「남이 보는 나」는 걷었다 — 형: 「남이 보는 나 지우고」 */}
      </div>
    </HipRoom>
  );
}

/** 하나만 고르는 줄 */
function 하나({
  이름,
  목록,
  값,
  고치기,
}: {
  이름: string;
  목록: readonly string[];
  값?: string;
  고치기: (v: string) => void;
}) {
  return (
    <div className="hip-yeon-row hip-yeon-row-wide">
      <b>{이름}</b>
      <span className="hip-chips hip-chips-tight">
        {목록.map((x) => (
          <button
            key={x}
            data-on={값 === x ? "1" : undefined}
            onClick={() => 고치기(값 === x ? "" : x)}
          >
            {x}
          </button>
        ))}
      </span>
    </div>
  );
}

/**
 * MultiSelect 고르는 줄 — 끝의 ＋ 로 직접 적는다.
 *
 * 형: 「대부분 버튼 식으로 클릭하면 올라가게 하되 주관식도 가능하게」
 * 적은 것은 고른 것과 **같은 칸**에 들어간다. 나중에 보는 쪽에서는
 * 무엇이 목록에 있던 것이고 무엇이 손으로 적은 것인지 알 필요가 없다.
 */
function MultiSelect({
  이름,
  목록,
  값,
  최대,
  고치기,
}: {
  이름: string;
  목록: readonly string[];
  값?: string[];
  /** 몇 개까지 고를 수 있나 — 없으면 얼마든지 */
  최대?: number;
  고치기: (v: string[]) => void;
}) {
  const [적는중, 적는중잡기] = useState(false);
  const 글칸 = useRef<HTMLInputElement | null>(null);
  const 고른것 = 값 ?? [];
  const 밖의것 = 고른것.filter((x) => !목록.includes(x));

  const 찼나 = !!최대 && 고른것.length >= 최대;
  /** 팝업에서 적은 것을 담는다 */
  const 담기 = (raw: string) => {
    const v = raw.trim().slice(0, 12);
    적는중잡기(false);
    if (!v || 고른것.includes(v) || 찼나) return;
    고치기([...고른것, v]);
  };
  const 뒤집기 = (x: string) => {
    if (고른것.includes(x)) return 고치기(고른것.filter((y) => y !== x));
    // 차면 **더 안 담는다.** 막는 말을 띄우지 않는다 — 안 눌리는 것이
    // 이미 말이다(형: 「멘트 넣지 말라고 했다」)
    if (찼나) return;
    고치기([...고른것, x]);
  };

  return (
    <div className="hip-yeon-row hip-yeon-row-wide">
      <b>{이름}</b>
      <span className="hip-chips hip-chips-tight" data-full={찼나 ? "1" : undefined}>
        {목록.map((x) => (
          <button
            key={x}
            data-on={고른것.includes(x) ? "1" : undefined}
            disabled={찼나 && !고른것.includes(x)}
            onClick={() => 뒤집기(x)}
          >
            {x}
          </button>
        ))}
        {밖의것.map((x) => (
          <button key={x} data-on="1" onClick={() => 뒤집기(x)}>
            {x}
          </button>
        ))}
        <button
          className="hip-chip-more"
          onClick={() => 적는중잡기(true)}
          disabled={찼나}
          aria-label={`${이름} 직접 적기`}
        >
          ＋
        </button>
      </span>

      {/* ── 직접 적기는 **팝업으로** ──────────────────────────
          형: 「직접 눌리면 팝업으로 쓰도록」
          알약 사이에 글칸을 끼워 넣었더니 줄이 흐트러지고, 폰에서는
          자판이 올라오면서 그 칸이 화면 밖으로 밀렸다. 적는 일은
          적는 자리에서 한다. */}
      {적는중 && (
        <div
          className="hip-write-pop"
          role="dialog"
          aria-label={`${이름} 직접 적기`}
          onClick={() => 적는중잡기(false)}
        >
          <div onClick={(e) => e.stopPropagation()}>
            <p>{이름}</p>
            <input
              autoFocus
              maxLength={12}
              placeholder="직접 적기"
              onKeyDown={(e) => {
                if (e.key === "Enter") 담기((e.target as HTMLInputElement).value);
                if (e.key === "Escape") 적는중잡기(false);
              }}
              ref={글칸}
            />
            <div>
              <button onClick={() => 적는중잡기(false)}>그만</button>
              <button data-go="1" onClick={() => 담기(글칸.current?.value ?? "")}>
                담기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 규칙을 세울 때 쓸 이름 — 화면에서는 안 쓴다
void YEON;
