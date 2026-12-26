import { BIZ_ADDRESS, BIZ_MAIL_ORDER_NO, BIZ_NAME, BIZ_OWNER, BIZ_PHONE, BIZ_REG_NO, CONTACT_EMAIL } from "@/lib/config";

/** 사업자 정보 — 전자상거래법 제10조·시행규칙 제7조: 첫 화면에 **펼쳐서** 보이고, 공정위 확인 페이지를 잇는다.
    접어 두거나 링크 뒤에 두면 안 된다(약관만 예외). 간편결제 심사도 이 줄을 본다.
    형(12-25): 「내 주소는 조용히, 법 테두리 안에서」 → 작은 글씨 한 줄 + data-nosnippet(구글 검색 요약에 안 뜬다).
    주소를 적는 곳은 앱 전체에서 여기 하나다 — 다른 데 따로 적지 않는다. */
export default function LawLine({ links = true }: { links?: boolean }) {
  return (
    <div className="hip-law hip-law-line" data-nosnippet="">
      <small>
        {BIZ_NAME} · 대표 {BIZ_OWNER} · 사업자등록번호 {BIZ_REG_NO} · 통신판매업신고 {BIZ_MAIL_ORDER_NO} · {BIZ_ADDRESS} · {BIZ_PHONE ? `${BIZ_PHONE} · ` : ""}{CONTACT_EMAIL} · 호스팅 Vercel Inc.
        <br />
        <a href={`https://www.ftc.go.kr/bizCommPop.do?wrkr_no=${BIZ_REG_NO.replace(/-/g, "")}`} target="_blank" rel="noopener noreferrer">사업자정보확인</a>
        {links && <> · <a href="/terms">이용약관</a> · <a href="/privacy">개인정보</a></>}
      </small>
    </div>
  );
}
