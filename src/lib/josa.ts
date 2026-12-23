/** 이름 끝 받침에 따라 조사를 고른다 — 「보련화을」「지혜이」가 나왔다(12-23 2차 점검) */
export function 받침(s: string): boolean {
  const c = s.charCodeAt(s.length - 1) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 !== 0;
}
export const 을를 = (s: string) => s + (받침(s) ? "을" : "를");
export const 이가 = (s: string) => s + (받침(s) ? "이" : "가");
