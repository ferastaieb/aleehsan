import Link from "next/link";

import { logoutAdmin } from "./actions";

const SECTIONS = [
  { href: "/admin/accounting", label: "المحاسبة" },
  { href: "/admin/customers", label: "ديون الزبائن" },
  { href: "/admin/warehouse", label: "المستودع" },
  { href: "/admin/recipes", label: "الخلطات" },
  { href: "/admin/employees", label: "الموظفون" },
  { href: "/admin", label: "محتوى الموقع" },
] as const;

type AdminHeaderProps = {
  current: (typeof SECTIONS)[number]["href"];
  title: string;
  intro?: string;
};

export default function AdminHeader({ current, title, intro }: AdminHeaderProps) {
  return (
    <header className="bg-brand-dark text-white">
      <div className="mx-auto max-w-5xl px-5 pt-5 md:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="أقسام الإدارة" className="flex flex-wrap gap-2">
            {SECTIONS.map((section) => (
              <Link
                key={section.href}
                href={section.href}
                aria-current={section.href === current ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium ${
                  section.href === current
                    ? "bg-brand-lime text-brand-ink"
                    : "bg-white/10 hover:bg-white/20"
                }`}
              >
                {section.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-4 text-[15px]">
            <Link href="/" className="inline-flex min-h-11 items-center text-white/80 hover:text-white">
              عرض الموقع
            </Link>
            <form action={logoutAdmin}>
              <button type="submit" className="min-h-11 text-white/80 hover:text-white">
                خروج
              </button>
            </form>
          </div>
        </div>
        <div className="pb-7 pt-7">
          <h1 className="text-3xl font-bold md:text-4xl">{title}</h1>
          {intro ? <p className="mt-2 max-w-2xl text-white/80">{intro}</p> : null}
        </div>
      </div>
    </header>
  );
}
