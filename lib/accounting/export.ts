import "server-only";

import { buildWorkbook, excelDate, type Cell, type Sheet } from "../xlsx";
import { CASH, CASH_USD, TYPE_LABELS, fullChart, naturalSign } from "./chart";
import { buildTree, computeState, openSurplus, type TreeNode } from "./engine";
import { KIND_LABELS } from "./operations";
import { cashFlow, publicEntries } from "./public";
import type { EntryLine, Ledger } from "./types";

const TREE = "شجرة الحسابات";
const JOURNAL = "دفتر اليومية";

type Row = {
  id: string;
  date: string;
  memo: string;
  label: string;
  lines: EntryLine[];
  usd?: number;
  rate?: number;
  extra: string[];
};

const header = (labels: string[]) => ({
  cells: labels.map((value): Cell => ({ value, style: "header" })),
});

const title = (value: string, note: string) => [
  { cells: [{ value, style: "title" } as Cell] },
  { cells: [note] as Cell[] },
  { cells: [] as Cell[] },
];

/** The books as an Excel file. Private fields only when `admin` is set. */
export function ledgerWorkbook(ledger: Ledger, today: string, admin = false): Buffer {
  const chart = fullChart(ledger.accounts);
  const names = new Map(chart.map((item) => [item.code, item.name]));
  const state = computeState(ledger);
  const tree = buildTree(chart, state);
  const shared = publicEntries(ledger);
  const flow = cashFlow(ledger, shared);
  const asOf = `حتى تاريخ ${today} – المبالغ بالليرة السورية الجديدة`;

  const rows: Row[] = admin
    ? ledger.entries.map((entry) => ({
        id: String(entry.id),
        date: entry.date,
        memo: entry.memo,
        label: KIND_LABELS[entry.kind],
        lines: entry.lines,
        usd: entry.usd,
        rate: entry.rate,
        extra: [entry.party ?? "", entry.note ?? ""],
      }))
    : shared.map((entry) => ({ ...entry, extra: [] }));

  const journalHead = [
    "رقم القيد",
    "التاريخ",
    "رمز الحساب",
    "الحساب",
    "مدين",
    "دائن",
    "البيان",
    "نوع العملية",
    "عدد الدولارات",
    "سعر الدولار",
    ...(admin ? ["الاسم", "ملاحظة"] : []),
  ];
  const journal: Sheet = {
    name: JOURNAL,
    widths: [13, 12, 12, 30, 14, 14, 48, 20, 14, 12, ...(admin ? [22, 30] : [])],
    frozenRows: 4,
    filterRow: 4,
    rows: [
      ...title(JOURNAL, `كل عملية مسجلة بطرفين متساويين: مدين ودائن. ${asOf}`),
      header(journalHead),
      ...rows.flatMap((row) =>
        (row.lines.length > 0 ? row.lines : [null]).map((line) => ({
          cells: [
            row.id,
            { value: excelDate(row.date), style: "date" },
            line?.account ?? null,
            line ? (names.get(line.account) ?? "") : "بلا قيمة مالية",
            line && line.debit > 0 ? { value: line.debit, style: "money" } : null,
            line && line.credit > 0 ? { value: line.credit, style: "money" } : null,
            { value: row.memo, style: "wrap" },
            row.label,
            line?.account === CASH_USD && row.usd ? { value: row.usd, style: "money" } : null,
            line?.account === CASH_USD && row.rate ? { value: row.rate, style: "money" } : null,
            ...row.extra,
          ] as Cell[],
        })),
      ),
    ],
  };
  const last = Math.max(journal.rows.length, 5);
  const range = (column: string) => `'${JOURNAL}'!$${column}$5:$${column}$${last}`;

  const treeRows: Sheet["rows"] = [];
  const addNode = (node: TreeNode, level: number) => {
    const { account } = node;
    // Group codes are prefixes of their children, so one pattern totals them.
    const pattern = account.group
      ? `${account.code.length === 1 ? account.code : account.code.slice(0, 2)}*`
      : account.code;
    const sum = (column: string) => `SUMIFS(${range(column)},${range("C")},"${pattern}")`;
    const [plus, minus] = naturalSign(account.type) === 1 ? ["E", "F"] : ["F", "E"];
    const style = account.group ? "group" : "normal";
    treeRows.push({
      level,
      cells: [
        { value: account.code, style },
        { value: `${"    ".repeat(level)}${account.name}${
            account.code === CASH_USD ? ` (${state.usd} دولار)` : ""
          }`, style },
        { value: TYPE_LABELS[account.type], style },
        {
          value: node.balance,
          style: account.group ? "groupMoney" : "money",
          formula: `${sum(plus)}-${sum(minus)}`,
        },
        { value: account.help, style: account.group ? "group" : "wrap" },
      ],
    });
    node.children.forEach((child) => addNode(child, level + 1));
  };
  tree.forEach((node) => addNode(node, 0));
  const treeSheet: Sheet = {
    name: TREE,
    widths: [10, 40, 14, 18, 62],
    frozenRows: 4,
    rows: [
      ...title(TREE, `الأرصدة محسوبة بمعادلات من «${JOURNAL}». ${asOf}`),
      header(["الرمز", "الحساب", "النوع", "الرصيد", "ماذا يعني؟"]),
      ...treeRows,
    ],
  };

  const byCode = new Map(tree.map((node) => [node.account.code, node.balance]));
  const flowRows = (items: { label: string; amount: number }[], total: number, label: string) => {
    return [
      ...items.map((item) => ({
        cells: [item.label, { value: item.amount, style: "money" }] as Cell[],
      })),
      {
        cells: [
          { value: label, style: "strong" },
          { value: total, style: "strongMoney" },
        ] as Cell[],
      },
      { cells: [] as Cell[] },
    ];
  };
  const summary: Sheet = {
    name: "الملخص",
    widths: [44, 20],
    rows: [
      ...title("حسابات الإحسان", asOf),
      header(["من أين جاء المال؟", "المبلغ"]),
      ...flowRows(flow.in, flow.totalIn, "مجموع الداخل"),
      header(["أين ذهب المال؟", "المبلغ"]),
      ...flowRows(flow.out, flow.totalOut, "مجموع الخارج"),
      header(["الوضع الآن", "المبلغ"]),
      ...(
        [
          ["صندوق الليرة السورية", state.balances[CASH] ?? 0],
          ["صندوق الدولار (بالدولار)", state.usd],
          ["كل ما تملكه المبادرة (الأصول)", byCode.get("1") ?? 0],
          ["ما عليها أن تدفعه (الالتزامات)", byCode.get("2") ?? 0],
          ["صافي الأصول", (byCode.get("3") ?? 0) + openSurplus(state)],
        ] as [string, number][]
      ).map(([label, value]) => ({ cells: [label, { value, style: "money" }] as Cell[] })),
    ],
  };

  const batches: Sheet = {
    name: "العيارات",
    widths: [20, 30, 13, 12, 14, 14, 14, 14, 14, 14, 14],
    frozenRows: 4,
    rows: [
      ...title("العيارات", "تكلفة كل عيار إنتاج وتكلفة القطعة الواحدة منه."),
      header([
        "العيار",
        "المنتج",
        "البدء",
        "الحالة",
        "مواد أولية",
        "تغليف",
        "أجور",
        "استهلاك معدات",
        "التكلفة",
        "عدد القطع",
        "تكلفة القطعة",
      ]),
      ...state.batches
        .filter((batch) => batch.status !== "cancelled")
        .map((batch, index) => {
          const row = index + 5;
          const { raw, packaging, wages, equipment } = batch.parts;
          return {
            cells: [
              batch.name,
              batch.product_name,
              { value: excelDate(batch.started_on), style: "date" },
              batch.status === "finished" ? "منتهٍ" : "قيد العمل",
              ...[raw, packaging, wages, equipment].map((value) => ({ value, style: "money" as const })),
              { value: batch.cost, style: "money", formula: `SUM(E${row}:H${row})` },
              batch.pieces || null,
              batch.pieces
                ? {
                    value: Math.round((batch.cost / batch.pieces) * 100) / 100,
                    style: "money",
                    formula: `ROUND(I${row}/J${row},2)`,
                  }
                : null,
            ] as Cell[],
          };
        }),
    ],
  };

  return buildWorkbook([
    summary,
    treeSheet,
    journal,
    ...(batches.rows.length > 4 ? [batches] : []),
  ]);
}

export function workbookResponse(file: Buffer, name: string, cacheControl: string) {
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": cacheControl,
    },
  });
}
