"use client";

import { useRef, useState } from "react";

import { formatDay } from "@/lib/employees";
import { formatPieces } from "@/lib/format";
import type { Recipe } from "@/lib/types";

import { Result, useAction } from "../accounting/SmallForms";
import { inputClass, newKey, primaryButton, secondaryButton } from "../accounting/ui";
import { deleteRecipe, saveRecipe } from "./actions";

type RecipeDeskProps = { recipes: Recipe[] };

export default function RecipeDesk({ recipes }: RecipeDeskProps) {
  const { result, pending, run } = useAction();
  const [editing, setEditing] = useState<Recipe | "new" | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  if (editing) {
    return (
      <RecipeForm
        recipe={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={(name) => {
          setEditing(null);
          setSaved(`حُفظت خلطة «${name}».`);
        }}
      />
    );
  }

  return (
    <>
      {saved ? (
        <p role="status" className="mb-6 rounded-xl bg-brand-lime px-5 py-4 font-bold">{saved}</p>
      ) : null}
      <button type="button" className={primaryButton} onClick={() => setEditing("new")}>
        إضافة خلطة
      </button>
      <Result result={result} />
      {recipes.length === 0 ? (
        <p className="mt-6 rounded-2xl bg-brand-ivory p-6">لا توجد خلطات بعد.</p>
      ) : (
        <ul className="mt-6 grid items-start gap-5 md:grid-cols-2">
          {recipes.map((recipe) => (
            <li key={recipe.id} className="rounded-2xl border border-brand-sand p-5 md:p-6">
              <h2 className="text-2xl font-bold">{recipe.name}</h2>
              <p className="text-[15px] text-brand-ink/75">
                {recipe.pieces > 0 ? `العيار يعطي ${formatPieces(recipe.pieces)} · ` : ""}
                آخر تعديل {formatDay(recipe.updated_at.slice(0, 10))}
              </p>
              <dl className="mt-4 divide-y divide-brand-sand border-y border-brand-sand">
                {recipe.ingredients.map((item, index) => (
                  <div key={index} className="flex justify-between gap-4 py-2.5">
                    <dt>{item.name}</dt>
                    <dd className="font-bold">{item.amount}</dd>
                  </div>
                ))}
              </dl>
              {recipe.method ? <p className="mt-4 whitespace-pre-line">{recipe.method}</p> : null}
              <div className="mt-4 flex gap-5">
                <button
                  type="button"
                  className="min-h-11 font-medium underline underline-offset-4"
                  onClick={() => {
                    setSaved(null);
                    setEditing(recipe);
                  }}
                >
                  تعديل
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className="min-h-11 font-medium text-red-700 underline underline-offset-4 disabled:opacity-60"
                  onClick={() => {
                    if (window.confirm(`حذف خلطة «${recipe.name}» نهائياً؟ لا يمكن استرجاعها.`)) {
                      setSaved(null);
                      run(() => deleteRecipe(recipe.id));
                    }
                  }}
                >
                  حذف
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

type Row = { key: number; name: string; amount: string };

function RecipeForm({
  recipe,
  onClose,
  onSaved,
}: {
  recipe: Recipe | null;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const { result, pending, run } = useAction();
  const key = useRef(newKey());
  const [name, setName] = useState(recipe?.name ?? "");
  const [pieces, setPieces] = useState(recipe?.pieces ? String(recipe.pieces) : "");
  const [method, setMethod] = useState(recipe?.method ?? "");
  const [rows, setRows] = useState<Row[]>(() => {
    const known = recipe?.ingredients ?? Array.from({ length: 4 }, () => ({ name: "", amount: "" }));
    return known.map((item, index) => ({ ...item, key: index }));
  });
  const nextKey = useRef(rows.length);
  const change = (target: number, edit: Partial<Row>) =>
    setRows(rows.map((row) => (row.key === target ? { ...row, ...edit } : row)));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () =>
            saveRecipe(
              recipe?.id ?? null,
              { name, pieces, method, ingredients: rows.map((row) => ({ name: row.name, amount: row.amount })) },
              key.current,
            ),
          () => onSaved(name.trim()),
        );
      }}
      className="rounded-2xl bg-brand-ivory p-5 md:p-8"
    >
      <h2 className="mb-5 text-3xl font-bold">{recipe ? "تعديل الخلطة" : "خلطة جديدة"}</h2>
      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <div>
          <label htmlFor="rc-name" className="mb-2 block font-medium">اسم الخلطة</label>
          <input id="rc-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} autoComplete="off" />
        </div>
        <div>
          <label htmlFor="rc-pieces" className="mb-2 block font-medium">
            كم قطعة يعطي العيار؟ <span className="font-normal text-brand-ink/65">(اختياري)</span>
          </label>
          <input id="rc-pieces" inputMode="numeric" value={pieces} onChange={(e) => setPieces(e.target.value)} className={inputClass} autoComplete="off" />
        </div>
      </div>

      <fieldset className="mt-6">
        <legend className="mb-2 text-lg font-bold">المقادير</legend>
        <ul className="grid gap-3">
          {rows.map((row, index) => (
            <li key={row.key} className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)_auto] gap-2">
              <input
                aria-label={`المادة ${index + 1}`}
                placeholder="المادة"
                maxLength={80}
                value={row.name}
                onChange={(e) => change(row.key, { name: e.target.value })}
                className={inputClass}
                autoComplete="off"
              />
              <input
                aria-label={`مقدار المادة ${index + 1}`}
                placeholder="المقدار"
                maxLength={60}
                value={row.amount}
                onChange={(e) => change(row.key, { amount: e.target.value })}
                className={inputClass}
                autoComplete="off"
              />
              <button
                type="button"
                aria-label={`حذف السطر ${index + 1}`}
                disabled={rows.length <= 1}
                onClick={() => setRows(rows.filter((item) => item.key !== row.key))}
                className="grid h-12 w-12 place-items-center rounded-xl text-red-700 hover:bg-white disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="mt-2 min-h-11 font-bold underline underline-offset-4"
          onClick={() => setRows([...rows, { key: nextKey.current++, name: "", amount: "" }])}
        >
          إضافة مادة
        </button>
      </fieldset>

      <div className="mt-5">
        <label htmlFor="rc-method" className="mb-2 block font-medium">
          الطريقة والملاحظات <span className="font-normal text-brand-ink/65">(اختياري)</span>
        </label>
        <textarea id="rc-method" rows={6} maxLength={5000} value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass} />
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button type="submit" className={primaryButton} disabled={pending}>
          {pending ? "جاري الحفظ..." : "حفظ الخلطة"}
        </button>
        <button type="button" className={secondaryButton} disabled={pending} onClick={onClose}>إلغاء</button>
      </div>
      {result && !result.ok ? <Result result={result} /> : null}
    </form>
  );
}
