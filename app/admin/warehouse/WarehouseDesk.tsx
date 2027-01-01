"use client";

import { useRef, useState } from "react";

import { EQUIPMENT_PAYMENTS } from "@/lib/accounting/operations";
import { formatMoney, formatWhole } from "@/lib/format";

import { Result, useAction } from "../accounting/SmallForms";
import { inputClass, newKey, primaryButton, secondaryButton } from "../accounting/ui";
import { addEquipment, deleteEquipment, importEquipment, saveEquipment } from "./actions";

type Item = {
  id: number;
  name: string;
  qty: number;
  note: string;
  entry: number | null;
  price: number;
  cancelled: boolean;
};

type WarehouseDeskProps = { equipment: Item[]; unlisted: number; today: string };

export default function WarehouseDesk({ equipment, unlisted, today }: WarehouseDeskProps) {
  const { result, pending, run } = useAction();
  return (
    <div className="grid gap-10">
      <AddForm today={today} />
      <section>
        <h2 className="mb-4 text-2xl font-bold">
          المعدات الموجودة{equipment.length > 0 ? ` (${formatWhole(equipment.length)})` : ""}
        </h2>
        {unlisted > 0 ? (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-brand-sand p-5">
            <p>
              في الدفتر معدات مشتراة ليست في هذه القائمة، وعددها {formatWhole(unlisted)}.
              إضافتها لا تسجّل أي قيد جديد.
            </p>
            <button type="button" className={secondaryButton} disabled={pending} onClick={() => run(importEquipment)}>
              {pending ? "جاري الإضافة..." : "أضفها إلى القائمة"}
            </button>
          </div>
        ) : null}
        <Result result={result} />
        {equipment.length > 0 ? (
          <ul className="mt-4 divide-y divide-brand-sand rounded-2xl border border-brand-sand">
            {equipment.map((item) => (
              <EquipmentRow key={item.id} item={item} remove={() => run(() => deleteEquipment(item.id))} />
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl bg-brand-ivory p-6">لا توجد معدات في القائمة بعد.</p>
        )}
      </section>
    </div>
  );
}

function AddForm({ today }: { today: string }) {
  const empty = { name: "", qty: "1", note: "", price: "", pay: "cash", party: "", date: today };
  const { result, pending, run } = useAction();
  const [form, setForm] = useState(empty);
  const [priced, setPriced] = useState(false);
  const key = useRef(newKey());
  const field = (name: keyof typeof empty) => ({
    id: `eq-${name}`,
    value: form[name],
    className: inputClass,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: event.target.value }),
  });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () => addEquipment({ ...form, price: priced ? form.price : "" }, key.current),
          () => {
            key.current = newKey();
            setForm(empty);
            setPriced(false);
          },
        );
      }}
      className="rounded-2xl bg-brand-ivory p-5 md:p-7"
    >
      <h2 className="mb-4 text-2xl font-bold">إضافة معدّة</h2>
      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <div>
          <label htmlFor="eq-name" className="mb-2 block font-medium">الاسم</label>
          <input {...field("name")} required maxLength={80} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="eq-qty" className="mb-2 block font-medium">العدد</label>
          <input {...field("qty")} required inputMode="numeric" autoComplete="off" />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="eq-note" className="mb-2 block font-medium">
            ملاحظة <span className="font-normal text-brand-ink/65">(اختياري)</span>
          </label>
          <input {...field("note")} maxLength={300} autoComplete="off" />
        </div>
      </div>

      <label className="mt-5 inline-flex min-h-12 cursor-pointer items-center gap-3 font-medium">
        <input
          type="checkbox"
          checked={priced}
          onChange={(event) => setPriced(event.target.checked)}
          className="h-5 w-5 accent-brand-dark"
        />
        أدخل السعر وسجّله في المحاسبة الآن
      </label>

      {priced ? (
        <div className="mt-3 grid gap-5 rounded-xl bg-white p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="eq-price" className="mb-2 block font-medium">السعر الكامل لكل القطع</label>
              <input {...field("price")} required inputMode="decimal" autoComplete="off" aria-describedby="eq-price-hint" />
              <p id="eq-price-hint" className="mt-1.5 text-sm text-brand-ink/75">
                بالليرة الجديدة: احذف صفرين من السعر القديم.
              </p>
            </div>
            <div>
              <label htmlFor="eq-date" className="mb-2 block font-medium">التاريخ</label>
              <input {...field("date")} type="date" required max={today} />
            </div>
          </div>
          <fieldset>
            <legend className="mb-2 font-medium">من أين دُفع؟</legend>
            <div className="flex flex-wrap gap-2">
              {EQUIPMENT_PAYMENTS.map(([value, label]) => (
                <label
                  key={value}
                  className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-brand-ink/25 bg-white px-4 has-checked:border-brand-dark has-checked:bg-brand-lime"
                >
                  <input
                    type="radio"
                    name="eq-pay"
                    value={value}
                    checked={form.pay === value}
                    onChange={() => setForm({ ...form, pay: value })}
                    className="h-4 w-4 accent-brand-dark"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          {form.pay === "credit" ? (
            <div>
              <label htmlFor="eq-party" className="mb-2 block font-medium">
                اسم المورد <span className="font-normal text-brand-ink/65">(خاص بالإدارة)</span>
              </label>
              <input {...field("party")} maxLength={80} autoComplete="off" />
            </div>
          ) : null}
          <p className="text-[15px] text-brand-ink/75">
            يظهر اسم المعدّة وسعرها في دفتر الحسابات العام. ويبقى استهلاكها نسبة صغيرة على كل عيار.
          </p>
        </div>
      ) : null}

      <button type="submit" className={`${primaryButton} mt-5`} disabled={pending}>
        {pending ? "جاري الحفظ..." : priced ? "إضافة وتسجيل السعر" : "إضافة"}
      </button>
      <Result result={result} />
    </form>
  );
}

function EquipmentRow({ item, remove }: { item: Item; remove: () => void }) {
  const { result, pending, run } = useAction();
  const [draft, setDraft] = useState<{ name: string; qty: string; note: string } | null>(null);

  if (draft) {
    return (
      <li className="p-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(() => saveEquipment(item.id, draft), () => setDraft(null));
          }}
          className="grid gap-3 md:grid-cols-[2fr_1fr_2fr]"
        >
          <input aria-label="الاسم" required maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className={inputClass} />
          <input aria-label="العدد" required inputMode="numeric" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value })} className={inputClass} />
          <input aria-label="ملاحظة" placeholder="ملاحظة" maxLength={300} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} className={inputClass} />
          <div className="flex flex-wrap gap-3 md:col-span-3">
            <button type="submit" className={primaryButton} disabled={pending}>
              {pending ? "جاري الحفظ..." : "حفظ"}
            </button>
            <button type="button" className={secondaryButton} disabled={pending} onClick={() => setDraft(null)}>إلغاء</button>
          </div>
        </form>
        {result && !result.ok ? <Result result={result} /> : null}
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 p-5">
      <div className="min-w-0">
        <h3 className="text-lg font-bold">
          {item.name}
          {item.qty > 1 ? <span className="font-normal"> × {formatWhole(item.qty)}</span> : null}
        </h3>
        <p className="text-[15px] text-brand-ink/75">
          {item.entry === null
            ? "بدون سعر، ولا تدخل في الحسابات"
            : item.cancelled
              ? `أُلغي قيد سعرها (${item.entry})`
              : `${formatMoney(item.price)}، القيد ${item.entry}`}
          {item.note ? ` · ${item.note}` : ""}
        </p>
      </div>
      <div className="flex gap-5">
        <button
          type="button"
          className="min-h-11 font-medium underline underline-offset-4"
          onClick={() => setDraft({ name: item.name, qty: String(item.qty), note: item.note })}
        >
          تعديل
        </button>
        <button
          type="button"
          className="min-h-11 font-medium text-red-700 underline underline-offset-4"
          onClick={() => {
            const books =
              item.entry !== null && !item.cancelled
                ? `\nسعرها يبقى في الحسابات. لإلغائه استعمل القيد ${item.entry} في «سجل القيود».`
                : "";
            if (window.confirm(`حذف «${item.name}» من القائمة؟${books}`)) remove();
          }}
        >
          حذف
        </button>
      </div>
    </li>
  );
}
