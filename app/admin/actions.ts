"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  AUTH_COOKIE,
  adminSessionToken,
  isAdminPassword,
  requireAdmin,
} from "@/lib/auth";
import {
  loadDetails,
  loadStore,
  saveDetails,
  saveStore,
  setVisitors,
} from "@/lib/db";
import type { DetailEntry, Store } from "@/lib/types";

type AdminData = { store: Store; details: DetailEntry[] };

const PUBLIC_PATHS = ["/", "/income", "/expenses", "/products", "/partners"];

function toNumber(value: FormDataEntryValue | null, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toText(value: FormDataEntryValue | null, fallback = "") {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

function toNullableNumber(
  value: FormDataEntryValue | null,
  fallback: number | null,
) {
  if (value === null || typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toDetailKind(
  value: FormDataEntryValue | null,
  fallback: "income" | "donation" | "expense" | "in-kind",
) {
  if (
    value === "income" ||
    value === "donation" ||
    value === "expense" ||
    value === "in-kind"
  ) {
    return value;
  }
  return fallback;
}

function toGalleryType(
  value: FormDataEntryValue | null,
  fallback: "image" | "video",
) {
  if (value === "image" || value === "video") {
    return value;
  }
  return fallback;
}

function toRedirectPath(value: FormDataEntryValue | null, fallback: string) {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return fallback;
  }
  return trimmed;
}

function idsFrom(formData: FormData, name: string) {
  return new Set(
    formData
      .getAll(name)
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value)),
  );
}

function nextIdAndPosition(items: { id: number; position: number }[]) {
  return {
    id: items.reduce((maxId, item) => Math.max(maxId, item.id), 0) + 1,
    position:
      items.reduce((maxPosition, item) => Math.max(maxPosition, item.position), 0) + 1,
  };
}

function withoutItem<T extends { id: number; position: number }>(
  items: T[],
  id: number,
) {
  return items
    .filter((item) => item.id !== id)
    .sort((first, second) => first.position - second.position)
    .map((item, index) => ({ ...item, position: index + 1 }));
}

export async function loginAdmin(formData: FormData) {
  const redirectTo = toRedirectPath(formData.get("redirect_to"), "/admin");
  if (!isAdminPassword(formData.get("password"))) {
    const retry =
      redirectTo === "/admin"
        ? ""
        : `&next=${encodeURIComponent(redirectTo)}`;
    redirect(`/admin?auth=0${retry}`);
  }

  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE, adminSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  redirect(redirectTo);
}

export async function logoutAdmin() {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });

  redirect("/admin");
}

// Every admin button submits the whole form, so add and delete apply the
// on-screen edits as well instead of silently discarding them.
async function loadWithFormEdits(formData: FormData): Promise<AdminData> {
  const [store, details] = await Promise.all([loadStore(), loadDetails()]);
  const settings = store.settings;

  store.settings = {
    ...settings,
    total_surplus: toNumber(formData.get("total_surplus"), settings.total_surplus),
    disks_sold: toNumber(formData.get("disks_sold"), settings.disks_sold),
    families_supported: toNumber(
      formData.get("families_supported"),
      settings.families_supported,
    ),
    projects_launched: toNumber(
      formData.get("projects_launched"),
      settings.projects_launched,
    ),
    base_price: toNumber(formData.get("base_price"), settings.base_price),
    extra_price: toNumber(formData.get("extra_price"), settings.extra_price),
    project_title:
      toText(formData.get("project_title"), settings.project_title) ||
      "مشروع جديد قيد الإطلاق",
    progress_percent: Math.min(
      100,
      Math.max(
        0,
        toNumber(formData.get("progress_percent"), settings.progress_percent),
      ),
    ),
    remaining_amount: toNumber(
      formData.get("remaining_amount"),
      settings.remaining_amount,
    ),
    sales_points: toText(formData.get("sales_points"), settings.sales_points),
    updated_at: new Date().toISOString(),
  };

  const storyIds = idsFrom(formData, "story_id");
  store.stories = store.stories.map((story) => {
    if (!storyIds.has(story.id)) {
      return story;
    }
    return {
      ...story,
      title: toText(
        formData.get(`story_title_${story.id}`),
        story.title || "قصة جديدة",
      ),
      description: toText(
        formData.get(`story_description_${story.id}`),
        story.description || "تفاصيل المشروع ستضاف قريباً.",
      ),
      image_url: toText(
        formData.get(`story_image_${story.id}`),
        story.image_url || "/place.png",
      ),
    };
  });

  const galleryIds = idsFrom(formData, "gallery_id");
  store.gallery = store.gallery.map((item) => {
    if (!galleryIds.has(item.id)) {
      return item;
    }
    return {
      ...item,
      title: toText(
        formData.get(`gallery_title_${item.id}`),
        item.title || "عنصر معرض جديد",
      ),
      description: toText(
        formData.get(`gallery_description_${item.id}`),
        item.description || "تفاصيل المعرض ستضاف قريباً.",
      ),
      media_url: toText(
        formData.get(`gallery_media_${item.id}`),
        item.media_url || "/place.png",
      ),
      media_type: toGalleryType(
        formData.get(`gallery_type_${item.id}`),
        item.media_type,
      ),
    };
  });

  const productIds = idsFrom(formData, "product_id");
  store.products = store.products.map((product) => {
    if (!productIds.has(product.id)) {
      return product;
    }
    return {
      ...product,
      name: toText(
        formData.get(`product_name_${product.id}`),
        product.name || "منتج جديد",
      ),
      description: toText(
        formData.get(`product_description_${product.id}`),
        product.description || "تفاصيل المنتج ستضاف قريباً.",
      ),
      image_url: toText(
        formData.get(`product_image_${product.id}`),
        product.image_url || "/place.png",
      ),
      price: toNumber(formData.get(`product_price_${product.id}`), product.price),
      sold: toNumber(formData.get(`product_sold_${product.id}`), product.sold),
    };
  });

  const detailIds = idsFrom(formData, "detail_id");
  const nextDetails = details.map((entry) => {
    if (!detailIds.has(entry.id)) {
      return entry;
    }
    return {
      ...entry,
      description: toText(
        formData.get(`detail_description_${entry.id}`),
        entry.description,
      ),
      kind: toDetailKind(formData.get(`detail_kind_${entry.id}`), entry.kind),
      amount: toNullableNumber(
        formData.get(`detail_amount_${entry.id}`),
        entry.amount,
      ),
    };
  });

  return { store, details: nextDetails };
}

async function saveAdminData({ store, details }: AdminData, formData: FormData) {
  await Promise.all([saveStore(store), saveDetails(details)]);

  // Only write the visitor count when the admin actually changed it, so
  // visits recorded while the page was open are kept.
  const visitors = formData.get("visitors_count");
  if (
    typeof visitors === "string" &&
    visitors.trim() !== "" &&
    visitors !== formData.get("visitors_count_shown")
  ) {
    const count = Number(visitors);
    if (Number.isFinite(count) && count >= 0) {
      await setVisitors(Math.round(count));
    }
  }

  for (const path of [...PUBLIC_PATHS, "/admin"]) {
    revalidatePath(path);
  }
}

export async function updateAdminData(formData: FormData) {
  await requireAdmin();
  await saveAdminData(await loadWithFormEdits(formData), formData);
  redirect("/admin?saved=1");
}

export async function addProduct(formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  const { id, position } = nextIdAndPosition(data.store.products);
  data.store.products.push({
    id,
    name: "منتج جديد",
    description: "تفاصيل المنتج ستضاف قريباً.",
    image_url: "/place.png",
    price: 0,
    sold: 0,
    position,
  });
  await saveAdminData(data, formData);
  redirect("/admin?product_added=1");
}

export async function deleteProduct(productId: number, formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  data.store.products = withoutItem(data.store.products, productId);
  await saveAdminData(data, formData);
  redirect("/admin?product_deleted=1");
}

export async function addStory(formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  const { id, position } = nextIdAndPosition(data.store.stories);
  data.store.stories.push({
    id,
    title: "قصة جديدة",
    description: "تفاصيل المشروع ستضاف قريباً.",
    image_url: "/place.png",
    position,
  });
  await saveAdminData(data, formData);
  redirect("/admin?added=1");
}

export async function deleteStory(storyId: number, formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  data.store.stories = withoutItem(data.store.stories, storyId);
  await saveAdminData(data, formData);
  redirect("/admin?deleted=1");
}

export async function addGalleryItem(formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  const { id, position } = nextIdAndPosition(data.store.gallery);
  data.store.gallery.push({
    id,
    title: "عنصر معرض جديد",
    description: "تفاصيل المعرض ستضاف قريباً.",
    media_url: "/place.png",
    media_type: "image",
    position,
  });
  await saveAdminData(data, formData);
  redirect("/admin?gallery_added=1");
}

export async function deleteGalleryItem(itemId: number, formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  data.store.gallery = withoutItem(data.store.gallery, itemId);
  await saveAdminData(data, formData);
  redirect("/admin?gallery_deleted=1");
}

export async function addDetailEntry(formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  data.details.push({
    id: data.details.reduce((maxId, entry) => Math.max(maxId, entry.id), 0) + 1,
    kind: "income",
    description: "بند جديد",
    amount: null,
    created_at: new Date().toISOString(),
  });
  await saveAdminData(data, formData);
  redirect("/admin?detail_added=1");
}

export async function deleteDetailEntry(detailId: number, formData: FormData) {
  await requireAdmin();
  const data = await loadWithFormEdits(formData);
  data.details = data.details.filter((entry) => entry.id !== detailId);
  await saveAdminData(data, formData);
  redirect("/admin?detail_deleted=1");
}
