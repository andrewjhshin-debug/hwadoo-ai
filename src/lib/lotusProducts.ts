// 연꽃 상품표 — 값은 **여기 한 곳에만** 적는다. 화면·주문·결제(서버)가 같이 본다.
// (firestore.rules 의 orders create 에도 같은 값이 있다 — 바꾸면 거기도)
export const LOTUS_PRICES: Record<string, { n: number; price: number }> = {
  "lotus-1": { n: 1, price: 1000 },
  "lotus-10": { n: 10, price: 9000 },
  "lotus-30": { n: 30, price: 24000 },
};
