import { EQUIPMENT } from "./accounting/chart";
import { LedgerError, round2 } from "./accounting/engine";
import type { Entry, Ledger } from "./accounting/types";
import { parseNumber } from "./format";
import type { Equipment, Recipe } from "./types";

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

const wholeNumber = (value: unknown, label: string) => {
  const number = parseNumber(value);
  if (!Number.isInteger(number) || number < 1 || number > 1_000_000) {
    throw new LedgerError(`${label} يجب أن يكون عدداً صحيحاً أكبر من صفر.`);
  }
  return number;
};

export const nextId = (items: { id: number }[]) =>
  items.reduce((max, item) => Math.max(max, item.id), 0) + 1;

export type EquipmentInput = { name: string; qty: string; note: string };

export function readEquipment(input: EquipmentInput): Pick<Equipment, "name" | "qty" | "note"> {
  const name = text(input.name, 80);
  if (!name) throw new LedgerError("اكتب اسم المعدّة.");
  return { name, qty: wholeNumber(input.qty, "العدد"), note: text(input.note, 300) };
}

/** What the books say the equipment in this entry cost. */
export const priceIn = (entry: Entry | undefined) =>
  round2((entry?.lines ?? []).reduce(
    (sum, line) => (line.account === EQUIPMENT ? sum + line.debit : sum),
    0,
  ));

/** Equipment bought in the books that the list does not show yet. */
export function unlistedEquipment(ledger: Ledger, equipment: Equipment[]): Entry[] {
  const listed = new Set(equipment.map((item) => item.entry));
  return ledger.entries.filter(
    (entry) =>
      entry.kind !== "reversal" &&
      entry.reversed_by === undefined &&
      !listed.has(entry.id) &&
      priceIn(entry) > 0,
  );
}

export const equipmentName = (entry: Entry) =>
  entry.memo
    .replace(/^(شراء معدات|رصيد افتتاحي: معدات موجودة من قبل): /, "")
    .slice(0, 80);

export type RecipeInput = {
  name: string;
  pieces: string;
  ingredients: { name: string; amount: string }[];
  method: string;
};

export function readRecipe(
  input: RecipeInput,
): Pick<Recipe, "name" | "pieces" | "ingredients" | "method"> {
  const name = text(input.name, 80);
  if (!name) throw new LedgerError("اكتب اسم الخلطة.");
  const ingredients = input.ingredients
    .slice(0, 60)
    .map((item) => ({ name: text(item.name, 80), amount: text(item.amount, 60) }))
    .filter((item) => item.name || item.amount);
  const incomplete = ingredients.find((item) => !item.name || !item.amount);
  if (incomplete) {
    throw new LedgerError(
      incomplete.name ? `اكتب مقدار «${incomplete.name}».` : `اكتب اسم المادة التي مقدارها «${incomplete.amount}».`,
    );
  }
  if (ingredients.length === 0) throw new LedgerError("أضف مادة واحدة على الأقل مع مقدارها.");
  return {
    name,
    pieces: text(input.pieces, 20) ? wholeNumber(input.pieces, "عدد القطع") : 0,
    ingredients,
    method: text(input.method, 5000),
  };
}
