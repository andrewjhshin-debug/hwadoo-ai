"use client";
// 설정 — 형이 고른 시안 B: 납작한 줄, 값은 오른쪽, 장식 없음.
// 알림(켜고 끄기 + 예불 종 넷) · 기기(소리·진동·포행) · 도움(친구 초대·문의·서비스 소개).
// 앱(WebView)처럼 푸시를 못 받는 기기면 알림 칸을 통째로 걷는다 — 안 울리는 단추를 두지 않는다.
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import HipRoom from "@/components/HipRoom";
import { isSoundMuted, setSoundMuted, SOUND_MUTE_EVENT, isVibeOff, setVibeOff } from "@/lib/soundPreference";
import { wakeSound } from "@/lib/sound";
import { getWalking, subscribeWalking, toggleWalking, WALKING_EMPTY } from "@/lib/walking";
import { canInstall, isInstalledHere, isIOS, isStandalone, onInstallChange, promptInstall } from "@/lib/install";
import { pushState, enablePush, disablePush, updateBells, type PushState } from "@/lib/push";
import { BELLS, loadBellsLocal, saveBellsLocal } from "@/lib/bells";
import { watchAuth } from "@/lib/sync";
import { CONTACT_EMAIL, KAKAO_CHAT } from "@/lib/config";
import { 초대하기 } from "@/components/InviteCatch";
import "./preferences.css";
import BackLink from "@/components/BackLink";

function Switch({ label, sub, on, disabled = false, click }: { label: string; sub?: string; on: boolean; disabled?: boolean; click: () => void }) {
  return (
    <button className="pro-row" type="button" role="switch" aria-checked={on} disabled={disabled} onClick={click}>
      <span>{label}</span>
      {sub && <em>{sub}</em>}
      <i className="preference-toggle" data-on={on} style={sub ? undefined : { marginLeft: "auto" }}><b /></i>
    </button>
  );
}

export default function PreferencesPage() {
  const [sound, setSound] = useState(true), [vibe, setVibe] = useState(true);
  // 아이폰 사파리엔 진동이 없다 — 켜도 아무 일이 없는 스위치는 감춘다(12-25 점검). 서버 그림과 같게 처음엔 보인다
  const [canVibe, setCanVibe] = useState(true);
  const [push, setPush] = useState<PushState | "loading">("loading"), [busy, setBusy] = useState(false), [notice, setNotice] = useState("");
  const [bells, setBells] = useState<string[]>([]);
  const walking = useSyncExternalStore(subscribeWalking, getWalking, () => WALKING_EMPTY);
  const [uid, setUid] = useState<string | null>(null);
  useEffect(() => watchAuth((u) => setUid(u?.uid ?? null)), []);
  useEffect(() => {
    const sync = () => { setSound(!isSoundMuted()); setVibe(!isVibeOff()); setBells(loadBellsLocal()); };
    const refresh = () => { sync(); void pushState().then(setPush).catch(() => setPush("off")); };
    setCanVibe("vibrate" in navigator);
    refresh(); window.addEventListener(SOUND_MUTE_EVENT, sync); window.addEventListener("storage", refresh); window.addEventListener("focus", refresh);
    return () => { window.removeEventListener(SOUND_MUTE_EVENT, sync); window.removeEventListener("storage", refresh); window.removeEventListener("focus", refresh); };
  }, []);
  const notification = async () => {
    if (busy) return;
    setBusy(true); setNotice("");
    try {
      if (push === "on") { await disablePush(); setPush(await pushState()); }
      else {
        const result = await enablePush();
        setPush(await pushState());
        if (result === "denied") setNotice("기기 설정에서 알림을 허용해 주세요.");
        if (result === "error") setNotice("알림 설정을 저장하지 못했어요. 다시 눌러 주세요.");
      }
    } catch { setNotice("알림 설정을 확인하지 못했어요."); }
    finally { setBusy(false); }
  };
  const toggleBell = (id: string) => {
    const next = bells.includes(id) ? bells.filter((b) => b !== id) : [...bells, id];
    setBells(next); saveBellsLocal(next); void updateBells(next);
  };
  // 홈 화면에 추가 — 배너는 한 번만 뜨니 그 뒤의 길은 여기다. 이미 앱이면 줄이 없다
  const [home, setHome] = useState(false), [homeSay, setHomeSay] = useState("");
  useEffect(() => {
    let alive = true;
    const look = () => { if (isStandalone()) setHome(false); else void isInstalledHere().then((y) => { if (alive) setHome(!y); }); };
    look();
    const off = onInstallChange(look);
    return () => { alive = false; off(); };
  }, []);
  const addHome = async () => {
    if (canInstall() && (await promptInstall()) !== "unavailable") return;
    setHomeSay(isIOS() ? "사파리 아래 공유 단추 → 「홈 화면에 추가」" : "크롬 오른쪽 위 ⋮ → 「홈 화면에 추가」");
  };
  const canPush = push !== "loading" && push !== "unsupported";
  // 아이폰 사파리는 홈 화면에 담아야 알림이 생긴다 — 칸이 말없이 사라지면 없는 기능인 줄 안다(12-27)
  const needHome = push === "unsupported" && isIOS() && !isStandalone();

  return <HipRoom here="/settings/preferences" lanes={false} rail="/settings"><main className="pro-page pref">
    <h1 className="pro-title"><BackLink />설정</h1>

    {canPush && <>
      <p className="pro-sec">알림</p>
      <div className="pro-rows">
        <Switch label="알림 받기" on={push === "on"} disabled={busy} click={() => void notification()} />
        {push === "on" && BELLS.map((b) => (
          <Switch key={b.id} label={b.label} sub={b.time} on={bells.includes(b.id)} click={() => toggleBell(b.id)} />
        ))}
      </div>
      {notice && <p role="status" className="pro-note" data-bad>{notice}</p>}
    </>}

    {needHome && <>
      <p className="pro-sec">알림</p>
      <div className="pro-rows"><div className="pro-row"><span>알림 받기</span><em>홈 화면에 추가하면 켤 수 있어요</em></div></div>
    </>}

    <p className="pro-sec">기기</p>
    <div className="pro-rows">
      <Switch label="소리" on={sound} click={() => { setSoundMuted(sound); setSound(!sound); if (!sound) void wakeSound(); }} />
      {canVibe && <Switch label="진동" on={vibe} click={() => { setVibeOff(vibe); setVibe(!vibe); }} />}
      <Switch label="포행 걸음 세기" on={walking.on} disabled={walking.starting} click={toggleWalking} />
      {home && <button className="pro-row" type="button" onClick={() => void addHome()}><span>홈 화면에 추가</span><i aria-hidden style={{ marginLeft: "auto" }}>›</i></button>}
    </div>
    {homeSay && <p role="status" className="pro-note">{homeSay}</p>}

    <p className="pro-sec">도움</p>
    <div className="pro-rows">
      {uid && <button className="pro-row" type="button" onClick={() => void 초대하기(uid)}><span>친구 초대</span><i aria-hidden style={{ marginLeft: "auto" }}>›</i></button>}
      <a className="pro-row" href={KAKAO_CHAT} target="_blank" rel="noopener noreferrer"><span>카톡 문의</span><i aria-hidden style={{ marginLeft: "auto" }}>›</i></a>
      <a className="pro-row" href={`mailto:${CONTACT_EMAIL}`}><span>메일 문의</span><em>{CONTACT_EMAIL}</em><i aria-hidden>›</i></a>
      <Link className="pro-row" href="/about"><span>서비스 소개</span><i aria-hidden style={{ marginLeft: "auto" }}>›</i></Link>
    </div>
  </main></HipRoom>;
}
