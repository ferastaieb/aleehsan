import Link from "next/link";
import type { ReactNode } from "react";

import type { TreeNode } from "@/lib/accounting/engine";
import { formatNumber } from "@/lib/format";

type AccountTreeProps = {
  nodes: TreeNode[];
  /** Page that lists one account's entries; the code is appended. */
  entriesHref: string;
};

function Row({
  node,
  level,
  children,
}: {
  node: TreeNode;
  level: number;
  children?: ReactNode;
}) {
  const { account, balance } = node;
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 px-4 py-3 md:px-6"
      style={{ paddingInlineStart: `calc(1rem + ${level * 1.25}rem)` }}
    >
      <div>
        <p className={account.group ? "font-bold" : "font-medium"}>
          {children}
          {account.name}
          <span className="mr-2 text-sm font-normal text-brand-ink/60" dir="ltr">
            {account.code}
          </span>
        </p>
        <p className="text-sm text-brand-ink/70">{account.help}</p>
      </div>
      <p
        className={`tabular-nums ${account.group ? "font-bold" : ""} ${
          balance === 0 ? "text-brand-ink/50" : ""
        } ${balance < 0 ? "text-red-700" : ""} ${level === 0 ? "text-xl" : ""}`}
      >
        {formatNumber(balance)}
      </p>
    </div>
  );
}

function Branch({
  node,
  level,
  entriesHref,
}: {
  node: TreeNode;
  level: number;
  entriesHref: string;
}) {
  if (!node.account.group) {
    return (
      <Link
        href={`${entriesHref}${node.account.code}`}
        prefetch={false}
        className="block border-t border-brand-sand hover:bg-brand-ivory"
      >
        <Row node={node} level={level} />
      </Link>
    );
  }
  return (
    <details open className={level > 0 ? "border-t border-brand-sand" : ""}>
      <summary className={level === 0 ? "bg-brand-ivory" : "hover:bg-brand-ivory"}>
        <Row node={node} level={level}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="disclosure-arrow me-1.5 inline h-4 w-4 transition-transform"
            aria-hidden="true"
          >
            <path d="m15 6-6 6 6 6" />
          </svg>
        </Row>
      </summary>
      {node.children.map((child) => (
        <Branch
          key={child.account.code}
          node={child}
          level={level + 1}
          entriesHref={entriesHref}
        />
      ))}
    </details>
  );
}

/** The whole chart of accounts; groups open and close without JavaScript. */
export default function AccountTree({ nodes, entriesHref }: AccountTreeProps) {
  return (
    <div className="grid gap-5">
      {nodes.map((node) => (
        <div
          key={node.account.code}
          className="overflow-hidden rounded-2xl border border-brand-sand bg-white"
        >
          <Branch node={node} level={0} entriesHref={entriesHref} />
        </div>
      ))}
    </div>
  );
}
