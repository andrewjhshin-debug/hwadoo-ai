// ─────────────────────────────────────────────────────────────
// Firebase 연결 — 프로젝트: hwadu (hwadu-9dc7b)
// 이 설정값들은 공개용 주소값이다 (비밀 아님). 실제 보안은
// Firestore 규칙(내 데이터는 나만 읽고 쓴다)이 담당한다.
// ─────────────────────────────────────────────────────────────

import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import { getStorage } from "firebase/storage";
import { PHOTO_BUCKET } from "./storageConfig";

const firebaseConfig = {
  apiKey: "AIzaSyAdNMHbhnjJqyB5i6rhF8SxpouTuqqN4OE",
  // Google OAuth와 Firebase 허용 도메인에 등록한 대표 주소.
  // next.config.ts의 /__/auth 프록시로 로그인 화면도 우리 주소를 쓴다.
  // 네이티브 인증과 기존 팝업 우선 흐름은 sync.ts에서 그대로 유지한다.
  authDomain: "www.hwa-du.com",
  databaseURL:
    "https://hwadu-9dc7b-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "hwadu-9dc7b",
  storageBucket: PHOTO_BUCKET,
  messagingSenderId: "107600530616",
  appId: "1:107600530616:web:e14ae88f504ee14b93f84d",
};

const app = getApps()[0] ?? initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const rtdb = getDatabase(app);
// 인연(도반 찾기)의 사진이 여기 앉는다. 올린 사진은 바로 안 걸리고
// 뒷방이 통과시킨 뒤에야 남에게 보인다 — src/lib/yeon.ts
export const storage = getStorage(app);
