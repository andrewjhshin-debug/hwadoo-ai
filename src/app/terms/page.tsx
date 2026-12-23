import type { Metadata } from "next";
import { CONTACT_EMAIL, SITE_NAME } from "@/lib/config";
import BackLink from "@/components/BackLink";

export const metadata: Metadata = {
  title: "이용약관 — 화두",
  alternates: { canonical: "/terms" },
};

// 이용약관 — 서비스의 성격과 한계를 정직하게 밝힌다.
export default function TermsPage() {
  return (
    <div className="pro-page flex-1">
      <h1 className="pro-title"><BackLink />이용약관</h1>

      <div className="rise rise-d1 mt-12 space-y-8 text-sm font-light leading-8 text-hanji-dim">
        <section>
          <h2 className="text-[15px] text-gold-soft">1. 서비스의 성격</h2>
          <p className="mt-3">
            {SITE_NAME}는 한국 선(禪)의 화두 수행 형식을 빌린 사유·기록
            서비스입니다. 특정 종단이나 종교 단체와 무관하며, 종교 활동의
            대체물이 아닙니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">2. 이용 자격</h2>
          <p className="mt-3">
            서비스는 만 19세 이상만 이용할 수 있습니다. 인연 기능은 성인
            이용자 간 1:1 쪽지와 오프라인 동행(사찰 방문·법회 참석 등) 약속을
            포함하므로, 만 19세 미만은 이용할 수 없습니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">
            3. 의료·상담의 대체가 아닙니다
          </h2>
          <p className="mt-3">
            서비스가 건네는 물음과 어록은 사유를 돕기 위한 것일 뿐, 의학적
            진단·치료·심리 상담을 대신하지 않습니다. 마음이 크게 힘든 시기에는
            전문가의 도움을 먼저 구하시기 바랍니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">4. 기록의 보관과 책임</h2>
          <p className="mt-3">
            로그인하지 않고 쓰는 경우 기록은 이용자 브라우저에만 저장되며,
            브라우저 데이터 삭제·기기 변경으로 소실된 기록에 대해 서비스는
            복구 수단을 갖고 있지 않습니다. 로그인한 경우 화두 기록·게시글·
            쪽지·주문 내역은 계정에 동기화되어 서버에 저장됩니다
            (개인정보처리방침 참조). 회원 탈퇴를 요청하면 법령상 보존
            의무가 있는 거래기록을 제외하고 지체 없이 삭제합니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">5. 콘텐츠와 저작권</h2>
          <p className="mt-3">
            서비스가 제공하는 화두와 어록은 전승된 고전(무문관·벽암록·조주록
            등)을 우리말로 풀어 옮긴 것이며, 그 번역·편집·풀이와 서비스의
            디자인은 서비스에 귀속됩니다. 이용자가 쓴 단상과 회향은 전적으로
            이용자의 것입니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">6. 이용료와 차 한 잔</h2>
          <p className="mt-3">
            기본 기능은 무료이며, 선택 유료 콘텐츠는 별도로 가격과 구성을 표시합니다. ‘차 한 잔’은 운영자에게 보내는
            자발적 후원(카카오페이 송금)이며, 기부금 영수증은 발급되지 않고 보낸 뒤에는 돌려드리지 않습니다. 차 한 잔을
            올리는지 여부는 서비스 이용에 어떤 차등도 만들지 않습니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">7. 연꽃(유료 디지털 재화)</h2>
          {/* 검수(2026-11-24): 「연꽃 공양 화면」→「연꽃 화면」 — 결제 화면은 「공양」이라 부르지 않는다(lotus 머리글) */}
          <p className="mt-3">
            연꽃은 화두 안에서 호감 보내기·쪽지방 열기·연락처 열기·공양 올리기에 쓰는 디지털 재화입니다.
            입금 확인 후 이용자 계정에 지급되며, 구매일부터 5년 동안
            계정에 남습니다. 이용자는 전자상거래 등에서의 소비자보호에 관한
            법률 제17조에 따라 결제일로부터 7일 이내에 청약철회(환불)할 수
            있습니다 — 사용하지 않은 연꽃은 전액, 일부를 사용한 경우 남은
            수량을 기준으로 환불합니다. 환불 문의는{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-hanji underline decoration-gold/30 underline-offset-4"
            >
              {CONTACT_EMAIL}
            </a>
            로 받습니다. 상품·가격은 연꽃 화면에 표시된 바를 따릅니다.
          </p>
          <p className="mt-3">
            다만 <span className="text-hanji">무상으로 지급된 연꽃</span>—
            첫 가입 선물, 공덕을 바꿔 받은 것, 회향·참배·이벤트·보상으로 드린 것—은 받은 날부터 7일이
            지나면 사라지며,
            이용자가 대가를 치르지 않은 것이므로 환불·현금화·양도의 대상이
            아닙니다. 유상으로 구매한 연꽃과 무상으로 받은 연꽃이 함께 있을
            때에는 <span className="text-hanji">무상분을 먼저 사용</span>한
            것으로 보고, 환불은 남은 유상분을 기준으로 셈합니다.
          </p>
          <p className="mt-3">
            공덕(功德)은 수행 기록일 뿐 재화가 아닙니다. 사고팔 수 없고,
            현금·포인트로 바꿀 수 없으며, 계정 사이에 옮길 수 없습니다.
            서비스가 끝나면 함께 사라집니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">7-1. 산신각(명리 콘텐츠)</h2>
          <p className="mt-3">
            현재 무료 명식·일간 오행의 일반 설명과 구매 안내 미리보기를 제공합니다.
            상세 풀이 판매는 준비 중이며 주문·입금을 받지 않습니다. 판매 개시 시
            구매 화면의 총 금액과 구성을 확인하고 선택할 수 있습니다. 준비 중인 구성은
            상세 풀이 6장과 후속 질문 3회, 계정 보관을 포함한 단건 5,900원이며 정기결제는 없습니다.
            계좌이체는 관리자가 실제 입금을 확인한 뒤 이용 권리를 열며 자동 확인이 아닙니다.
          </p>
          <p className="mt-3">
            전통 명리를 활용한 자기성찰 콘텐츠이며 미래나 성과를 보장하지 않습니다.
            대운·용신·신살 분석은 포함하지 않습니다. 생성 실패 시 구매 권리는 유지되고
            질문 횟수는 차감하지 않습니다. 공급 전 취소·환불과 오류 관련 요청은
            주문번호를 첨부해 {CONTACT_EMAIL}로 보내주세요. 법령상 청약철회·환불 권리를
            제한하지 않습니다. 환불 처리된 풀이의 이용 권리는 회수됩니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">
            8. 분쟁의 해결과 준거법
          </h2>
          <p className="mt-3">
            서비스와 이용자 사이에 분쟁이 생기면 우선 성실히 협의해
            해결합니다. 협의가 이루어지지 않는 경우 공정거래위원회가 고시한
            소비자분쟁해결기준에 따르며, 이용자는 한국소비자원 또는
            전자문서·전자거래분쟁조정위원회에 조정을 신청할 수 있습니다. 이
            약관은 대한민국 법을 따르고, 소송은 민사소송법상 관할 법원에
            제기합니다.
          </p>
        </section>

        <section>
          <h2 className="text-[15px] text-gold-soft">9. 약관의 변경</h2>
          <p className="mt-3">
            약관이 바뀌는 경우 시행 전에 이 페이지에 게시합니다. 문의는{" "}
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="text-hanji underline decoration-gold/30 underline-offset-4"
            >
              {CONTACT_EMAIL}
            </a>
            로 보내주십시오.
          </p>
        </section>

        <p className="border-t border-ink-3 pt-6 text-xs text-hanji-faint">
          시행일: 2027년 1월 1일 (게시 2026년 12월 23일 — 연꽃 쓰임·무상분 7일 기한, 차 한 잔 후원 명시. 이전 판: 2026년 10월 31일)
        </p>
      </div>
    </div>
  );
}
