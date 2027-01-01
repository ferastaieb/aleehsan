"use server";

import { isAdmin } from "@/lib/auth";
import { CASH_USD, RECEIVABLES, fullChart, nextAccountCode } from "@/lib/accounting/chart";
import { operationContext } from "@/lib/accounting/context";
import { customerAccounts, knownName } from "@/lib/accounting/customers";
import { LedgerError, addEntry, reverseEntry, round2 } from "@/lib/accounting/engine";
import { buildOperation, type Values } from "@/lib/accounting/operations";
import type { Entry, Ledger } from "@/lib/accounting/types";
import { loadPayroll, loadStore, updateLedger } from "@/lib/db";
import { todayInSyria } from "@/lib/employees";
import { parseNumber } from "@/lib/format";

export type ActionResult =
  | { ok: true; message: string }
  | { ok: false; error: string };

/** Runs a change to the books and turns refusals into messages. */
async function change(
  apply: (ledger: Ledger) => { ledger: Ledger; message: string },
): Promise<ActionResult> {
  if (!(await isAdmin())) {
    return { ok: false, error: "انتهت الجلسة. سجّل الدخول من جديد." };
  }
  let message = "";
  try {
    await updateLedger((ledger) => {
      const result = apply(ledger);
      message = result.message;
      return result;
    });
    return { ok: true, message };
  } catch (error) {
    if (error instanceof LedgerError) return { ok: false, error: error.message };
    console.error("Saving the books failed", error);
    return { ok: false, error: "تعذّر الحفظ. تأكد من الاتصال ثم أعد المحاولة." };
  }
}

const clean = (value: unknown, max = 300) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const savedAs = (entry: Entry) => `تم الحفظ، القيد رقم ${entry.id}.`;

export async function runOperation(
  id: string,
  input: Values,
  key: string,
): Promise<ActionResult> {
  const values = Object.fromEntries(
    Object.entries(input).map(([name, value]) => [name, clean(value)]),
  );
  // Read outside `change`: products and employees live in other records.
  const [products, employees] = (await isAdmin())
    ? await Promise.all([
        loadStore().then((store) => store.products),
        id === "start_batch" || id === "add_batch_cost"
          ? loadPayroll().then((payroll) => payroll.employees)
          : [],
      ])
    : [[], []];
  return change((ledger) => {
    // A retry after a lost connection: the debt or stock it used is already gone.
    const saved = ledger.entries.find((entry) => entry.key && entry.key === clean(key, 40));
    if (saved) return { ledger, message: savedAs(saved) };
    const built = buildOperation(
      operationContext(ledger, products, todayInSyria(), employees),
      id,
      values,
    );
    if (built.draft.date > todayInSyria() && built.draft.kind !== "close_year") {
      throw new LedgerError("التاريخ في المستقبل.");
    }
    const { ledger: next, entry } = addEntry(ledger, {
      draft: { ...built.draft, key: clean(key, 40) },
      batch: built.batch,
    });
    return { ledger: next, message: savedAs(entry) };
  });
}

export type ManualEntry = {
  date: string;
  memo: string;
  party: string;
  note: string;
  /** Dollars moved, without a sign; the entry's lines give the direction. */
  usd: string;
  lines: { account: string; debit: string; credit: string }[];
};

export async function saveManualEntry(
  input: ManualEntry,
  key: string,
): Promise<ActionResult> {
  return change((ledger) => {
    const read = (value: string) => {
      const text = clean(value);
      const amount = text ? parseNumber(text) : 0;
      if (!Number.isFinite(amount)) throw new LedgerError(`«${text}» ليس رقماً.`);
      return amount;
    };
    const lines = input.lines
      .map((line) => ({
        account: clean(line.account, 10),
        debit: read(line.debit),
        credit: read(line.credit),
      }))
      .filter((line) => line.account || line.debit || line.credit);
    if (lines.length === 0) throw new LedgerError("أضف أسطر القيد.");
    if (clean(input.date) > todayInSyria()) throw new LedgerError("التاريخ في المستقبل.");
    const dollarCost = lines.reduce(
      (sum, line) => (line.account === CASH_USD ? sum + line.debit - line.credit : sum),
      0,
    );
    const dollars = Math.abs(read(input.usd));
    let party = clean(input.party);
    if (lines.some((line) => line.account === RECEIVABLES)) {
      if (!party) throw new LedgerError("اكتب اسم الزبون في «اسم الطرف» ليُحسب المبلغ على حسابه.");
      party = knownName(customerAccounts(ledger).map((item) => item.name), party);
    }
    const note = clean(input.note);
    const { ledger: next, entry } = addEntry(ledger, {
      draft: {
        date: clean(input.date),
        memo: clean(input.memo),
        kind: "manual",
        lines,
        key: clean(key, 40),
        ...(dollarCost !== 0 && dollars > 0
          ? {
              usd: Math.sign(dollarCost) * dollars,
              rate: round2(Math.abs(dollarCost) / dollars),
            }
          : {}),
        ...(party ? { party } : {}),
        ...(note ? { note } : {}),
      },
    });
    return { ledger: next, message: savedAs(entry) };
  });
}

export async function cancelEntry(entryId: number): Promise<ActionResult> {
  return change((ledger) => {
    const target = ledger.entries.find((entry) => entry.id === entryId);
    if (target?.kind === "salary") {
      throw new LedgerError("هذه دفعة راتب. احذفها من صفحة الموظفين ليبقى السجلان متطابقين.");
    }
    const { ledger: next, entry } = reverseEntry(ledger, entryId, todayInSyria());
    return { ledger: next, message: `أُلغي أثر القيد ${entryId} بقيد التصحيح رقم ${entry.id}.` };
  });
}

export async function addAccount(
  parentCode: string,
  name: string,
  help: string,
): Promise<ActionResult> {
  return change((ledger) => {
    const chart = fullChart(ledger.accounts);
    const parent = chart.find((item) => item.code === parentCode && item.group);
    const title = clean(name, 60);
    if (!parent) throw new LedgerError("اختر القسم الذي يتبع له الحساب.");
    if (title.length < 2) throw new LedgerError("اكتب اسم الحساب.");
    if (chart.some((item) => item.name === title)) {
      throw new LedgerError("يوجد حساب بهذا الاسم.");
    }
    const code = nextAccountCode(chart, parent);
    if (!code) throw new LedgerError("لا توجد أرقام متاحة في هذا القسم.");
    return {
      ledger: {
        ...ledger,
        accounts: [
          ...ledger.accounts,
          {
            code,
            name: title,
            type: parent.type,
            parent: parent.code,
            help: clean(help, 160) || "حساب أضافته الإدارة.",
            custom: true,
          },
        ],
      },
      message: `أُضيف الحساب ${code} «${title}».`,
    };
  });
}

export async function saveTemplate(
  name: string,
  memo: string,
  lines: { account: string; side: "debit" | "credit" }[],
): Promise<ActionResult> {
  return change((ledger) => {
    const title = clean(name, 60);
    if (!title) throw new LedgerError("اكتب اسم القالب.");
    const codes = new Set(fullChart(ledger.accounts).filter((a) => !a.group).map((a) => a.code));
    const kept = lines
      .filter((line) => codes.has(line.account))
      .slice(0, 20)
      .map((line) => ({
        account: line.account,
        side: line.side === "credit" ? ("credit" as const) : ("debit" as const),
      }));
    if (kept.length < 2) throw new LedgerError("اختر حسابين على الأقل قبل حفظ القالب.");
    return {
      ledger: {
        ...ledger,
        templates: [
          // Saving under the same name replaces the old one.
          ...ledger.templates.filter((template) => template.name !== title),
          { id: `c-${ledger.version}`, name: title, memo: clean(memo), lines: kept },
        ],
      },
      message: `حُفظ القالب «${title}».`,
    };
  });
}

export async function deleteTemplate(id: string): Promise<ActionResult> {
  return change((ledger) => ({
    ledger: {
      ...ledger,
      templates: ledger.templates.filter((template) => template.id !== id),
    },
    message: "حُذف القالب.",
  }));
}

export async function saveLedgerSettings(
  rate: string,
  batches: string,
): Promise<ActionResult> {
  return change((ledger) => {
    const depreciation_rate = parseNumber(clean(rate));
    const batches_per_year = clean(batches) ? parseNumber(clean(batches)) : 0;
    if (!(depreciation_rate >= 0 && depreciation_rate <= 100)) {
      throw new LedgerError("نسبة الإهلاك يجب أن تكون بين ٠ و١٠٠.");
    }
    if (!Number.isInteger(batches_per_year) || batches_per_year < 0) {
      throw new LedgerError("عدد العيارات يجب أن يكون عدداً صحيحاً.");
    }
    return {
      ledger: { ...ledger, settings: { depreciation_rate, batches_per_year } },
      message: "حُفظت الإعدادات.",
    };
  });
}
