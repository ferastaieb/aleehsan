"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type NavItem = {
  href: string;
  label: string;
  /** Other sections that belong to this tab. */
  also?: string[];
  icon: ReactNode;
};

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "الرئيسية",
    icon: (
      <>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 9.5V21h5v-6h4v6h5V9.5" />
      </>
    ),
  },
  {
    href: "/accounts",
    label: "الحسابات",
    also: ["/income", "/expenses"],
    icon: (
      <>
        <path d="M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21z" />
        <path d="M9 8h6M9 12h6" />
      </>
    ),
  },
  {
    href: "/products",
    label: "المنتجات",
    icon: (
      <>
        <path d="M6 7h12l1 14H5L6 7z" />
        <path d="M9 10V6a3 3 0 0 1 6 0v4" />
      </>
    ),
  },
  {
    href: "/partners",
    label: "نقاط البيع",
    icon: (
      <>
        <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
  },
];

export default function SiteNav() {
  const pathname = usePathname();

  if (pathname.startsWith("/admin")) {
    return null;
  }

  const isActive = ({ href, also = [] }: NavItem) =>
    href === "/"
      ? pathname === "/"
      : [href, ...also].some((path) => pathname.startsWith(path));

  return (
    <nav
      data-sitenav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-50 bg-brand-dark pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 md:sticky md:bottom-auto md:top-0 md:py-0"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between md:px-6">
        <Link
          href="/"
          className="hidden py-3 text-2xl font-bold text-white md:block"
        >
          الإحسان
        </Link>
        <div className="grid w-full grid-cols-4 md:flex md:w-auto md:gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center gap-1 text-[13px] font-medium leading-none transition-colors md:min-h-0 md:flex-row md:gap-2 md:rounded-full md:px-4 md:py-2.5 md:text-[15px] ${
                  active
                    ? "text-brand-lime md:bg-white/10"
                    : "text-white/75 hover:text-white"
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  {item.icon}
                </svg>
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
