"use server";

import { LedgerError } from "@/lib/accounting/engine";
import { updateWorkshop } from "@/lib/db";
import { nextId, readRecipe, type RecipeInput } from "@/lib/workshop";

import { adminAction } from "../adminAction";

/** Saves a new recipe when `id` is null. */
export async function saveRecipe(id: number | null, input: RecipeInput, key: string) {
  return adminAction(async () => {
    const recipe = { ...readRecipe(input), updated_at: new Date().toISOString() };
    await updateWorkshop((workshop) => {
      const { recipes } = workshop;
      if (recipes.some((item) => item.name === recipe.name && item.id !== id && item.key !== key)) {
        throw new LedgerError("توجد خلطة بهذا الاسم. اختر اسماً آخر.");
      }
      if (id === null) {
        if (recipes.some((item) => item.key === key)) return workshop;
        return {
          ...workshop,
          recipes: [...recipes, { ...recipe, id: nextId(recipes), key: String(key).slice(0, 40) }],
        };
      }
      if (!recipes.some((item) => item.id === id)) throw new LedgerError("هذه الخلطة حُذفت.");
      return {
        ...workshop,
        recipes: recipes.map((item) => (item.id === id ? { ...item, ...recipe } : item)),
      };
    });
    return `حُفظت خلطة «${recipe.name}».`;
  });
}

export async function deleteRecipe(id: number) {
  return adminAction(async () => {
    await updateWorkshop((workshop) => ({
      ...workshop,
      recipes: workshop.recipes.filter((item) => item.id !== id),
    }));
    return "حُذفت الخلطة.";
  });
}
