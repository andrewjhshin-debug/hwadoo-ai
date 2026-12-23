import type { Metadata } from "next";
import Donation from "@/components/Donation";
import DonorList from "@/components/DonorList";
import { DONATION_URL } from "@/lib/config";
import BackLink from "@/components/BackLink";
import WebOnly from "@/components/WebOnly";

export const metadata: Metadata = {
  title: "차 한 잔 — 화두",
  description: "이 도량이 마음에 머물렀다면, 차 한 잔.",
};

// 차 한 잔 — 도량에 차 한 잔을 올리는 찻자리. 조주의 끽다거에서 빌린 이름.
//
// 왜 이렇게 고쳤나:
// · 예전에는 [喫茶去]+[조주 어록]+[설명 세 줄] 세 겹으로 쌓아 두었는데,
//   그 喫茶去와 설명 세 줄 중 두 줄을 바로 아래 <Donation /> 카드가 이미
//   글자 그대로 다시 보여 준다. 같은 말이 한 화면에 두 번 뜨니 길고 흐렸다.
//   그래서 겹치는 말은 이 페이지에서 내렸다 — 뜻은 카드 안에 그대로 살아 있고,
//   페이지는 '받는 쪽의 마음'만 한 장으로 말한다.
// · 선사의 말(조주 어록)은 한 자도 건드리지 않는다. 격이 여기서 나온다.
// · 올리는 방법·이름 표기처럼 알면 좋지만 급하지 않은 말은 지우지 않고
//   <details>로 접었다. 궁금한 사람만 편다.
export default function TeaPage() {
  return (
    <div className="pro-page">
      {/* 2026-12 프로 정리: 茶 뱃지 큰 카드 + 찻자리 카드 두 장이 같은 「차 한 잔」을 두 번 말했다 → 제목 한 줄, 조주 한 마디, 찻자리 */}
      <h1 className="pro-title"><BackLink />차 한 잔</h1>
      <p className="tea-quote">찾아온 모두에게 조주는 같은 말을 건넸습니다.<br /><b>차나 마시게.</b></p>

      {/* 앱(플레이)에서는 카카오페이 송금을 열지 않는다 — 앱 밖 결제는 플레이 결제 정책 위반(12-23 2차 점검) */}
      <WebOnly>
      <Donation />

      {/* 급하지 않은 안내는 접어 둔다 — 화면을 흐리지 않고 뜻은 남긴다 */}
      <details className="tea-how">
        <summary className="pro-row">어떻게 올리나요<i>›</i></summary>
        <div className="tea-how-body">
          {/* 링크가 비어 있으면 카드가 '찻자리를 마련하고 있습니다'로 뜨므로
              올리는 방법도 함께 감춘다 — 없는 길을 안내하지 않는다 */}
          {DONATION_URL && (
            <p className="break-keep text-[13px] leading-7 text-hanji-dim">
              휴대폰에서는 단추를 누르면 카카오페이가 바로 열립니다. 컴퓨터에서는
              QR이 보이니, 휴대폰 카메라로 비추시면 됩니다.
            </p>
          )}
          <p className="break-keep text-[13px] leading-7 text-hanji-dim">
            보태주신 분의 이름은 찻자리 아래에 조용히 남깁니다. 가운데는 ○로
            가리고, 명단은 도량에서 손으로 적습니다.
          </p>
          {/* 위 칸에 이미 적은 말이라 여기서는 뺐다 — 같은 문단을 한 화면에
              두 번 두면 두 번째는 읽히지 않고 자리만 먹는다 */}
        </div>
      </details>
      </WebOnly>

      {/* 차 한 잔 보태주신 분 — 명단이 비어 있으면 아무것도 그리지 않는다 */}
      <DonorList />
    </div>
  );
}
