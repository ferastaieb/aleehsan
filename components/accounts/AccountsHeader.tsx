import Link from "next/link";

import PageHeader from "@/components/PageHeader";

const TABS = [
  { href: "/accounts", label: "الملخص" },
  { href: "/income", label: "الداخل" },
  { href: "/expenses", label: "الخارج" },
  { href: "/accounts/tree", label: "شجرة الحسابات" },
  { href: "/accounts/journal", label: "كل القيود" },
] as const;

type AccountsHeaderProps = {
  current: (typeof TABS)[number]["href"];
  title: string;
  intro: string;
};

export function DownloadButton({ className = "" }: { className?: string }) {
  return (
    // A plain link: this is a file, not a page to prefetch.
    <a
      href="/accounts/export"
      download
      className={`inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-lime px-6 font-bold text-brand-ink hover:bg-white ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true">
        <path d="M12 3v12m-5-5 5 5 5-5M4 21h16" />
      </svg>
      تنزيل ملف إكسل
    </a>
  );
}

export default function AccountsHeader({ current, title, intro }: AccountsHeaderProps) {
  return (
    <PageHeader title={title} intro={`${intro} كل المبالغ بالليرة السورية الجديدة.`}>
      <div className="mt-7 flex flex-wrap items-center gap-4">
        <nav aria-label="أقسام الحسابات" className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.href === current ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium ${
                tab.href === current
                  ? "bg-white text-brand-ink"
                  : "bg-white/10 text-white hover:bg-white/20"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <DownloadButton />
      </div>
    </PageHeader>
  );
}
