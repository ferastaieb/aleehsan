"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  addAccount,
  cancelEntry,
  saveLedgerSettings,
  type ActionResult,
} from "./actions";
import { inputClass, primaryButton } from "./ui";

export function useAction() {
  const router = useRouter();
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      try {
        const outcome = await action();
        setResult(outcome);
        if (outcome.ok) {
          after?.();
          router.refresh();
        }
      } catch {
        setResult({ ok: false, error: "انقطع الاتصال. أعد المحاولة." });
      }
    });
  return { result, pending, run };
}

export function Result({ result }: { result: ActionResult | null }) {
  if (!result) return null;
  return (
    <p
      role={result.ok ? "status" : "alert"}
      className={`mt-3 rounded-xl px-4 py-3 font-medium ${result.ok ? "bg-brand-lime" : "bg-red-50 text-red-800"}`}
    >
      {result.ok ? result.message : result.error}
    </p>
  );
}

export function CancelEntryButton({ id, memo }: { id: number; memo: string }) {
  const { result, pending, run } = useAction();
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(`إلغاء أثر القيد ${id} «${memo}»؟ سيُسجَّل قيد تصحيح معاكس، ويبقى الاثنان في الدفتر.`)) {
            run(() => cancelEntry(id));
          }
        }}
        className="min-h-11 font-medium text-red-700 underline underline-offset-4 disabled:opacity-60"
      >
        {pending ? "جاري الإلغاء..." : "إلغاء بقيد تصحيح"}
      </button>
      {result && !result.ok ? <Result result={result} /> : null}
    </div>
  );
}

export function AddAccountForm({ groups }: { groups: { code: string; name: string }[] }) {
  const { result, pending, run } = useAction();
  const [form, setForm] = useState({ parent: "5", name: "", help: "" });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => addAccount(form.parent, form.name, form.help),
          () => setForm({ ...form, name: "", help: "" }),
        );
      }}
      className="rounded-2xl bg-brand-ivory p-5 md:p-7"
    >
      <h2 className="mb-4 text-2xl font-bold">إضافة حساب</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="acc-parent" className="mb-2 block font-medium">يتبع إلى</label>
          <select id="acc-parent" value={form.parent} onChange={(e) => setForm({ ...form, parent: e.target.value })} className={inputClass}>
            {groups.map((group) => (
              <option key={group.code} value={group.code}>{group.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="acc-name" className="mb-2 block font-medium">اسم الحساب</label>
          <input id="acc-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="acc-help" className="mb-2 block font-medium">شرح بسيط للزوار (اختياري)</label>
          <input id="acc-help" value={form.help} onChange={(e) => setForm({ ...form, help: e.target.value })} className={inputClass} />
        </div>
      </div>
      <button type="submit" disabled={pending} className={`${primaryButton} mt-5`}>
        {pending ? "جاري الإضافة..." : "إضافة الحساب"}
      </button>
      <Result result={result} />
    </form>
  );
}

export function SettingsForm({ rate, batches }: { rate: number; batches: number }) {
  const { result, pending, run } = useAction();
  const [form, setForm] = useState({
    rate: String(rate),
    batches: batches > 0 ? String(batches) : "",
  });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveLedgerSettings(form.rate, form.batches));
      }}
      className="rounded-2xl bg-brand-ivory p-5 md:p-7"
    >
      <h2 className="text-2xl font-bold">استهلاك المعدات</h2>
      <p className="mb-5 mt-1 text-brand-ink/75">
        تنقص قيمة الفرن كل سنة. يوزّع النظام هذا النقص على العيارات ليظهر في
        تكلفة القطعة.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="set-rate" className="mb-2 block font-medium">نسبة الإهلاك في السنة (٪)</label>
          <input id="set-rate" inputMode="decimal" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label htmlFor="set-batches" className="mb-2 block font-medium">كم عياراً تعملون في السنة تقريباً؟</label>
          <input id="set-batches" inputMode="numeric" value={form.batches} onChange={(e) => setForm({ ...form, batches: e.target.value })} className={inputClass} />
        </div>
      </div>
      <button type="submit" disabled={pending} className={`${primaryButton} mt-5`}>
        {pending ? "جاري الحفظ..." : "حفظ الإعدادات"}
      </button>
      <Result result={result} />
    </form>
  );
}
