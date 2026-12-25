import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR, Noto_Serif_KR } from "next/font/google";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import Script from "next/script";
import Sidebar from "@/components/Sidebar";
import MobileTabBar from "@/components/MobileTabBar";
import HipMala from "@/components/HipMala";
import DoryangMenu from "@/components/DoryangMenu";
import HipDayBar from "@/components/HipDayBar";
import GlobalHeader from "@/components/GlobalHeader";
import SecureScreen from "@/components/SecureScreen";
import MeritToast from "@/components/MeritToast";
import DailyLotusReward from "@/components/DailyLotusReward";
import HoehyangPop from "@/components/HoehyangPop";
import SilCut from "@/components/SilCut";
import ConfirmProvider from "@/components/Confirm";
import FreshChunks from "@/components/FreshChunks";
import VisitLedger from "@/components/VisitLedger";
import ScrollTop from "@/components/ScrollTop";
import InstallBanner from "@/components/InstallBanner";
import WalkingRuntime from "@/components/WalkingRuntime";
import InviteCatch from "@/components/InviteCatch";
import HiddenCat from "@/components/HiddenCat";
import NativeShare from "@/components/NativeShare";
import {
  BIZ_ADDRESS,
  BIZ_MAIL_ORDER_NO,
  BIZ_NAME,
  BIZ_OWNER,
  BIZ_PHONE,
  BIZ_REG_NO,
  CONTACT_EMAIL,
  SITE_NAME,
  SITE_URL,
  SLOGAN,
} from "@/lib/config";
import "./globals.css";
import "./pro.css";

const serifKR = Noto_Serif_KR({
  variable: "--font-noto-serif-kr",
  subsets: ["latin"],
  // 가변 글꼴 — 굵기를 셋 적으면 한글 조각 124개마다 선언이 세 벌씩 생겨 첫 그림 전 CSS 가 146KB 였다(12-23 2차 점검)
  display: "swap",
});

const sansKR = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  // 형: 「위에 뜨는 거 빨간 줄 친 건 지우자, 길다」
  // 탭에 「화두 — 당신에게 묻는다 - 화두 話頭 — 모두가 AI에게…」가 떴다.
  // 앞머리는 설치한 앱의 manifest name 이 얹힌 것이고, 話頭 는 바로 옆
  // 「화두」와 같은 말을 한자로 한 번 더 적은 것이다. 둘 다 걷는다.
  title: `${SITE_NAME} — ${SLOGAN}`,
  description: `${SLOGAN} 물음은 혼자, 절은 둘이 — 손잡고 절로. 같은 물음을 품은 사람과 절에 가는 인연, 여기서 만납니다.`,
  keywords: ["화두", "명상", "선", "불교", "간화선", "참선", "koan", "사유"],
  // 홈 화면에 앱처럼 담기 (PWA)
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/brand/pink-mint-v1/favicon-16.png", type: "image/png", sizes: "16x16" },
      { url: "/brand/pink-mint-v1/favicon-32.png", type: "image/png", sizes: "32x32" },
      { url: "/brand/pink-mint-v1/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    shortcut: "/brand/pink-mint-v1/favicon-32.png",
    apple: "/brand/pink-mint-v1/apple-touch-icon.png",
  },
  verification: {
    google: "BqX1kBAkQqF6iJWIwqDm2U--7OKwpybmbGP3cOpVufk",
    other: {
      "naver-site-verification": "e3edd090a8e5cfcaab987a6d90d5b0a6f8774189",
    },
  },
  // 링크 썸네일 — 기존 이미지에 서비스 문구만 붙인다.
  // 새 파일명을 써서, 이전 그림을 물고 있는 SNS 캐시도 새로 읽게 한다.
  openGraph: {
    title: "화두AI는 당신에게 묻는다.",
    description: "답을 드리지 않습니다 — 물음을 드립니다.",
    url: SITE_URL,
    siteName: SITE_NAME,
    locale: "ko_KR",
    type: "website",
    images: [
      { url: `${SITE_URL}/og-v6.png`, width: 1200, height: 630, alt: "화두 — 답을 드리지 않습니다, 물음을 드립니다." },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "화두AI는 당신에게 묻는다.",
    description: "답을 드리지 않습니다 — 물음을 드립니다.",
    images: [`${SITE_URL}/og-v6.png`],
  },
};

// 노치·홈바가 있는 기기에서도 화면 끝까지 그리되, 안전 영역을 알 수 있게 한다
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // 모바일 키보드를 화면 위에 덮지 말고 콘텐츠 화면 자체를 줄인다.
  // 사유의 방·답 쓰기처럼 아래 입력창이 있는 곳이 키보드에 잘리지 않는다.
  interactiveWidget: "resizes-content",
  themeColor: "#0d0b09",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // 낮 모드는 접었다 — 밤 하나로 간다.
    // 서버에서부터 같은 값을 새겨 첫 그림이 깜빡이지도, 수화(hydration)가
    // 어긋나지도 않게 한다.
    <html
      lang="ko"
      data-theme=""
      className={`${serifKR.variable} ${sansKR.variable} h-full antialiased`}
    >
      <body className="flex h-dvh overflow-hidden">
        {/* ── 설치 신호를 **리액트가 깨어나기 전에** 잡는다 ──
            형: 「모바일 크롬에서 설치가 안 된다」

            beforeinstallprompt 는 판이 열리자마자 **딱 한 번** 온다.
            우리는 그걸 VisitLedger 가 마운트된 뒤에야 받으려 했는데,
            그때는 이미 지나간 뒤라 영영 못 받는다 — 그래서 「담기」가
            눌러도 아무 일이 없고 「설치 방법」으로 주저앉았다.
            여기 인라인으로 두면 판이 그려지기도 전에 귀가 달린다.
            서비스워커도 같이 여기서 건다 — 크롬은 워커가 판을 잡아야
            설치할 수 있다고 본다. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              'window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__hwaduBip=e;' +
              'window.dispatchEvent(new Event("hwadu-bip"))});' +
              'window.addEventListener("appinstalled",function(){window.__hwaduBip=null;' +
              'window.dispatchEvent(new Event("hwadu-bip"))});' +
              'if(window.isSecureContext&&navigator.serviceWorker){' +
              'navigator.serviceWorker.register("/firebase-messaging-sw.js",{scope:"/",updateViaCache:"none"}).catch(function(){})}',
          }}
        />
        <ConfirmProvider>
        {/* 묵은 조각 되살리기 — 배포가 지나간 뒤 열려 있던 판을 다시 연다.
            형: 「인연 프로필 채우려면 계속 이렇게 뜸」 */}
        <FreshChunks />
        {/* 발자국 장부 — 화면에 아무것도 그리지 않고, 다녀간 날만 적는다 */}
        <VisitLedger />
        {/* 방을 옮기면 맨 위부터 — 스크롤 통이 창이 아니라 안쪽 div 라 직접 되돌린다 */}
        <ScrollTop />
        <SecureScreen />
        <HipDayBar />
        <div id="hip-header-layer"><GlobalHeader /></div>
        <Sidebar />
        {/* 스크롤 통에는 여백을 주지 않는다.
            min-h-full 은 통의 **안쪽 상자(content box)** 높이를 기준으로 재므로,
            통에 아래 여백을 주면 본문이 그만큼 짧아져 아래 띠가 한 화면 안으로
            올라온다 — 떠 있는 메뉴 단추와 겹치던 까닭이 이것이다.
            여백은 안쪽 두 조각(본문·띠)이 각자 진다. */}
        <div id="scroll-box" className="obang-aura flex-1 overflow-x-hidden overflow-y-auto">
          {/* 공덕 줄 — 어느 방에 있든 맨 위에 금빛 실 한 가닥 */}
          {/* 본문은 꼭 한 화면을 채운다 — 그래야 아래 띠가 내려야 나온다 */}
          <div className="flex min-h-full flex-col pt-16 md:pt-0">
            <main className="flex flex-1 flex-col">{children}</main>
          </div>
          {/* 아래 띠 — 아래 탭 바(76)와 떠 있는 메뉴 단추 자리를 여기서 비운다 */}
          <footer className="site-foot border-t border-ink-3 px-6 pb-[150px] pt-5 md:pb-9">
            <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11.5px] text-hanji-faint">
              <Link href="/about" className="transition-colors hover:text-hanji-dim">
                서비스 소개
              </Link>
              <Link href="/ganhwaseon" className="transition-colors hover:text-hanji-dim">
                간화선이란
              </Link>
              <Link href="/terms" className="transition-colors hover:text-hanji-dim">
                이용약관
              </Link>
              <Link href="/privacy" className="transition-colors hover:text-hanji-dim">
                개인정보처리방침
              </Link>
              <Link
                href="/youth"
                className="transition-colors hover:text-gold-soft"
              >
                청소년보호정책
              </Link>
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="transition-colors hover:text-hanji-dim"
              >
                문의
              </a>
            </nav>
            {/* 사업자 정보 — 전자상거래법 제10조는 초기화면에서 '볼 수 있게'
                하라고 한다. 한 줄로 접어 두고 누르면 펴지게 하면 그 요건을
                지키면서도 화면은 서비스만 보인다(대부분의 상거래 사이트 방식). */}
            <details className="group mt-4" open>{/* 12-25 카카오페이 심사 — 주소까지 첫 화면에 펴 둔다 */}
              <summary className="mx-auto flex w-fit cursor-pointer list-none items-center gap-1.5 text-[10.5px] text-hanji-faint transition-colors hover:text-hanji-dim [&::-webkit-details-marker]:hidden">
                사업자 정보
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  aria-hidden
                  className="h-3 w-3 transition-transform group-open:rotate-180"
                >
                  <path d="M6 9.5 12 15.5 18 9.5" />
                </svg>
              </summary>
              <p className="mt-2.5 text-center text-[10.5px] leading-6 text-hanji-faint">
                {BIZ_NAME} · 대표 {BIZ_OWNER} · 사업자등록번호 {BIZ_REG_NO} ·
                통신판매업신고 {BIZ_MAIL_ORDER_NO}
                <br />
                {BIZ_ADDRESS} · 연락처 {BIZ_PHONE ? `${BIZ_PHONE} · ` : ""}{CONTACT_EMAIL}
              </p>
            </details>
            <p className="mt-3 text-center text-[11px] tracking-widest text-hanji-faint">
              © {new Date().getFullYear()} {SITE_NAME} · 물음은 오래된 것, 답은
              나의 것
            </p>
          </footer>
        </div>
        <MobileTabBar />
        {/* 리뉴얼 — 폰에서는 옛 탭 대신 염주 줄이 길이다.
            판마다 넣었더니 아직 안 고친 화면에서 옛 탭이 그대로 떴다.
            여기 한 번만 놓고, 옛 탭은 hip.css 가 폰에서 끈다. */}
        <HipMala />
        {/* 도량 한눈에 — 오른쪽 아래 단추 하나로 방 전부를 펼친다 */}
        <DoryangMenu />
        {/* 공덕이 붙는 순간 — +N 이 뜨고, 자리가 오르면 화면이 한 번 열린다 */}
        <MeritToast />
        <DailyLotusReward />
        <HoehyangPop />
        {/* 실이 끊어진 순간 — 그게 보상이라 어느 화면에서든 떠야 한다 */}
        <SilCut />
        {/* 홈 화면에 담기 — 세션마다 한 번, 탭바 위에 낮게 깔려 묻는다 */}
        <InstallBanner />
        <WalkingRuntime />
        <HiddenCat />
        <NativeShare />
        <InviteCatch />
        </ConfirmProvider>
        {/* ── 지표 둘 ────────────────────────────────────────
            베르셀은 「몇 명 왔나」, GA4 는 「어디서 나갔나」.
            베르셀 무료판은 커스텀 이벤트가 막혀 있고 보관이 한 달이라
            단계별 이탈을 못 그린다 — 형이 알고 싶은 것이 그것이라 둘을
            같이 쓴다. 둘 다 돈이 안 든다.
            GoogleAnalytics 는 next 가 주는 것이라 라우팅이 바뀔 때마다
            페이지뷰를 알아서 다시 쏜다(App Router 는 새로고침이 없다). */}
        <Analytics />
        {/* 12-23 속도 점검: 부품째 쓰면 gtag.js 181KB 를 첫 그림과 같이 받아 FCP 가 ~1초 밀렸다.
            큐(dataLayer)는 먼저 세워 두고 gtag.js 는 한가할 때 받는다 — 그 사이 쌓인 이벤트는 큐에서 나간다.
            페이지뷰는 GA4 향상된 측정(기록 변경)이 그대로 센다 */}
        <Script id="ga-init" strategy="afterInteractive" dangerouslySetInnerHTML={{ __html: "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-JY8PY4RDD5');" }} />
        <Script id="ga" src="https://www.googletagmanager.com/gtag/js?id=G-JY8PY4RDD5" strategy="lazyOnload" />
        {/* ── 네이버 애널리틱스 ──
            키는 **hwa-du.com 으로 등록한 것**이어야 한다. 처음 받은
            1d48eb… 은 블로그로 등록한 자리의 것이라 이 집에서는 아무
            숫자도 안 쌓였다(네이버 블로그는 HTML 을 못 고치니 거기엔
            애초에 못 붙인다 — 블로그는 제 통계가 따로 있다).
            한국에서는 이게 있어야 **네이버 검색으로 들어온 길**이 보인다 —
            GA4 는 구글 쪽만 소상히 알려 준다. */}
        <Script src="//wcs.pstatic.net/wcslog.js" strategy="afterInteractive" />
        <Script id="naver-wcs" strategy="afterInteractive">
          {`if(!window.wcs_add) window.wcs_add={};
            window.wcs_add["wa"]="1262a351db5ef00";
            if(window.wcs) window.wcs_do();`}
        </Script>
      </body>
    </html>
  );
}
