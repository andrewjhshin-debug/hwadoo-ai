"use client";

import { useEffect, useState, type ReactNode } from "react";

/** 설치 앱(플레이)에서는 숨긴다 — 앱 밖 결제·송금 길은 플레이 결제 정책에 걸린다 */
export function useNativeApp() {
  const [native, setNative] = useState(false);
  useEffect(() => {
    setNative(!!(globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
  }, []);
  return native;
}

export default function WebOnly({ children, app = null }: { children: ReactNode; app?: ReactNode }) {
  return useNativeApp() ? <>{app}</> : <>{children}</>;
}
