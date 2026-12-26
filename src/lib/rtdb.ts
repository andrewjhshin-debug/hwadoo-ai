// 실시간 DB(접속자 수·법당 좌복) — firebase.ts 에서 떼어 냈다.
// 여기를 정적으로 무는 것은 법당(CandleHall)과 presenceCore 뿐이라 다른 화면 첫 짐에는 안 실린다.
import { getDatabase } from "firebase/database";
import { app } from "./firebase";

export const rtdb = getDatabase(app);
