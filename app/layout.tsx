import type { Metadata, Viewport } from "next";
import { Noto_Sans_Arabic, Tajawal } from "next/font/google";
import { headers } from "next/headers";
import SiteNav from "@/components/SiteNav";
import VisitTracker from "@/components/VisitTracker";
import "./globals.css";

const notoSansArabic = Noto_Sans_Arabic({
  variable: "--font-noto-sans-arabic",
  subsets: ["arabic"],
  weight: ["400", "500", "700"],
});

const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic"],
  weight: ["400", "500", "700"],
});

const SITE_TITLE = "الإحسان | لوحة الأثر";
const SITE_DESCRIPTION =
  "لوحة شفافة لعرض أثر تبرعات قرص المحبة ومشاريع التمكين.";

export async function generateMetadata(): Promise<Metadata> {
  // Link previews need absolute image URLs; take the origin from the request
  // so they work on whatever domain the site is served from.
  const requestHeaders = await headers();
  const host =
    (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host"))
      ?.split(",")[0]
      .trim() || "localhost:3000";
  const protocol =
    requestHeaders.get("x-forwarded-proto")?.split(",")[0].trim() ||
    (host.startsWith("localhost") ? "http" : "https");

  return {
    metadataBase: new URL(`${protocol}://${host}`),
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    icons: {
      icon: "/ehsan.svg",
    },
    openGraph: {
      type: "website",
      locale: "ar_SY",
      siteName: "الإحسان",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
    },
    twitter: {
      card: "summary_large_image",
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
    },
  };
}

export const viewport: Viewport = {
  colorScheme: "only light",
  themeColor: "#f8f6f2",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body
        className={`${notoSansArabic.variable} ${tajawal.variable} antialiased`}
      >
        <SiteNav />
        <VisitTracker />
        {children}
      </body>
    </html>
  );
}
