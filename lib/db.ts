import "server-only";

import fs from "fs";
import path from "path";
import { gunzipSync, gzipSync } from "zlib";

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  TransactWriteCommand,
} from "@aws-sdk/lib-dynamodb";

import { LedgerError, emptyLedger } from "./accounting/engine";
import { seedLedger } from "./accounting/seed";
import type { Ledger } from "./accounting/types";
import { cached, clearCache } from "./cache";
import {
  WORK_DAYS,
  formatMonth,
  isDateOnly,
  isEmployeeStatus,
  isMonth,
  isTime,
  isWageType,
} from "./employees";
import type {
  DetailEntry,
  DetailKind,
  Employee,
  GalleryItem,
  GalleryMediaType,
  Payroll,
  Product,
  SalaryPayment,
  Settings,
  Store,
  Story,
  Workshop,
} from "./types";

const CHARTY_TABLE_NAME = "ChartyTable";
const STORE_KEY = "STORE";
// Kept out of the STORE item so wages never load with public pages.
const PAYROLL_KEY = "EMPLOYEES";
// Kept out of the STORE item so saving settings can't overwrite visits.
const VISITORS_KEY = "VISITORS";
// All the books in one item: one read shows everything, one write is atomic.
const LEDGER_KEY = "LEDGER";
// Equipment and secret recipes, apart from anything visitors load.
const WORKSHOP_KEY = "WORKSHOP";
const DETAILS_TABLE_NAME = "ChartyDetailsTable";
const DETAILS_KEY = "DETAILS";

const projectDataDir =
  process.env.CHARTY_DATA_DIR ?? path.join(process.cwd(), "data");
const projectStorePath = path.join(projectDataDir, "store.json");
const projectDetailsPath = path.join(projectDataDir, "details.json");
const projectPayrollPath = path.join(projectDataDir, "payroll.json");
const projectLedgerPath = path.join(projectDataDir, "ledger.json");
const projectWorkshopPath = path.join(projectDataDir, "workshop.json");

const storeMode =
  process.env.CHARTY_STORE_MODE ??
  (process.env.NODE_ENV === "production" ? "dynamodb" : "local");
const isLocalStore = storeMode === "local";

const region =
  process.env.AWS_REGION ??
  process.env.AWS_DEFAULT_REGION ??
  "ap-south-1";

const docClient = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region }),
  { marshallOptions: { removeUndefinedValues: true } },
);
const defaultSalesPoints =
  "دمشق - سوق الحميدية\nحلب - السبع بحرات\nحمص - شارع الدبلان";

const defaultStories: Story[] = [
  {
    id: 1,
    title: "ماكينة خياطة",
    description: "عائلة أم أحمد بدأت مشروع تفصيل منزلي.",
    image_url: "/place.png",
    position: 1,
  },
  {
    id: 2,
    title: "عربة طعام",
    description: "الشاب خالد يعيل إخوته الآن.",
    image_url: "/place.png",
    position: 2,
  },
  {
    id: 3,
    title: "أدوات زراعية",
    description: "مشروع زراعة منزلية لعائلة متعففة.",
    image_url: "/place.png",
    position: 3,
  },
];

const defaultGallery: GalleryItem[] = [
  {
    id: 1,
    title: "لقطة من الميدان",
    description: "تفاصيل قصيرة عن نشاط الفريق خلال المبادرة.",
    media_url: "/place.png",
    media_type: "image",
    position: 1,
  },
  {
    id: 2,
    title: "فيديو من العمل",
    description: "مقتطف سريع يوثق لحظة إنجاز مميزة.",
    media_url:
      "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    media_type: "video",
    position: 2,
  },
  {
    id: 3,
    title: "يوم توزيع",
    description: "لقطات من مشاركة المتطوعين في الميدان.",
    media_url: "/place.png",
    media_type: "image",
    position: 3,
  },
];

const defaultProducts: Product[] = [
  {
    id: 1,
    name: "قرص المحبة",
    description: "قرص شهي يُصنع بأيدي الأرامل والأيتام، وريعه بالكامل لتشغيلهم.",
    image_url: "/place.png",
    price: 12,
    pack_size: 0,
    pack_price: 0,
    sold: 5200,
    position: 1,
  },
];

const defaultDetails: DetailEntry[] = [
  {
    id: 1,
    kind: "donation",
    description: "تبرع فاعل خير",
    amount: 150000,
    created_at: new Date().toISOString(),
  },
  {
    id: 2,
    kind: "expense",
    description: "صرفنا لتحضير الدفعة الحالية",
    amount: 200000,
    created_at: new Date().toISOString(),
  },
  {
    id: 3,
    kind: "in-kind",
    description: "تبرع شخص بالتوصيل لمدة شهر",
    amount: null,
    created_at: new Date().toISOString(),
  },
];

const defaultSettings: Settings = {
  id: 1,
  total_surplus: 15450,
  disks_sold: 5200,
  families_supported: 12,
  projects_launched: 8,
  visitors_count: 0,
  base_price: 12,
  extra_price: 1000,
  project_title: "شراء فرن منزلي للأرملة (س)",
  progress_percent: 70,
  remaining_amount: 300,
  sales_points: defaultSalesPoints,
  updated_at: new Date().toISOString(),
};

function readLocalStoreFile(): Store | null {
  if (!fs.existsSync(projectStorePath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(projectStorePath, "utf8");
    return JSON.parse(raw) as Store;
  } catch {
    return null;
  }
}

function writeLocalStoreFile(store: Store): void {
  fs.mkdirSync(projectDataDir, { recursive: true });
  fs.writeFileSync(projectStorePath, JSON.stringify(store, null, 2), "utf8");
}

function readLocalDetailsFile(): DetailEntry[] | null {
  if (!fs.existsSync(projectDetailsPath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(projectDetailsPath, "utf8");
    return JSON.parse(raw) as DetailEntry[];
  } catch {
    return null;
  }
}

function writeLocalDetailsFile(entries: DetailEntry[]): void {
  fs.mkdirSync(projectDataDir, { recursive: true });
  fs.writeFileSync(projectDetailsPath, JSON.stringify(entries, null, 2), "utf8");
}

async function readStoreItem(): Promise<Store | null> {
  const response = await docClient.send(
    new GetCommand({
      TableName: CHARTY_TABLE_NAME,
      Key: { pk: STORE_KEY },
    }),
  );
  if (!response.Item) {
    return null;
  }
  const item = response.Item as Partial<Store> & { pk?: string };
  return {
    settings: item.settings as Settings,
    stories: item.stories as Story[],
    gallery: item.gallery as GalleryItem[],
    products: item.products as Product[],
  };
}

async function writeStoreItem(store: Store): Promise<void> {
  await docClient.send(
    new PutCommand({
      TableName: CHARTY_TABLE_NAME,
      Item: {
        pk: STORE_KEY,
        settings: store.settings,
        stories: store.stories,
        gallery: store.gallery,
        products: store.products,
      },
    }),
  );
}

async function readDetailsItem(): Promise<DetailEntry[] | null> {
  const response = await docClient.send(
    new GetCommand({
      TableName: DETAILS_TABLE_NAME,
      Key: { pk: DETAILS_KEY },
    }),
  );
  if (!response.Item) {
    return null;
  }
  const item = response.Item as Partial<{ entries: DetailEntry[] }>;
  return item.entries ?? null;
}

async function writeDetailsItem(entries: DetailEntry[]): Promise<void> {
  await docClient.send(
    new PutCommand({
      TableName: DETAILS_TABLE_NAME,
      Item: {
        pk: DETAILS_KEY,
        entries,
      },
    }),
  );
}

function normalizeStore(store: Store | null) {
  let changed = false;
  const safeNumber = (value: unknown, fallback: number) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      changed = true;
      return fallback;
    }
    if (parsed !== value) {
      changed = true;
    }
    return parsed;
  };
  const safeText = (value: unknown, fallback: string) => {
    if (typeof value !== "string") {
      changed = true;
      return fallback;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      changed = true;
      return fallback;
    }
    return trimmed;
  };
  const safeGalleryType = (
    value: unknown,
    fallback: GalleryMediaType,
  ): GalleryMediaType => {
    if (value === "image" || value === "video") {
      return value;
    }
    changed = true;
    return fallback;
  };

  const settingsInput = store?.settings ?? ({} as Partial<Settings>);
  const settings: Settings = {
    id: 1,
    total_surplus: safeNumber(
      settingsInput.total_surplus,
      defaultSettings.total_surplus,
    ),
    disks_sold: safeNumber(settingsInput.disks_sold, defaultSettings.disks_sold),
    families_supported: safeNumber(
      settingsInput.families_supported,
      defaultSettings.families_supported,
    ),
    projects_launched: safeNumber(
      settingsInput.projects_launched,
      defaultSettings.projects_launched,
    ),
    visitors_count: safeNumber(
      settingsInput.visitors_count,
      defaultSettings.visitors_count,
    ),
    base_price: safeNumber(settingsInput.base_price, defaultSettings.base_price),
    extra_price: safeNumber(
      settingsInput.extra_price,
      defaultSettings.extra_price,
    ),
    project_title: safeText(
      settingsInput.project_title,
      defaultSettings.project_title,
    ),
    progress_percent: safeNumber(
      settingsInput.progress_percent,
      defaultSettings.progress_percent,
    ),
    remaining_amount: safeNumber(
      settingsInput.remaining_amount,
      defaultSettings.remaining_amount,
    ),
    sales_points: safeText(
      settingsInput.sales_points,
      defaultSettings.sales_points,
    ),
    updated_at: safeText(
      settingsInput.updated_at,
      defaultSettings.updated_at,
    ),
  };

  const storiesInput = Array.isArray(store?.stories)
    ? store?.stories
    : defaultStories;
  const normalizedStories = storiesInput.map((story, index) => {
    const fallback = defaultStories[index];
    return {
      id: safeNumber(story?.id, fallback?.id ?? index + 1),
      title: safeText(story?.title, fallback?.title ?? "قصة جديدة"),
      description: safeText(
        story?.description,
        fallback?.description ?? "تفاصيل المشروع ستضاف قريباً.",
      ),
      image_url: safeText(story?.image_url, "/place.png"),
      position: safeNumber(story?.position, index + 1),
    };
  });

  normalizedStories.sort((first, second) => first.position - second.position);
  const stories = normalizedStories.map((story, index) => ({
    ...story,
    position: index + 1,
  }));

  const galleryInput = Array.isArray(store?.gallery)
    ? store?.gallery
    : defaultGallery;
  if (!Array.isArray(store?.gallery)) {
    changed = true;
  }
  const normalizedGallery = galleryInput.map((item, index) => {
    const fallback = defaultGallery[index] ?? defaultGallery[0];
    return {
      id: safeNumber(item?.id, fallback?.id ?? index + 1),
      title: safeText(item?.title, fallback?.title ?? "عنصر معرض جديد"),
      description: safeText(
        item?.description,
        fallback?.description ?? "تفاصيل المعرض ستضاف قريباً.",
      ),
      media_url: safeText(item?.media_url, fallback?.media_url ?? "/place.png"),
      media_type: safeGalleryType(
        item?.media_type,
        fallback?.media_type ?? "image",
      ),
      position: safeNumber(item?.position, index + 1),
    };
  });

  normalizedGallery.sort((first, second) => first.position - second.position);
  const gallery = normalizedGallery.map((item, index) => ({
    ...item,
    position: index + 1,
  }));

  const productsInput = Array.isArray(store?.products)
    ? store?.products
    : defaultProducts;
  if (!Array.isArray(store?.products)) {
    changed = true;
  }
  const normalizedProducts = productsInput.map((product, index) => {
    const fallback = defaultProducts[index] ?? defaultProducts[0];
    return {
      id: safeNumber(product?.id, fallback?.id ?? index + 1),
      name: safeText(product?.name, fallback?.name ?? "منتج جديد"),
      description: safeText(
        product?.description,
        fallback?.description ?? "تفاصيل المنتج ستضاف قريباً.",
      ),
      image_url: safeText(
        product?.image_url,
        fallback?.image_url ?? "/place.png",
      ),
      price: safeNumber(product?.price, fallback?.price ?? 0),
      // Products saved before bags existed have neither field.
      pack_size: safeNumber(product?.pack_size ?? 0, 0),
      pack_price: safeNumber(product?.pack_price ?? 0, 0),
      sold: safeNumber(product?.sold, fallback?.sold ?? 0),
      position: safeNumber(product?.position, index + 1),
    };
  });

  normalizedProducts.sort((first, second) => first.position - second.position);
  const products = normalizedProducts.map((product, index) => ({
    ...product,
    position: index + 1,
  }));

  return { store: { settings, stories, gallery, products }, changed };
}

function normalizeDetails(details: DetailEntry[] | null) {
  let changed = false;
  const nowIso = new Date().toISOString();
  const safeNumber = (value: unknown, fallback: number) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      changed = true;
      return fallback;
    }
    if (parsed !== value) {
      changed = true;
    }
    return parsed;
  };
  const safeNullableNumber = (
    value: unknown,
    fallback: number | null,
  ): number | null => {
    if (value === null || value === undefined || value === "") {
      if (value !== fallback) {
        changed = true;
      }
      return null;
    }
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      changed = true;
      return fallback;
    }
    if (parsed !== value) {
      changed = true;
    }
    return parsed;
  };
  const safeText = (value: unknown, fallback: string) => {
    if (typeof value !== "string") {
      changed = true;
      return fallback;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      changed = true;
      return fallback;
    }
    return trimmed;
  };
  const safeDate = (value: unknown, fallback: string) => {
    if (typeof value !== "string") {
      changed = true;
      return fallback;
    }
    const trimmed = value.trim();
    if (!trimmed) {
      changed = true;
      return fallback;
    }
    const timestamp = Date.parse(trimmed);
    if (Number.isNaN(timestamp)) {
      changed = true;
      return fallback;
    }
    return trimmed;
  };
  const safeKind = (value: unknown, fallback: DetailKind): DetailKind => {
    if (
      value === "income" ||
      value === "donation" ||
      value === "expense" ||
      value === "in-kind"
    ) {
      return value;
    }
    changed = true;
    return fallback;
  };

  const detailsInput = Array.isArray(details) ? details : defaultDetails;
  if (!Array.isArray(details)) {
    changed = true;
  }

  const entries = detailsInput.map((entry, index) => {
    const fallback = defaultDetails[index] ?? defaultDetails[0];
    return {
      id: safeNumber(entry?.id, fallback?.id ?? index + 1),
      kind: safeKind(entry?.kind, fallback?.kind ?? "income"),
      description: safeText(
        entry?.description,
        fallback?.description ?? "بند جديد",
      ),
      amount: safeNullableNumber(entry?.amount, fallback?.amount ?? null),
      created_at: safeDate(entry?.created_at, fallback?.created_at ?? nowIso),
    };
  });

  return { entries, changed };
}

export async function loadStore(): Promise<Store> {
  if (isLocalStore) {
    const seed = readLocalStoreFile();
    const { store, changed } = normalizeStore(seed);
    if (!seed || changed) {
      writeLocalStoreFile(store);
    }
    return store;
  }

  const [raw, visitors] = await Promise.all([
    readStoreItem(),
    readVisitorsItem(),
  ]);
  const seed = raw ?? readLocalStoreFile();
  const { store, changed } = normalizeStore(seed);
  if (!raw || changed) {
    await writeStoreItem(store);
  }
  if (visitors !== null) {
    store.settings.visitors_count = visitors;
  }
  return store;
}

/** Never changes the visitor count; use incrementVisitors / setVisitors for that. */
export async function saveStore(store: Store) {
  clearCache();
  if (isLocalStore) {
    const visitors = Number(readLocalStoreFile()?.settings?.visitors_count);
    writeLocalStoreFile(
      Number.isFinite(visitors)
        ? { ...store, settings: { ...store.settings, visitors_count: visitors } }
        : store,
    );
    return;
  }
  await writeStoreItem(store);
}

async function readVisitorsItem(): Promise<number | null> {
  const response = await docClient.send(
    new GetCommand({
      TableName: CHARTY_TABLE_NAME,
      Key: { pk: VISITORS_KEY },
      ConsistentRead: true,
    }),
  );
  const count = Number(response.Item?.count);
  return response.Item && Number.isFinite(count) ? count : null;
}

function setLocalVisitors(update: (current: number) => number) {
  const store = readLocalStoreFile();
  if (!store?.settings) {
    return;
  }
  const current = Number(store.settings.visitors_count);
  store.settings.visitors_count = update(Number.isFinite(current) ? current : 0);
  writeLocalStoreFile(store);
}

export async function incrementVisitors(): Promise<void> {
  if (isLocalStore) {
    setLocalVisitors((current) => current + 1);
    return;
  }

  // A conditional put (compare-and-swap) instead of UpdateItem keeps the app
  // on the GetItem/PutItem permissions it has always used.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await readVisitorsItem();
    const base = current ?? (await loadStore()).settings.visitors_count;
    try {
      await docClient.send(
        new PutCommand({
          TableName: CHARTY_TABLE_NAME,
          Item: { pk: VISITORS_KEY, count: base + 1 },
          ...(current === null
            ? { ConditionExpression: "attribute_not_exists(pk)" }
            : {
                ConditionExpression: "#count = :current",
                ExpressionAttributeNames: { "#count": "count" },
                ExpressionAttributeValues: { ":current": current },
              }),
        }),
      );
      return;
    } catch (error) {
      if ((error as { name?: string }).name !== "ConditionalCheckFailedException") {
        throw error;
      }
    }
  }
}

export async function setVisitors(count: number): Promise<void> {
  clearCache();
  if (isLocalStore) {
    setLocalVisitors(() => count);
    return;
  }
  await docClient.send(
    new PutCommand({
      TableName: CHARTY_TABLE_NAME,
      Item: { pk: VISITORS_KEY, count },
    }),
  );
}

export async function loadDetails(): Promise<DetailEntry[]> {
  if (isLocalStore) {
    const seed = readLocalDetailsFile();
    const { entries, changed } = normalizeDetails(seed);
    if (!seed || changed) {
      writeLocalDetailsFile(entries);
    }
    return entries;
  }

  const raw = await readDetailsItem();
  const seed = raw ?? readLocalDetailsFile();
  const { entries, changed } = normalizeDetails(seed);
  if (!raw || changed) {
    await writeDetailsItem(entries);
  }
  return entries;
}

function readLocalPayrollFile(): unknown {
  if (!fs.existsSync(projectPayrollPath)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(projectPayrollPath, "utf8"));
  } catch {
    return null;
  }
}

function writeLocalPayrollFile(payroll: Payroll): void {
  fs.mkdirSync(projectDataDir, { recursive: true });
  fs.writeFileSync(
    projectPayrollPath,
    JSON.stringify(payroll, null, 2),
    "utf8",
  );
}

async function readPayrollItem(): Promise<unknown> {
  const response = await docClient.send(
    new GetCommand({
      TableName: CHARTY_TABLE_NAME,
      Key: { pk: PAYROLL_KEY },
    }),
  );
  return response.Item ?? null;
}

const payrollPut = (payroll: Payroll) => ({
  TableName: CHARTY_TABLE_NAME,
  Item: {
    pk: PAYROLL_KEY,
    employees: payroll.employees,
    payments: payroll.payments,
  },
});

async function writePayrollItem(payroll: Payroll): Promise<void> {
  await docClient.send(new PutCommand(payrollPut(payroll)));
}

const cleanText = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

function objectsOf(input: unknown): Record<string, unknown>[] {
  return Array.isArray(input)
    ? input.filter(
        (raw): raw is Record<string, unknown> =>
          typeof raw === "object" && raw !== null,
      )
    : [];
}

function normalizePayments(input: unknown): SalaryPayment[] {
  const nowIso = new Date().toISOString();
  return objectsOf(input).map((raw, index) => {
    const id = Number(raw.id);
    const employeeId = Number(raw.employee_id);
    const amount = Number(raw.amount);
    const createdAt = cleanText(raw.created_at);
    const created = Number.isNaN(Date.parse(createdAt)) ? nowIso : createdAt;
    const paidOn = isDateOnly(raw.paid_on) ? raw.paid_on : created.slice(0, 10);
    return {
      id: Number.isFinite(id) ? id : index + 1,
      employee_id: Number.isFinite(employeeId) ? employeeId : 0,
      employee_name: cleanText(raw.employee_name),
      amount: Number.isFinite(amount) && amount >= 0 ? amount : 0,
      period: isMonth(raw.period) ? raw.period : paidOn.slice(0, 7),
      paid_on: paidOn,
      note: cleanText(raw.note),
      created_at: created,
    };
  });
}

function normalizeEmployees(input: unknown): Employee[] {
  const nowIso = new Date().toISOString();
  const text = cleanText;

  return objectsOf(input)
    .map((raw, index) => {
      const id = Number(raw.id);
      const wage = Number(raw.wage);
      const days = Array.isArray(raw.work_days) ? raw.work_days : [];
      const createdAt = text(raw.created_at);
      return {
        id: Number.isFinite(id) ? id : index + 1,
        name: text(raw.name),
        role: text(raw.role),
        work_area: raw.work_area === "admin" ? "admin" : "production",
        phone: text(raw.phone),
        wage: Number.isFinite(wage) && wage >= 0 ? wage : 0,
        wage_type: isWageType(raw.wage_type) ? raw.wage_type : "monthly",
        work_days: WORK_DAYS.map((day) => day.value).filter((day) =>
          days.includes(day),
        ),
        start_time: isTime(raw.start_time) ? raw.start_time : "09:00",
        end_time: isTime(raw.end_time) ? raw.end_time : "17:00",
        hire_date: isDateOnly(raw.hire_date) ? raw.hire_date : "",
        status: isEmployeeStatus(raw.status) ? raw.status : "active",
        notes: text(raw.notes),
        created_at: Number.isNaN(Date.parse(createdAt)) ? nowIso : createdAt,
      };
    });
}

export async function loadPayroll(): Promise<Payroll> {
  const raw = isLocalStore ? readLocalPayrollFile() : await readPayrollItem();
  const item = (raw ?? {}) as { employees?: unknown; payments?: unknown };
  return {
    employees: normalizeEmployees(item.employees),
    payments: normalizePayments(item.payments),
  };
}

export async function savePayroll(payroll: Payroll) {
  if (isLocalStore) {
    writeLocalPayrollFile(payroll);
    return;
  }
  await writePayrollItem(payroll);
}

/** Settings, stories, gallery and products as visitors see them. */
export function loadPublicStore(): Promise<Store> {
  return cached("store", loadStore);
}

// --- Accounting ---

// DynamoDB refuses items above 400 KB. Compressed, that is about ten
// thousand entries; stop earlier with a clear message instead of a crash.
export async function loadWorkshop(): Promise<Workshop> {
  let raw: Partial<Workshop> | undefined;
  if (isLocalStore) {
    if (fs.existsSync(projectWorkshopPath)) {
      raw = JSON.parse(fs.readFileSync(projectWorkshopPath, "utf8"));
    }
  } else {
    const response = await docClient.send(
      new GetCommand({
        TableName: CHARTY_TABLE_NAME,
        Key: { pk: WORKSHOP_KEY },
        ConsistentRead: true,
      }),
    );
    raw = response.Item;
  }
  return {
    version: raw?.version ?? 0,
    equipment: raw?.equipment ?? [],
    recipes: raw?.recipes ?? [],
  };
}

/** `workshop` carries the version it was read with; a newer one is refused. */
const workshopPut = ({ version, equipment, recipes }: Workshop) => ({
  TableName: CHARTY_TABLE_NAME,
  Item: { pk: WORKSHOP_KEY, version: version + 1, equipment, recipes },
  ...(version === 0
    ? { ConditionExpression: "attribute_not_exists(pk)" }
    : {
        ConditionExpression: "version = :previous",
        ExpressionAttributeValues: { ":previous": version },
      }),
});

function writeLocalWorkshopFile(workshop: Workshop): void {
  fs.mkdirSync(projectDataDir, { recursive: true });
  fs.writeFileSync(
    projectWorkshopPath,
    JSON.stringify({ ...workshop, version: workshop.version + 1 }, null, 2),
    "utf8",
  );
}

/** Applies `change` to the latest list, again if someone saved in between. */
export async function updateWorkshop(change: (workshop: Workshop) => Workshop): Promise<void> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await loadWorkshop();
    const next = change(current);
    if (next === current) return;
    if (isLocalStore) return writeLocalWorkshopFile(next);
    try {
      await docClient.send(new PutCommand(workshopPut(next)));
      return;
    } catch (error) {
      if ((error as { name?: string }).name !== "ConditionalCheckFailedException") throw error;
    }
  }
  throw new LedgerError("هناك من يسجّل في الوقت نفسه. أعد المحاولة بعد لحظات.");
}

const MAX_LEDGER_BYTES = 380_000;

function normalizeLedger(raw: Partial<Ledger> | null): Ledger | null {
  if (!raw || !Array.isArray(raw.entries)) return null;
  const empty = emptyLedger();
  return {
    version: Number(raw.version) || 0,
    entries: raw.entries,
    accounts: raw.accounts ?? empty.accounts,
    batches: raw.batches ?? empty.batches,
    templates: raw.templates ?? empty.templates,
    settings: { ...empty.settings, ...raw.settings },
  };
}

async function readLedger(): Promise<Ledger | null> {
  if (isLocalStore) {
    if (!fs.existsSync(projectLedgerPath)) return null;
    return normalizeLedger(JSON.parse(fs.readFileSync(projectLedgerPath, "utf8")));
  }
  const response = await docClient.send(
    new GetCommand({
      TableName: CHARTY_TABLE_NAME,
      Key: { pk: LEDGER_KEY },
      ConsistentRead: true,
    }),
  );
  if (!response.Item) return null;
  // Never treat unreadable books as missing: that would start new ones.
  const books = JSON.parse(
    gunzipSync(response.Item.books as Uint8Array).toString("utf8"),
  ) as Partial<Ledger>;
  const ledger = normalizeLedger({
    ...books,
    version: Number(response.Item.version),
  });
  if (!ledger) throw new Error("The LEDGER item has no entries list.");
  return ledger;
}

/** Records saved in the same transaction as the books. */
type Alongside = { payroll?: Payroll; workshop?: Workshop };

/** Returns false when someone else saved first. */
async function writeLedger(
  ledger: Ledger,
  previousVersion: number | null,
  { payroll, workshop }: Alongside = {},
): Promise<boolean> {
  if (isLocalStore) {
    fs.mkdirSync(projectDataDir, { recursive: true });
    fs.writeFileSync(projectLedgerPath, JSON.stringify(ledger, null, 1), "utf8");
    if (payroll) writeLocalPayrollFile(payroll);
    if (workshop) writeLocalWorkshopFile(workshop);
    return true;
  }

  const { version, ...books } = ledger;
  const packed = gzipSync(JSON.stringify(books), { level: 9 });
  if (packed.length > MAX_LEDGER_BYTES) {
    throw new LedgerError("امتلأ دفتر الحسابات ويحتاج إلى أرشفة السنوات القديمة قبل إضافة قيود جديدة.");
  }
  const ledgerPut = {
    TableName: CHARTY_TABLE_NAME,
    Item: { pk: LEDGER_KEY, version, books: packed },
    ...(previousVersion === null
      ? { ConditionExpression: "attribute_not_exists(pk)" }
      : {
          ConditionExpression: "version = :previous",
          ExpressionAttributeValues: { ":previous": previousVersion },
        }),
  };
  try {
    if (payroll || workshop) {
      await docClient.send(
        new TransactWriteCommand({
          TransactItems: [
            { Put: ledgerPut },
            ...(payroll ? [{ Put: payrollPut(payroll) }] : []),
            ...(workshop ? [{ Put: workshopPut(workshop) }] : []),
          ],
        }),
      );
    } else {
      await docClient.send(new PutCommand(ledgerPut));
    }
    return true;
  } catch (error) {
    const { name, CancellationReasons } = error as {
      name?: string;
      CancellationReasons?: { Code?: string }[];
    };
    if (
      name === "ConditionalCheckFailedException" ||
      (name === "TransactionCanceledException" &&
        CancellationReasons?.some(
          (reason) =>
            reason.Code === "ConditionalCheckFailed" ||
            reason.Code === "TransactionConflict",
        ))
    ) {
      return false;
    }
    throw error;
  }
}

/** The books, created from the older payment records on first use. */
export async function loadLedger(): Promise<Ledger> {
  const existing = await readLedger();
  if (existing) return existing;

  const [details, payroll, store] = await Promise.all([
    loadDetails(),
    loadPayroll(),
    loadStore(),
  ]);
  const ledger = {
    ...seedLedger(
      details,
      payroll.payments,
      store.settings.total_surplus,
      formatMonth,
    ),
    version: 1,
  };
  if (await writeLedger(ledger, null)) return ledger;
  const winner = await readLedger();
  if (!winner) throw new Error("The LEDGER item disappeared while being created.");
  return winner;
}

export function loadPublicLedger(): Promise<Ledger> {
  return cached("ledger", loadLedger);
}

/**
 * Applies `change` to the latest books and saves them, retrying when another
 * admin saved in between. A payroll or workshop returned by `change` is saved
 * in the same transaction, so a payment and its entry never drift apart.
 */
export async function updateLedger(
  change: (ledger: Ledger) =>
    | ({ ledger: Ledger } & Alongside)
    | Promise<{ ledger: Ledger } & Alongside>,
): Promise<Ledger> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await loadLedger();
    const { ledger, ...alongside } = await change(current);
    if (ledger === current && !alongside.payroll && !alongside.workshop) return current;
    const next = { ...ledger, version: current.version + 1 };
    if (await writeLedger(next, current.version, alongside)) {
      clearCache();
      return next;
    }
  }
  throw new LedgerError("هناك من يسجّل في الوقت نفسه. أعد المحاولة بعد لحظات.");
}
