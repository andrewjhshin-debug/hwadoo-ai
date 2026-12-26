// 쓰던 글 — 카톡·네이버 안에서는 로그인하러 화면을 떠난다. 떠나기 전에 맡기고, 돌아와 같은 판을 열면 돌려준다.
// 이 탭에만 두고(sessionStorage) 한 번 꺼내면 지운다.
const K = "hwadu-draft:";
export function keepDraft(key: string, ...texts: string[]) {
  try { if (texts.some((t) => t.trim())) sessionStorage.setItem(K + key, JSON.stringify(texts)); } catch { /* 못 맡겨도 로그인은 간다 */ }
}
export function takeDraft(key: string): string[] | null {
  try {
    const v = sessionStorage.getItem(K + key);
    sessionStorage.removeItem(K + key);
    const a: unknown = v ? JSON.parse(v) : null;
    return Array.isArray(a) && a.every((t) => typeof t === "string") ? a : null;
  } catch { return null; }
}
