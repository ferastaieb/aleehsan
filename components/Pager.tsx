import Link from "next/link";

import { formatWhole } from "@/lib/format";

type PagerProps = {
  page: number;
  pages: number;
  hrefFor: (page: number) => string;
};

const linkClass =
  "inline-flex min-h-11 items-center rounded-full border border-brand-ink/25 px-5 font-medium hover:bg-brand-ivory";

export default function Pager({ page, pages, hrefFor }: PagerProps) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="الصفحات" className="mt-6 flex items-center justify-center gap-4">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} prefetch={false} className={linkClass}>الأحدث</Link>
      ) : null}
      <span className="text-[15px]">
        صفحة {formatWhole(page)} من {formatWhole(pages)}
      </span>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} prefetch={false} className={linkClass}>الأقدم</Link>
      ) : null}
    </nav>
  );
}

/** Clamps a ?page= value and cuts the matching slice. */
export function paginate<T>(items: T[], requested: string | undefined, size: number) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(requested)) || 1));
  return { page, pages, items: items.slice((page - 1) * size, page * size) };
}
