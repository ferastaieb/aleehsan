import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { hasOwnPassword, isAdmin } from "@/lib/auth";
import { loadWorkshop } from "@/lib/db";

import AdminHeader from "../AdminHeader";
import RecipeDesk from "./RecipeDesk";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "الخلطات", robots: { index: false } };

export default async function RecipesPage() {
  if (!(await isAdmin())) {
    redirect(`/admin?next=${encodeURIComponent("/admin/recipes")}`);
  }
  const { recipes } = await loadWorkshop();

  return (
    <>
      <AdminHeader
        current="/admin/recipes"
        title="الخلطات"
        intro="مقادير كل عيار وطريقة عمله. لا تظهر في أي صفحة عامة، ولا يراها إلا من يدخل لوحة الإدارة."
      />
      <main className="mx-auto max-w-5xl px-5 py-8 md:px-6">
        {hasOwnPassword ? null : (
          <p role="alert" className="mb-8 rounded-xl bg-red-50 px-5 py-4 font-medium text-red-800">
            لا تكتب الخلطة السرية هنا قبل تغيير كلمة مرور الإدارة. الكلمة الحالية منشورة في كود
            الموقع المفتوح، ويمكن لأي شخص أن يدخل بها ويقرأ هذه الصفحة.
          </p>
        )}
        <RecipeDesk
          recipes={recipes.map(({ id, name, pieces, ingredients, method, updated_at }) => ({
            id, name, pieces, ingredients, method, updated_at,
          }))}
        />
      </main>
    </>
  );
}
