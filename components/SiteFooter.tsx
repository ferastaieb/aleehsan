"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { INSTAGRAM_HREF, PHONE_HREF } from "@/lib/contact";

const linkClass = "inline-flex min-h-11 items-center text-white/80 hover:text-brand-lime";

export default function SiteFooter({ year }: { year: number }) {
  if (usePathname().startsWith("/admin")) {
    return null;
  }

  return (
    <footer className="bg-brand-dark text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-12 md:grid-cols-[1.6fr_1fr_1fr] md:px-6">
        <div>
          <p className="text-2xl font-bold">الإحسان.. عطاء يثمر</p>
          <p className="mt-3 max-w-md text-[15px] text-white/75">
            نسعى لتمكين الأسر المحتاجة عبر مشاريع تنموية مستدامة، بشفافية تامة
            وشراكة مجتمعية فاعلة.
          </p>
          <p className="mt-3 max-w-md text-[15px] font-medium text-brand-lime">
            كل الأسعار والحسابات في الموقع بالليرة السورية الجديدة (بعد حذف صفرين).
          </p>
        </div>
        <div className="flex flex-col text-[15px]">
          <Link href="/accounts" className={linkClass}>حسابات المبادرة</Link>
          <Link href="/accounts/tree" className={linkClass}>شجرة الحسابات</Link>
          <Link href="/partners" className={linkClass}>أين تجد القرص؟</Link>
        </div>
        <div className="flex flex-col text-[15px]">
          <a href={PHONE_HREF} className={linkClass}>اتصل للتبرع أو الطلب</a>
          <a href={INSTAGRAM_HREF} className={linkClass}>إنستغرام</a>
        </div>
      </div>
      <p className="border-t border-white/10 px-5 py-5 text-center text-sm text-white/60">
        © {year} فريق الإحسان التطوعي. جميع الحقوق محفوظة.
      </p>
    </footer>
  );
}
