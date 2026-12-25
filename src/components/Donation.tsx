"use client";

// 차 한 잔(喫茶去) — 도량에 차 한 잔을 올리는 찻자리.
// 찻값은 도량(서비스)을 잇는 데 쓰인다.
// 카카오페이 링크는 모바일 전용이라:
// · 폰에서는 버튼을 누르면 바로 카카오페이가 열리고
// · PC에서는 QR코드를 보여줘 폰 카메라로 찍게 한다.
import { QRCodeSVG } from "qrcode.react";
import { DONATION_URL } from "@/lib/config";

export default function Donation() {
  return (
    <section className="tea-give">
      {/* 2026-12 프로 정리: 喫茶去·차 한 잔 머리는 화면 제목과 겹쳐 뗐다. 기부라는 것·어디에 쓰는지는 그대로 한 번 */}
      {/* 12-25 카카오페이 심사 — 기부·후원·보시로 읽히는 말은 결제를 열 때까지 내린다(1차 반려 사유) */}
      {DONATION_URL && (
        <p className="tea-say">이 도량이 마음에 머물렀다면 차 한 잔을 올리실 수 있습니다.</p>
      )}

      {DONATION_URL ? (
        <>
          {/* 모바일 — 바로 카카오페이로 */}
          <a
            href={DONATION_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="pro-btn mt-5 sm:hidden!"
          >
            차 한 잔 올리기
          </a>
          {/* PC — 폰 카메라로 찍는 QR */}
          <div className="mt-6 hidden flex-col items-center sm:flex">
            <div className="rounded-sm bg-[#EDE6D4] p-3">
              <QRCodeSVG
                value={DONATION_URL}
                size={116}
                bgColor="#EDE6D4"
                fgColor="#14110D"
                level="M"
              />
            </div>
            <p className="mt-3 text-[11px] leading-5 text-hanji-faint">
              휴대폰 카메라로 비추면
              <br />
              카카오페이가 열립니다
            </p>
          </div>
        </>
      ) : (
        <button type="button" className="pro-btn mt-5" disabled>
          준비 중
        </button>
      )}
      {/* 형: 「올리지 않으셔도 됩니다. 도량은 늘 열려 있습니다. — 이 말 삭제」.
          찻자리 바로 밑에서 안 내도 된다고 말할 이유가 없다 */}
    </section>
  );
}
