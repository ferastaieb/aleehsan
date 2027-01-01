"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import EntryLines from "@/components/accounts/EntryLines";
import { LedgerError } from "@/lib/accounting/engine";
import {
  OPERATIONS,
  buildOperation,
  type Field,
  type OperationContext,
  type OperationId,
  type Values,
} from "@/lib/accounting/operations";
import { formatMoney } from "@/lib/format";

import { runOperation } from "./actions";
import { inputClass, newKey, primaryButton, secondaryButton } from "./ui";

type OperationFormProps = {
  id: OperationId;
  context: OperationContext;
  /** Answers already known, e.g. which batch was clicked. */
  preset: Values;
  accountNames: [string, string][];
  onClose: () => void;
  onSaved: (message: string) => void;
};

/** Typed answers plus the suggested ones for fields left untouched. */
function resolve(fields: Field[], context: OperationContext, typed: Values): Values {
  const values = { ...typed };
  for (const field of fields) {
    if (values[field.name] === undefined) {
      values[field.name] = field.initial?.(context, values) ?? "";
    }
  }
  return values;
}

const NEW_NAME = "+";

/** Known names come from a list, so one customer is not spelt two ways. */
function CustomerInput({
  id,
  names,
  value,
  describedBy,
  onChange,
}: {
  id: string;
  names: string[];
  value: string;
  describedBy?: string;
  onChange: (value: string) => void;
}) {
  const [typing, setTyping] = useState(
    names.length === 0 || (value !== "" && !names.includes(value)),
  );
  return (
    <div className="grid gap-3">
      {names.length > 0 ? (
        <select
          id={id}
          className={inputClass}
          aria-describedby={describedBy}
          value={typing ? NEW_NAME : value}
          onChange={(event) => {
            const isNew = event.target.value === NEW_NAME;
            setTyping(isNew);
            onChange(isNew ? "" : event.target.value);
          }}
        >
          <option value="">اختر...</option>
          <option value={NEW_NAME}>+ اسم جديد</option>
          {names.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      ) : null}
      {typing ? (
        <input
          id={names.length > 0 ? `${id}-new` : id}
          className={inputClass}
          aria-label={names.length > 0 ? "الاسم الجديد" : undefined}
          aria-describedby={describedBy}
          placeholder="اكتب الاسم"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="off"
        />
      ) : null}
    </div>
  );
}

function FieldInput({
  field,
  context,
  values,
  onChange,
}: {
  field: Field;
  context: OperationContext;
  values: Values;
  onChange: (value: string) => void;
}) {
  const id = `op-${field.name}`;
  const hint = field.hint?.(context, values);
  const shared = {
    id,
    className: inputClass,
    value: values[field.name],
    "aria-describedby": hint ? `${id}-hint` : undefined,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      onChange(event.target.value),
  };

  if (field.type === "choice") {
    return (
      <fieldset>
        <legend className="mb-2 font-medium">{field.label}</legend>
        <div className="flex flex-wrap gap-2">
          {field.options?.map((option) => (
            <label
              key={option.value}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-brand-ink/25 bg-white px-4 has-checked:border-brand-dark has-checked:bg-brand-lime"
            >
              <input
                type="radio"
                name={id}
                value={option.value}
                checked={values[field.name] === option.value}
                onChange={() => onChange(option.value)}
                className="h-4 w-4 accent-brand-dark"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  if (field.type === "staff") {
    const chosen = new Set(values[field.name].split(",").filter(Boolean));
    return (
      <fieldset aria-describedby={hint ? `${id}-hint` : undefined}>
        <legend className="mb-2 font-medium">{field.label}</legend>
        <div className="flex flex-wrap gap-2">
          {context.staff.map((person) => (
            <label
              key={person.id}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-brand-ink/25 bg-white px-4 has-checked:border-brand-dark has-checked:bg-brand-lime"
            >
              <input
                type="checkbox"
                name={id}
                value={person.id}
                checked={chosen.has(String(person.id))}
                onChange={(event) => {
                  if (event.target.checked) chosen.add(String(person.id));
                  else chosen.delete(String(person.id));
                  onChange([...chosen].join(","));
                }}
                className="h-4 w-4 accent-brand-dark"
              />
              {person.name}
            </label>
          ))}
        </div>
        {hint ? (
          <p id={`${id}-hint`} className="mt-1.5 text-sm text-brand-ink/75">{hint}</p>
        ) : null}
      </fieldset>
    );
  }

  const lists: Partial<Record<Field["type"], { value: string; label: string }[]>> = {
    product: context.products.map((item) => ({ value: String(item.id), label: item.name })),
    batch: context.openBatches.map((item) => ({ value: String(item.id), label: item.name })),
    debtor: context.customers
      .filter((item) => item.due > 0)
      .map((item) => ({ value: item.name, label: `${item.name}، عليه ${formatMoney(item.due)}` })),
    year: context.years.map((item) => ({ value: String(item.year), label: String(item.year) })),
  };
  const list = lists[field.type];

  return (
    <div>
      <label htmlFor={id} className="mb-2 block font-medium">
        {field.label}
        {field.optional ? <span className="font-normal text-brand-ink/65"> (اختياري)</span> : null}
      </label>
      {field.type === "customer" ? (
        <CustomerInput
          id={id}
          names={context.customers.map((item) => item.name)}
          value={values[field.name]}
          describedBy={shared["aria-describedby"]}
          onChange={onChange}
        />
      ) : list ? (
        <select {...shared}>
          <option value="">{list.length > 0 ? "اختر..." : "لا يوجد ما تختاره بعد"}</option>
          {list.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...shared}
          type={field.type === "date" ? "date" : "text"}
          inputMode={
            field.type === "money" ? "decimal" : field.type === "count" ? "numeric" : undefined
          }
          max={field.type === "date" ? context.today : undefined}
          autoComplete="off"
        />
      )}
      {hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-brand-ink/75">{hint}</p>
      ) : null}
    </div>
  );
}

export default function OperationForm({
  id,
  context,
  preset,
  accountNames,
  onClose,
  onSaved,
}: OperationFormProps) {
  const operation = OPERATIONS.find((item) => item.id === id)!;
  const router = useRouter();
  const [typed, setTyped] = useState<Values>(preset);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const key = useRef(newKey());

  const values = resolve(
    operation.steps.flatMap((item) => item.fields),
    context,
    typed,
  );
  const isReview = step === operation.steps.length;

  let built: ReturnType<typeof buildOperation> | null = null;
  let problem: string | null = null;
  if (isReview || step === operation.steps.length - 1) {
    try {
      built = buildOperation(context, id, values);
    } catch (cause) {
      if (!(cause instanceof LedgerError)) throw cause;
      problem = cause.message;
    }
  }

  const next = () => {
    const missing = operation.steps[step].fields.find(
      (field) =>
        !field.optional && (field.when?.(values, context) ?? true) && !values[field.name].trim(),
    );
    const message = missing ? `أكمل «${missing.label}».` : problem;
    setError(message);
    if (!message) setStep(step + 1);
  };

  const save = () =>
    startSaving(async () => {
      try {
        const result = await runOperation(id, values, key.current);
        if (result.ok) {
          onSaved(result.message);
          router.refresh();
        } else {
          setError(result.error);
        }
      } catch {
        setError("انقطع الاتصال. اضغط «حفظ» مرة أخرى، ولن تُسجَّل العملية مرتين.");
      }
    });

  const total = operation.steps.length + 1;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (isReview) save();
        else next();
      }}
      className="rounded-2xl bg-brand-ivory p-5 md:p-8"
    >
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold">{operation.title}</h2>
          <p className="mt-1 text-brand-ink/75">
            {`الخطوة ${(step + 1).toLocaleString("ar-SA")} من ${total.toLocaleString("ar-SA")}: `}
            {isReview ? "راجع ثم احفظ" : operation.steps[step].title}
          </p>
        </div>
        <button type="button" onClick={onClose} className="min-h-11 px-2 font-medium underline underline-offset-4">
          إلغاء
        </button>
      </div>
      <div className="mb-7 flex gap-2" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-brand-dark" : "bg-brand-ink/15"}`}
          />
        ))}
      </div>

      {isReview && built ? (
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-xl bg-white p-5">
            <h3 className="mb-2 font-bold">ماذا سيحدث؟</h3>
            <ul className="grid gap-2">
              {built.plain.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-white p-5">
            <h3 className="mb-2 font-bold">القيد المحاسبي: {built.draft.memo}</h3>
            <EntryLines lines={built.draft.lines} names={new Map(accountNames)} usd={built.draft.usd} rate={built.draft.rate} />
          </div>
        </div>
      ) : !isReview ? (
        <div className="grid max-w-2xl gap-6">
          {operation.steps[step].fields
            .filter((field) => field.when?.(values, context) ?? true)
            .map((field) => (
              <FieldInput
                key={field.name}
                field={field}
                context={context}
                values={values}
                onChange={(value) => {
                  setError(null);
                  setTyped((current) => ({ ...current, [field.name]: value }));
                }}
              />
            ))}
        </div>
      ) : null}

      {error ?? (isReview ? problem : null) ? (
        <p role="alert" className="mt-6 rounded-xl bg-red-50 px-4 py-3 font-medium text-red-800">
          {error ?? problem}
        </p>
      ) : null}

      <div className="mt-7 flex flex-wrap gap-3">
        <button type="submit" className={primaryButton} disabled={saving}>
          {isReview ? (saving ? "جاري الحفظ..." : "حفظ") : "التالي"}
        </button>
        {step > 0 ? (
          <button
            type="button"
            className={secondaryButton}
            disabled={saving}
            onClick={() => {
              setError(null);
              setStep(step - 1);
            }}
          >
            رجوع
          </button>
        ) : null}
      </div>
    </form>
  );
}
