"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { CASH_USD } from "@/lib/accounting/chart";
import { round2 } from "@/lib/accounting/engine";
import type { JournalTemplate } from "@/lib/accounting/types";
import { formatNumber, parseNumber } from "@/lib/format";

import { deleteTemplate, saveManualEntry, saveTemplate, type ActionResult } from "./actions";
import { inputClass, newKey, primaryButton, secondaryButton } from "./ui";

type Row = { id: number; account: string; debit: string; credit: string };

type JournalFormProps = {
  today: string;
  /** Accounts that accept entries, grouped by their main section. */
  accounts: { section: string; items: { code: string; name: string }[] }[];
  templates: JournalTemplate[];
};

const blank = (id: number): Row => ({ id, account: "", debit: "", credit: "" });
const total = (rows: Row[], side: "debit" | "credit") =>
  round2(rows.reduce((sum, row) => sum + (parseNumber(row[side]) || 0), 0));

/** Free double-entry form for accountants. */
export default function JournalForm({ today, accounts, templates }: JournalFormProps) {
  const router = useRouter();
  const nextId = useRef(3);
  const key = useRef(newKey());
  const [rows, setRows] = useState<Row[]>([blank(1), blank(2)]);
  const [head, setHead] = useState({ date: today, memo: "", party: "", note: "", usd: "" });
  const [templateId, setTemplateId] = useState("");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [saving, startSaving] = useTransition();

  const debit = total(rows, "debit");
  const credit = total(rows, "credit");
  const difference = round2(debit - credit);
  const custom = templates.find((item) => item.id === templateId && item.id.startsWith("c-"));

  const update = (id: number, patch: Partial<Row>) => {
    setResult(null);
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const applyTemplate = (id: string) => {
    setTemplateId(id);
    setResult(null);
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    setRows(template.lines.map((line) => ({ ...blank(nextId.current++), account: line.account })));
    setHead((current) => ({ ...current, memo: template.memo }));
  };
  const sides = new Map(
    templates.find((item) => item.id === templateId)?.lines.map((line) => [line.account, line.side]),
  );

  const act = (run: () => Promise<ActionResult>, after?: () => void) =>
    startSaving(async () => {
      try {
        const outcome = await run();
        setResult(outcome);
        if (outcome.ok) {
          after?.();
          router.refresh();
        }
      } catch {
        setResult({ ok: false, error: "انقطع الاتصال. أعد المحاولة، ولن يُسجَّل القيد مرتين." });
      }
    });

  const save = () =>
    act(
      () => saveManualEntry({ ...head, lines: rows }, key.current),
      () => {
        key.current = newKey();
        setRows([blank(nextId.current++), blank(nextId.current++)]);
        setHead({ date: today, memo: "", party: "", note: "", usd: "" });
        setTemplateId("");
      },
    );

  const keepAsTemplate = () => {
    const name = window.prompt("اسم القالب:", head.memo);
    if (!name) return;
    act(() =>
      saveTemplate(
        name,
        head.memo,
        rows
          .filter((row) => row.account)
          .map((row) => ({
            account: row.account,
            side: row.credit || (!row.debit && sides.get(row.account) === "credit") ? "credit" : "debit",
          })),
      ),
    );
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      className="grid gap-6"
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <label htmlFor="je-template" className="mb-2 block font-medium">ابدأ من قالب</label>
          <div className="flex flex-wrap gap-3">
            <select
              id="je-template"
              value={templateId}
              onChange={(event) => applyTemplate(event.target.value)}
              className={`${inputClass} flex-1 basis-64`}
            >
              <option value="">بدون قالب</option>
              {templates.map((template) => (
                <option key={template.id} value={template.id}>{template.name}</option>
              ))}
            </select>
            {custom ? (
              <button
                type="button"
                className={secondaryButton}
                disabled={saving}
                onClick={() => {
                  if (window.confirm(`حذف القالب «${custom.name}»؟`)) {
                    act(() => deleteTemplate(custom.id), () => setTemplateId(""));
                  }
                }}
              >
                حذف القالب
              </button>
            ) : null}
          </div>
        </div>
        <div>
          <label htmlFor="je-date" className="mb-2 block font-medium">التاريخ</label>
          <input id="je-date" type="date" max={today} required value={head.date} onChange={(e) => setHead({ ...head, date: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label htmlFor="je-memo" className="mb-2 block font-medium">البيان</label>
          <input id="je-memo" required value={head.memo} onChange={(e) => setHead({ ...head, memo: e.target.value })} className={inputClass} aria-describedby="je-memo-hint" />
          <p id="je-memo-hint" className="mt-1.5 text-sm text-brand-ink/75">يظهر للزوار، فلا تكتب فيه أسماء.</p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-brand-ink/20">
        <div className="hidden grid-cols-[1fr_9rem_9rem_3rem] gap-3 bg-brand-ivory px-4 py-2 font-medium md:grid">
          <span>الحساب</span>
          <span>مدين</span>
          <span>دائن</span>
        </div>
        {rows.map((row, index) => (
          <div
            key={row.id}
            className="grid grid-cols-2 gap-3 border-t border-brand-ink/15 px-4 py-3 md:grid-cols-[1fr_9rem_9rem_3rem]"
          >
            <select
              aria-label={`الحساب في السطر ${index + 1}`}
              value={row.account}
              onChange={(event) => update(row.id, { account: event.target.value })}
              className={`${inputClass} col-span-2 md:col-span-1`}
            >
              <option value="">اختر الحساب</option>
              {accounts.map((group) => (
                <optgroup key={group.section} label={group.section}>
                  {group.items.map((item) => (
                    <option key={item.code} value={item.code}>{`${item.code} ${item.name}`}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            {(["debit", "credit"] as const).map((side) => (
              <input
                key={side}
                aria-label={`${side === "debit" ? "مدين" : "دائن"} في السطر ${index + 1}`}
                placeholder={side === "debit" ? "مدين" : "دائن"}
                inputMode="decimal"
                autoComplete="off"
                value={row[side]}
                onChange={(event) =>
                  update(row.id, {
                    [side]: event.target.value,
                    // A line has one side only.
                    ...(event.target.value ? { [side === "debit" ? "credit" : "debit"]: "" } : {}),
                  })
                }
                className={`${inputClass} ${sides.get(row.account) === side ? "border-brand-dark bg-brand-lime/30" : ""}`}
              />
            ))}
            <button
              type="button"
              aria-label={`حذف السطر ${index + 1}`}
              disabled={rows.length <= 2}
              onClick={() => setRows(rows.filter((item) => item.id !== row.id))}
              className="col-span-2 min-h-11 font-bold text-red-700 disabled:opacity-30 md:col-span-1"
            >
              <span className="md:hidden">حذف السطر</span>
              <span className="hidden md:inline" aria-hidden="true">×</span>
            </button>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-ink/15 bg-brand-ivory px-4 py-3">
          <button
            type="button"
            className="min-h-11 font-bold underline underline-offset-4"
            onClick={() => setRows([...rows, blank(nextId.current++)])}
          >
            إضافة سطر
          </button>
          <p className="tabular-nums" aria-live="polite">
            مدين {formatNumber(debit)}، دائن {formatNumber(credit)}
            {": "}
            <strong className={difference === 0 ? "" : "text-red-700"}>
              {difference === 0
                ? debit > 0 ? "متوازن" : "بانتظار المبالغ"
                : `الفرق ${formatNumber(Math.abs(difference))}`}
            </strong>
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {rows.some((row) => row.account === CASH_USD) ? (
          <div className="md:col-span-2">
            <label htmlFor="je-usd" className="mb-2 block font-medium">
              عدد الدولارات الداخلة إلى صندوق الدولار أو الخارجة منه
            </label>
            <input id="je-usd" inputMode="decimal" required autoComplete="off" value={head.usd} onChange={(e) => setHead({ ...head, usd: e.target.value })} className={inputClass} />
          </div>
        ) : null}
        <div>
          <label htmlFor="je-party" className="mb-2 block font-medium">اسم الطرف (خاص، وضروري مع حساب «العملاء»)</label>
          <input id="je-party" value={head.party} onChange={(e) => setHead({ ...head, party: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label htmlFor="je-note" className="mb-2 block font-medium">ملاحظة (اختيارية وخاصة)</label>
          <input id="je-note" value={head.note} onChange={(e) => setHead({ ...head, note: e.target.value })} className={inputClass} />
        </div>
      </div>

      {result ? (
        <p
          role={result.ok ? "status" : "alert"}
          className={`rounded-xl px-4 py-3 font-medium ${result.ok ? "bg-brand-lime" : "bg-red-50 text-red-800"}`}
        >
          {result.ok ? result.message : result.error}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-3">
        <button type="submit" className={primaryButton} disabled={saving || difference !== 0 || debit === 0}>
          {saving ? "جاري الحفظ..." : "حفظ القيد"}
        </button>
        <button type="button" className={secondaryButton} disabled={saving} onClick={keepAsTemplate}>
          حفظ كقالب
        </button>
      </div>
    </form>
  );
}
