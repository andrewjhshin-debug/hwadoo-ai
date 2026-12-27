// 회원 번호 모양 — **여기 한 곳에만 적는다.**
// 구글은 글자·숫자 28자, 카카오·네이버는 「kakao:123」「naver:Ab_c-1」. 화면·API 마다 구글 모양만 적어 두어
// 카카오·네이버 회원이 호감·쪽지방·사진·공양 응원에서 통째로 막혔다(12-27).
const U = "(?:(?:kakao|naver):)?[A-Za-z0-9_-]{6,128}";
export const UID = new RegExp(`^${U}$`);
/** 짝 열쇠 — 두 회원 번호를 _ 로 이은 것 */
export const PAIR = new RegExp(`^${U}_${U}$`);
/** 회원 번호가 섞여 들어가는 문서 이름(공양 = {uid}_{표}) */
export const DOC_ID = /^[A-Za-z0-9_:-]{4,220}$/;
/** 카카오·네이버로 들어온 회원 — 메일이 없으니 email_verified 로 거르지 않는다(번호는 우리 서버만 만든다) */
export const isSocialUid = (uid: string) => /^(?:kakao|naver):/.test(uid);
