"use client";

// ─────────────────────────────────────────────────────────────
// 내가 던지는 화두 — 그대가 세상에 던지는 물음.
// 던지면 서버(thrown 서랍)로 날아가고, 관리자의 검토를 거쳐
// 모든 사용자의 랜덤 풀에 합류한다.
// ─────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  loadMyThrown,
  submitThrown,
  THROWN_KEY,
  type MyThrown,
} from "@/lib/thrown";

export default function MyHwaduPage() {
  const [question, setQuestion] = useState("");
  const [thrown, setThrown] = useState<MyThrown[] | null>(null);
  const [justThrown, setJustThrown] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    setThrown(loadMyThrown());
  }, []);

  const toss = async () => {
    const q = question.trim();
    if (!q || sending) return;
    setSending(true);
    setError(false);
    try {
      const id = await submitThrown(q); // 서버로 — 문서 id를 받아 둔다
      const next = [
        { question: q, thrownAt: Date.now(), id },
        ...(thrown ?? []),
      ];
      window.localStorage.setItem(THROWN_KEY, JSON.stringify(next));
      setThrown(next);
      setQuestion("");
      setJustThrown(true);
    } catch {
      setError(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pro-page">
      <h1 className="pro-title"><Link href="/" aria-label="뒤로">‹</Link>화두 던지기</h1>

      {justThrown ? (
        <div className="pro-empty">
          <p>물음이 시위를 떠났습니다.</p>
          <button onClick={() => setJustThrown(false)} className="pro-btn mt-5" data-look="line">하나 더 던지기</button>
        </div>
      ) : (
        <>
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={5}
            aria-label="여기에 물음을 적어 주세요"
            placeholder="예 — 나는 지금 무엇을 두려워하는가."
            className="mt-2 w-full resize-none rounded-[14px] border border-[#e4ddd2] bg-white p-4 text-[15px] leading-7 text-[#17140f] outline-none placeholder:text-[#a8a097] focus:border-[#1c1a17]"
          />
          {/* 살펴본 뒤 나간다는 건 안내가 아니라 고지 — 남긴다 */}
          <p className="pro-note" data-bad={error || undefined}>
            {error ? "던지지 못했습니다. 잠시 후 다시 눌러 주세요." : "살펴본 뒤, 누군가의 오늘 화두로 나갑니다."}
          </p>
          <button onClick={toss} disabled={!question.trim() || sending} className="pro-btn mt-5">
            {sending ? "던지는 중…" : "화두 던지기"}
          </button>
        </>
      )}

      {thrown && thrown.length > 0 && (
        <>
          <p className="pro-sec">던진 물음</p>
          <div className="pro-rows">
            {thrown.map((t) => (
              <div key={t.thrownAt} className="pro-row">
                <span className="min-w-0 flex-1 break-keep">{t.question}</span>
                <button
                  onClick={() => {
                    const next = thrown.filter((x) => x.thrownAt !== t.thrownAt);
                    window.localStorage.setItem(THROWN_KEY, JSON.stringify(next));
                    setThrown(next);
                  }}
                  aria-label="이 목록에서 지우기"
                  className="shrink-0 text-[13px] text-[#a8a097]"
                >
                  지우기
                </button>
              </div>
            ))}
          </div>
          <p className="pro-note">여기서 지워도 이미 던진 물음은 돌아오지 않습니다.</p>
        </>
      )}
    </div>
  );
}
