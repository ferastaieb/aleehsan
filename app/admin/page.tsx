/* eslint-disable @next/next/no-img-element */
import Link from "next/link";

import { isAdmin } from "@/lib/auth";
import { getDashboardData } from "@/lib/data";
import { loadDetails } from "@/lib/db";
import type { GalleryItem } from "@/lib/types";

import AdminSaveButton from "./AdminSaveButton";
import ConfirmSubmitButton from "./ConfirmSubmitButton";
import {
  addDetailEntry,
  addGalleryItem,
  addProduct,
  addStory,
  deleteDetailEntry,
  deleteGalleryItem,
  deleteProduct,
  deleteStory,
  loginAdmin,
  logoutAdmin,
  updateAdminData,
} from "./actions";
import SavedToast from "./SavedToast";

export const dynamic = "force-dynamic";

type AdminPageProps = {
  searchParams: Promise<{
    auth?: string;
    next?: string;
    saved?: string;
    added?: string;
    deleted?: string;
    detail_added?: string;
    detail_deleted?: string;
    gallery_added?: string;
    gallery_deleted?: string;
    product_added?: string;
    product_deleted?: string;
  }>;
};

const VIDEO_FILE_PATTERN = /\.(mp4|webm|ogg)(\?.*)?$/i;

function getVideoEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname.startsWith("/embed/")) {
        return url;
      }
      const id = parsed.searchParams.get("v");
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === "youtu.be") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (host === "vimeo.com") {
      const id = parsed.pathname.split("/").filter(Boolean)[0];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
    if (host === "player.vimeo.com" && parsed.pathname.startsWith("/video/")) {
      return url;
    }
  } catch {
    return null;
  }
  return null;
}

function renderGalleryPreview(item: GalleryItem) {
  const mediaUrl = item.media_url || "/place.png";
  if (item.media_type === "video") {
    const embedUrl = getVideoEmbedUrl(mediaUrl);
    if (embedUrl) {
      return (
        <iframe
          title={item.title}
          src={embedUrl}
          className="h-32 w-full rounded-xl"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      );
    }
    if (VIDEO_FILE_PATTERN.test(mediaUrl)) {
      return (
        <video
          controls
          playsInline
          preload="metadata"
          className="h-32 w-full rounded-xl object-cover"
        >
          <source src={mediaUrl} />
        </video>
      );
    }
    return (
      <div className="flex h-32 w-full items-center justify-center rounded-xl bg-brand-sand/60 text-xs text-brand-dark/70">
        رابط الفيديو غير صالح
      </div>
    );
  }

  return (
    <img
      src={mediaUrl}
      alt={item.title}
      className="h-32 w-full rounded-xl object-cover"
      loading="lazy"
    />
  );
}

export default async function AdminPage({ searchParams }: AdminPageProps) {
  const params = await searchParams;
  const isAuthed = await isAdmin();
  const authFailed = params.auth === "0";
  const nextPath =
    params.next?.startsWith("/admin/") && !params.next.startsWith("//")
      ? params.next
      : null;

  if (!isAuthed) {
    return (
      <div className="min-h-screen bg-app-background text-app-foreground">
        <header className="border-b border-brand-dark/10 bg-white/90 backdrop-blur-sm">
          <div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-8 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm text-brand-dark/60">لوحة الإدارة</p>
              <h1 className="font-display text-2xl text-brand-dark">
                تسجيل الدخول
              </h1>
            </div>
            <Link
              href="/"
              className="text-sm text-brand-dark/70 underline decoration-brand-lime underline-offset-4"
            >
              العودة للواجهة الرئيسية
            </Link>
          </div>
        </header>
        <main className="mx-auto flex max-w-md flex-col gap-6 px-6 py-12">
          {authFailed ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              كلمة المرور غير صحيحة.
            </div>
          ) : null}
          <form
            action={loginAdmin}
            className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]"
          >
            {nextPath ? (
              <input type="hidden" name="redirect_to" value={nextPath} />
            ) : null}
            <label className="flex flex-col gap-2 text-sm">
              كلمة المرور
              <input
                name="password"
                type="password"
                autoComplete="current-password"
                className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                required
              />
            </label>
            <button
              type="submit"
              className="mt-6 w-full rounded-full bg-brand-lime px-6 py-3 text-sm font-semibold text-brand-ink"
            >
              دخول
            </button>
          </form>
        </main>
      </div>
    );
  }

  const { settings, stories, gallery, products } = await getDashboardData();
  const details = await loadDetails();
  const saved = params.saved === "1";
  const added = params.added === "1";
  const deleted = params.deleted === "1";
  const detailAdded = params.detail_added === "1";
  const detailDeleted = params.detail_deleted === "1";
  const galleryAdded = params.gallery_added === "1";
  const galleryDeleted = params.gallery_deleted === "1";
  const productAdded = params.product_added === "1";
  const productDeleted = params.product_deleted === "1";
  const updatedTimestamp = Date.parse(settings.updated_at);
  const updatedAt = Number.isNaN(updatedTimestamp)
    ? "—"
    : new Date(updatedTimestamp).toLocaleString("ar-SA");
  const formatDetailDate = (value: string) => {
    const timestamp = Date.parse(value);
    return Number.isNaN(timestamp)
      ? "—"
      : new Date(timestamp).toLocaleDateString("ar-SA");
  };

  return (
    <div className="min-h-screen bg-app-background text-app-foreground">
      <header className="border-b border-brand-dark/10 bg-white/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm text-brand-dark/60">لوحة الإدارة</p>
            <h1 className="font-display text-2xl text-brand-dark">
              إدخال وتحديث المعلومات
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/admin/employees"
              className="rounded-full bg-brand-dark px-4 py-2 text-xs font-semibold text-white"
            >
              الموظفون والدوام
            </Link>
            <Link
              href="/"
              className="text-sm text-brand-dark/70 underline decoration-brand-lime underline-offset-4"
            >
              العودة للواجهة الرئيسية
            </Link>
            <form action={logoutAdmin}>
              <button
                type="submit"
                className="rounded-full border border-brand-dark/10 px-4 py-2 text-xs text-brand-dark"
              >
                تسجيل الخروج
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
        <SavedToast show={saved} message="تم حفظ البيانات بنجاح." />
        {added ? (
          <div className="rounded-2xl border border-brand-lime/40 bg-brand-lime/10 px-4 py-3 text-sm text-brand-dark">
            تمت إضافة قصة جديدة.
          </div>
        ) : null}
        {deleted ? (
          <div className="rounded-2xl border border-brand-sand bg-brand-ivory px-4 py-3 text-sm text-brand-dark">
            تم حذف القصة بنجاح.
          </div>
        ) : null}
        {detailAdded ? (
          <div className="rounded-2xl border border-brand-lime/40 bg-brand-lime/10 px-4 py-3 text-sm text-brand-dark">
            تمت إضافة بند جديد.
          </div>
        ) : null}
        {detailDeleted ? (
          <div className="rounded-2xl border border-brand-sand bg-brand-ivory px-4 py-3 text-sm text-brand-dark">
            تم حذف البند.
          </div>
        ) : null}
        {galleryAdded ? (
          <div className="rounded-2xl border border-brand-lime/40 bg-brand-lime/10 px-4 py-3 text-sm text-brand-dark">
            تمت إضافة عنصر جديد للمعرض.
          </div>
        ) : null}
        {galleryDeleted ? (
          <div className="rounded-2xl border border-brand-sand bg-brand-ivory px-4 py-3 text-sm text-brand-dark">
            تم حذف عنصر من المعرض.
          </div>
        ) : null}
        {productAdded ? (
          <div className="rounded-2xl border border-brand-lime/40 bg-brand-lime/10 px-4 py-3 text-sm text-brand-dark">
            تمت إضافة منتج جديد.
          </div>
        ) : null}
        {productDeleted ? (
          <div className="rounded-2xl border border-brand-sand bg-brand-ivory px-4 py-3 text-sm text-brand-dark">
            تم حذف المنتج.
          </div>
        ) : null}

        <form action={updateAdminData} className="grid gap-8">
          {/* Enter in a field submits via the first button: make that "save", not "add". */}
          <button
            type="submit"
            name="intent"
            value="save"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          >
            حفظ
          </button>
          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6">
              <h2 className="font-display text-xl text-brand-dark">
                لوحة العدادات الحية
              </h2>
              <p className="text-sm text-brand-dark/60">
                حدّث الأرقام الأساسية التي تظهر للزوار مباشرةً.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm">
                الرصيد
                <input
                  name="total_surplus"
                  type="number"
                  min="0"
                  defaultValue={settings.total_surplus}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                عدد الزوار
                <input
                  type="hidden"
                  name="visitors_count_shown"
                  value={settings.visitors_count}
                />
                <input
                  name="visitors_count"
                  type="number"
                  min="0"
                  defaultValue={settings.visitors_count}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
                <span className="text-xs text-brand-dark/50">
                  يُحسب كل زائر مرة واحدة في اليوم.
                </span>
              </label>
              <label className="flex flex-col gap-2 text-sm">
                عدد الأقراص المُباعة
                <input
                  name="disks_sold"
                  type="number"
                  min="0"
                  defaultValue={settings.disks_sold}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                العائلات المستفيدة
                <input
                  name="families_supported"
                  type="number"
                  min="0"
                  defaultValue={settings.families_supported}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                مشاريع تم إطلاقها
                <input
                  name="projects_launched"
                  type="number"
                  min="0"
                  defaultValue={settings.projects_launched}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6">
              <h2 className="font-display text-xl text-brand-dark">
                الشفافية المالية
              </h2>
              <p className="text-sm text-brand-dark/60">
                أدخل سعر المنتج وقيمة الأثر من كل قطعة لدعم مشاريع العائلات.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm">
                سعر المنتج (سعر ثابت ومدروس لكل قطعة)
                <input
                  name="base_price"
                  type="number"
                  min="0"
                  defaultValue={settings.base_price}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                قيمة الأثر من هذا المنتج (تذهب بالكامل لتمويل مشاريع العائلات)
                <input
                  name="extra_price"
                  type="number"
                  min="0"
                  defaultValue={settings.extra_price}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="font-display text-xl text-brand-dark">
                  المنتجات
                </h2>
                <p className="text-sm text-brand-dark/60">
                  أضف منتجات المبادرة مع سعر القطعة وعدد القطع المباعة، وتظهر
                  للزوار في صفحة المنتجات.
                </p>
              </div>
              <button
                type="submit"
                formAction={addProduct}
                className="rounded-full border border-brand-dark/10 bg-brand-white px-4 py-2 text-sm text-brand-dark shadow-sm"
              >
                إضافة منتج جديد
              </button>
            </div>
            <div className="grid gap-6">
              {products.map((product) => (
                <div
                  key={product.id}
                  className="grid gap-4 rounded-2xl border border-brand-sand bg-brand-ivory p-4 md:grid-cols-[140px_1fr]"
                >
                  <input type="hidden" name="product_id" value={product.id} />
                  <img
                    src={product.image_url || "/place.png"}
                    alt={product.name}
                    className="h-32 w-full rounded-xl object-cover"
                    loading="lazy"
                  />
                  <div className="grid gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-brand-dark/60">
                        منتج رقم {product.position}
                      </span>
                      <ConfirmSubmitButton
                        formAction={deleteProduct.bind(null, product.id)}
                        confirmMessage={`حذف المنتج «${product.name}»؟`}
                        className="rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 transition hover:bg-red-50"
                      >
                        حذف المنتج
                      </ConfirmSubmitButton>
                    </div>
                    <label className="flex flex-col gap-2 text-sm">
                      اسم المنتج
                      <input
                        name={`product_name_${product.id}`}
                        type="text"
                        defaultValue={product.name}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      وصف مختصر
                      <textarea
                        name={`product_description_${product.id}`}
                        rows={2}
                        defaultValue={product.description}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <div className="grid gap-3 md:grid-cols-2">
                      <label className="flex flex-col gap-2 text-sm">
                        سعر القطعة (ليرة)
                        <input
                          name={`product_price_${product.id}`}
                          type="number"
                          min="0"
                          defaultValue={product.price}
                          className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                        />
                      </label>
                      <label className="flex flex-col gap-2 text-sm">
                        عدد القطع المباعة
                        <input
                          name={`product_sold_${product.id}`}
                          type="number"
                          min="0"
                          defaultValue={product.sold}
                          className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                        />
                      </label>
                    </div>
                    <label className="flex flex-col gap-2 text-sm">
                      رابط صورة المنتج
                      <input
                        name={`product_image_${product.id}`}
                        type="text"
                        defaultValue={product.image_url}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6">
              <h2 className="font-display text-xl text-brand-dark">
                شريط حالة المشروع القادم
              </h2>
              <p className="text-sm text-brand-dark/60">
                خصص المشروع الحالي ونسبة الإنجاز.
              </p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm md:col-span-2">
                عنوان المشروع
                <input
                  name="project_title"
                  type="text"
                  defaultValue={settings.project_title}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                نسبة الإنجاز (%)
                <input
                  name="progress_percent"
                  type="number"
                  min="0"
                  max="100"
                  defaultValue={settings.progress_percent}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
              <label className="flex flex-col gap-2 text-sm">
                المبلغ المتبقي (ليرة)
                <input
                  name="remaining_amount"
                  type="number"
                  min="0"
                  defaultValue={settings.remaining_amount}
                  className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
                />
              </label>
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6">
              <h2 className="font-display text-xl text-brand-dark">نقاط البيع</h2>
              <p className="text-sm text-brand-dark/60">
                أضف كل نقطة بيع في سطر مستقل لتظهر للزوار في صفحة نقاط البيع.
                لإضافة رقم هاتف للاتصال المباشر، اكتب علامة | بعد اسم النقطة ثم
                الرقم. مثال: دمشق - سوق الحميدية | 0947511335. ولإظهار ملاحظة
                على البطاقة (مثل: متوقف حالياً) اكتبها بين قوسين في نهاية
                السطر: ماركت البشير | 0912345678 (متوقف حالياً)
              </p>
            </div>
            <label className="flex flex-col gap-2 text-sm">
              قائمة الأماكن
              <textarea
                name="sales_points"
                rows={5}
                defaultValue={settings.sales_points}
                placeholder={"دمشق - سوق الحميدية | 0947511335\nحلب - السبع بحرات | 0912345678\nحمص - شارع الدبلان"}
                className="rounded-xl border border-brand-sand bg-brand-ivory px-4 py-2"
              />
            </label>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="font-display text-xl text-brand-dark">
                  بنود المدخلات والمخرجات
                </h2>
                <p className="text-sm text-brand-dark/60">
                  المدخول والتبرع والدعم العيني تظهر في صفحة الداخل، والصرف
                  يظهر في صفحة الخارج. رواتب الموظفين تُضاف تلقائياً لصفحة
                  الخارج كبند واحد لكل شهر من{" "}
                  <Link
                    href="/admin/employees#payments"
                    className="underline decoration-brand-lime underline-offset-4"
                  >
                    سجل دفعات الرواتب
                  </Link>
                  .
                </p>
              </div>
              <button
                type="submit"
                formAction={addDetailEntry}
                className="rounded-full border border-brand-dark/10 bg-brand-white px-4 py-2 text-sm text-brand-dark shadow-sm"
              >
                إضافة بند جديد
              </button>
            </div>
            <div className="grid gap-6">
              {details.map((entry) => (
                <div
                  key={entry.id}
                  className="grid gap-4 rounded-2xl border border-brand-sand bg-brand-ivory p-4"
                >
                  <input type="hidden" name="detail_id" value={entry.id} />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-brand-dark/60">
                      رقم البند: {entry.id}
                    </span>
                    <span className="text-xs text-brand-dark/60">
                      تاريخ الإضافة: {formatDetailDate(entry.created_at)}
                    </span>
                    <ConfirmSubmitButton
                      formAction={deleteDetailEntry.bind(null, entry.id)}
                      confirmMessage={`حذف البند «${entry.description}»؟`}
                      className="rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 transition hover:bg-red-50"
                    >
                      حذف البند
                    </ConfirmSubmitButton>
                  </div>
                  <div className="grid gap-3 md:grid-cols-[180px_1fr_180px]">
                    <label className="flex flex-col gap-2 text-sm">
                      النوع
                      <select
                        name={`detail_kind_${entry.id}`}
                        defaultValue={entry.kind}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      >
                        <option value="income">مدخول</option>
                        <option value="donation">تبرع</option>
                        <option value="expense">صرف</option>
                        <option value="in-kind">دعم عيني</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      الوصف
                      <input
                        name={`detail_description_${entry.id}`}
                        type="text"
                        defaultValue={entry.description}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      القيمة (ليرة)
                      <input
                        name={`detail_amount_${entry.id}`}
                        type="number"
                        min="0"
                        defaultValue={entry.amount ?? ""}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                  </div>
                  <p className="text-xs text-brand-dark/60">
                    اترك القيمة فارغة للمساهمات العينية.
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="font-display text-xl text-brand-dark">
                  قصص النجاح
                </h2>
                <p className="text-sm text-brand-dark/60">
                  أدخل عناوين القصص والوصف، واستمر باستخدام صورة place.png مؤقتاً.
                </p>
              </div>
              <button
                type="submit"
                formAction={addStory}
                className="rounded-full border border-brand-dark/10 bg-brand-white px-4 py-2 text-sm text-brand-dark shadow-sm"
              >
                إضافة قصة جديدة
              </button>
            </div>
            <div className="grid gap-6">
              {stories.map((story) => (
                <div
                  key={story.id}
                  className="grid gap-4 rounded-2xl border border-brand-sand bg-brand-ivory p-4 md:grid-cols-[140px_1fr]"
                >
                  <input type="hidden" name="story_id" value={story.id} />
                  <img
                    src={story.image_url || "/place.png"}
                    alt="صورة مؤقتة"
                    className="h-32 w-full rounded-xl object-cover"
                  />
                  <div className="grid gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-brand-dark/60">
                        قصة رقم {story.position}
                      </span>
                      <ConfirmSubmitButton
                        formAction={deleteStory.bind(null, story.id)}
                        confirmMessage={`حذف القصة «${story.title}»؟`}
                        className="rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 transition hover:bg-red-50"
                      >
                        حذف القصة
                      </ConfirmSubmitButton>
                    </div>
                    <label className="flex flex-col gap-2 text-sm">
                      عنوان القصة
                      <input
                        name={`story_title_${story.id}`}
                        type="text"
                        defaultValue={story.title}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      وصف مختصر
                      <textarea
                        name={`story_description_${story.id}`}
                        rows={3}
                        defaultValue={story.description}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      رابط الصورة (place.png مؤقتاً)
                      <input
                        name={`story_image_${story.id}`}
                        type="text"
                        defaultValue={story.image_url}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]">
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="font-display text-xl text-brand-dark">
                  معرض الصور والفيديو
                </h2>
                <p className="text-sm text-brand-dark/60">
                  أضف صوراً وفيديوهات مع عنوان ووصف. استخدم رابطاً مباشراً لصورة أو ملف فيديو mp4 أو رابط يوتيوب.
                </p>
              </div>
              <button
                type="submit"
                formAction={addGalleryItem}
                className="rounded-full border border-brand-dark/10 bg-brand-white px-4 py-2 text-sm text-brand-dark shadow-sm"
              >
                إضافة عنصر جديد
              </button>
            </div>
            <div className="grid gap-6">
              {gallery.map((item) => (
                <div
                  key={item.id}
                  className="grid gap-4 rounded-2xl border border-brand-sand bg-brand-ivory p-4 md:grid-cols-[140px_1fr]"
                >
                  <input type="hidden" name="gallery_id" value={item.id} />
                  {renderGalleryPreview(item)}
                  <div className="grid gap-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-brand-dark/60">
                        عنصر رقم {item.position}
                      </span>
                      <ConfirmSubmitButton
                        formAction={deleteGalleryItem.bind(null, item.id)}
                        confirmMessage={`حذف «${item.title}» من المعرض؟`}
                        className="rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 transition hover:bg-red-50"
                      >
                        حذف العنصر
                      </ConfirmSubmitButton>
                    </div>
                    <label className="flex flex-col gap-2 text-sm">
                      العنوان
                      <input
                        name={`gallery_title_${item.id}`}
                        type="text"
                        defaultValue={item.title}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      الوصف
                      <textarea
                        name={`gallery_description_${item.id}`}
                        rows={3}
                        defaultValue={item.description}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      رابط الصورة أو الفيديو
                      <input
                        name={`gallery_media_${item.id}`}
                        type="text"
                        defaultValue={item.media_url}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      />
                    </label>
                    <label className="flex flex-col gap-2 text-sm">
                      النوع
                      <select
                        name={`gallery_type_${item.id}`}
                        defaultValue={item.media_type}
                        className="rounded-xl border border-brand-sand bg-white px-4 py-2"
                      >
                        <option value="image">صورة</option>
                        <option value="video">فيديو</option>
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col items-start gap-2">
            <AdminSaveButton label="حفظ البيانات" loadingLabel="جاري الحفظ..." />
            <p className="text-xs text-brand-dark/60">
              آخر تحديث: {updatedAt}
            </p>
          </section>
        </form>
      </main>
    </div>
  );
}
