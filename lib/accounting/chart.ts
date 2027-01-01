import type { Account, AccountType, JournalTemplate } from "./types";

export const CASH = "1100";
/** Holds what the dollars cost in pounds; entries carry the dollar count. */
export const CASH_USD = "1110";
export const RECEIVABLES = "1200";
export const RAW = "1310";
export const PACKAGING = "1320";
export const WIP = "1330";
export const FINISHED = "1340";
export const EQUIPMENT = "1510";
export const DEPRECIATION_TOTAL = "1590";
export const SUPPLIERS = "2100";
export const WAGES_DUE = "2200";
export const SURPLUS = "3100";
export const OPENING = "3200";
export const UNVERIFIED = "3900";
export const SALES = "4100";
export const DONATIONS_CASH = "4210";
export const DONATIONS_IN_KIND = "4220";
export const DONATIONS_WITH_PURCHASE = "4230";
export const EXCHANGE = "4300";
export const CHARITY = "5100";
export const ADMIN_SALARIES = "5200";
export const PRINTING = "5300";
export const COST_OF_SALES = "5400";
export const SPOILAGE = "5500";
export const DEPRECIATION = "5600";
export const OTHER_EXPENSES = "5900";

const account = (
  code: string,
  name: string,
  type: AccountType,
  parent: string | null,
  help: string,
  group = false,
): Account => ({ code, name, type, parent, help, ...(group ? { group } : {}) });

export const BASE_ACCOUNTS: Account[] = [
  account("1", "الأصول", "asset", null, "كل ما تملكه المبادرة الآن.", true),
  account(CASH, "صندوق الليرة السورية", "asset", "1", "النقود الموجودة فعلاً بالليرة الجديدة."),
  account(CASH_USD, "صندوق الدولار", "asset", "1", "رصيده بالدولار. يُصرَّف عند الحاجة وينتقل إلى صندوق الليرة قبل صرفه."),
  account(RECEIVABLES, "العملاء", "asset", "1", "مبالغ بضاعة بيعت ولم يُدفع ثمنها بعد."),
  account("1300", "المخزون", "asset", "1", "مواد وأقراص موجودة بقيمة تكلفتها.", true),
  account(RAW, "مخزون مواد أولية", "asset", "1300", "طحين وسمن وسكر وغيرها لم تُستعمل بعد."),
  account(PACKAGING, "مخزون مواد التعبئة والتغليف", "asset", "1300", "أكياس وعلب وشرائط لم تُستعمل بعد."),
  account(WIP, "إنتاج تحت التشغيل", "asset", "1300", "تكلفة عيارات بدأ العمل بها ولم تنتهِ."),
  account(FINISHED, "مخزون منتجات جاهزة", "asset", "1300", "أقراص جاهزة لم تُبع بعد، بتكلفة صنعها."),
  account("1500", "المعدات بالصافي", "asset", "1", "قيمة المعدات بعد خصم ما استُهلك منها.", true),
  account(EQUIPMENT, "معدات", "asset", "1500", "أفران وأدوات مطبخ بسعر شرائها."),
  account(DEPRECIATION_TOTAL, "مجمع إهلاك المعدات", "asset", "1500", "ليس شيئاً نملكه: هو ما نقص من ثمن المعدات بالاستعمال، لذلك يظهر بالسالب تحتها ليبقى ثمنها الحقيقي الآن."),

  account("2", "الالتزامات", "liability", null, "مبالغ على المبادرة أن تدفعها.", true),
  account(SUPPLIERS, "الموردون", "liability", "2", "بضاعة اشتريناها ولم ندفع ثمنها بعد."),
  account(WAGES_DUE, "أجور مستحقة", "liability", "2", "أجور عملٍ تم ولم تُدفع لأصحابها بعد."),

  account("3", "صافي الأصول (الأموال المتراكمة)", "equity", null, "ما يبقى للمبادرة بعد سداد كل التزاماتها.", true),
  account(SURPLUS, "الفوائض المتراكمة", "equity", "3", "فائض السنوات السابقة، ويبقى للعمل الخيري."),
  account(OPENING, "رصيد افتتاحي", "equity", "3", "ما كان موجوداً قبل بدء هذا النظام ولم تُسجَّل تفاصيله، وأكثره من المبيعات السابقة."),
  account(UNVERIFIED, "أرصدة سابقة قيد التدقيق", "equity", "3", "أموال من فترة ما قبل هذا النظام لم يُفصَّل مصدرها بعد."),

  account("4", "الإيرادات", "revenue", null, "كل ما كسبته المبادرة أو تُبرّع به لها.", true),
  account(SALES, "إيرادات مبيعات", "revenue", "4", "ثمن المنتجات المباعة."),
  account("4200", "إيرادات تبرعات", "revenue", "4", "ما قدّمه المتبرعون.", true),
  account(DONATIONS_CASH, "تبرعات نقدية", "revenue", "4200", "تبرعات بالمال."),
  account(DONATIONS_IN_KIND, "تبرعات عينية", "revenue", "4200", "مواد أو معدات أو خدمات بدل المال."),
  account(DONATIONS_WITH_PURCHASE, "تبرعات مع شراء", "revenue", "4200", "مبالغ دفعها مشترون ثمناً للبضاعة ومعه تبرع، مسجّلة كاملة."),
  account(EXCHANGE, "فروق تصريف العملة", "revenue", "4", "ربح أو خسارة من تغيّر سعر الدولار بين شرائه وبيعه."),

  account("5", "المصروفات", "expense", null, "كل ما استُهلك أو صُرف.", true),
  account(CHARITY, "مصروفات العمل الخيري", "expense", "5", "ما وصل للعائلات والمشاريع مباشرة."),
  account(ADMIN_SALARIES, "مصروفات رواتب إدارية", "expense", "5", "رواتب من لا يعمل في الإنتاج مباشرة."),
  account(PRINTING, "مصروفات مطبوعات", "expense", "5", "بطاقات وملصقات وإعلانات."),
  account(COST_OF_SALES, "تكلفة بضاعة مباعة", "expense", "5", "كم كلّف صنع الأقراص التي بيعت."),
  account(SPOILAGE, "خسائر تلف مخزون", "expense", "5", "مواد أو أقراص تلفت."),
  account(DEPRECIATION, "مصروف إهلاك المعدات", "expense", "5", "نقص قيمة المعدات بسبب الاستعمال."),
  account(OTHER_EXPENSES, "مصروفات تشغيلية أخرى", "expense", "5", "غاز وكهرباء وتوصيل وما شابه."),
];

export const TYPE_LABELS: Record<AccountType, string> = {
  asset: "أصول",
  liability: "التزامات",
  equity: "صافي أصول",
  revenue: "إيرادات",
  expense: "مصروفات",
};

/** +1 when a debit makes the account grow, -1 when a credit does. */
export function naturalSign(type: AccountType): 1 | -1 {
  return type === "asset" || type === "expense" ? 1 : -1;
}

export function fullChart(custom: Account[]): Account[] {
  return [...BASE_ACCOUNTS, ...custom].sort((a, b) =>
    a.code < b.code ? -1 : a.code > b.code ? 1 : 0,
  );
}

/** Next free code under a group, or null when the group is full. */
export function nextAccountCode(
  chart: Account[],
  parent: Account,
): string | null {
  const used = new Set(chart.map((item) => item.code));
  // Codes keep their group's prefix so spreadsheets can total by prefix.
  const candidates =
    parent.code.length === 1
      ? Array.from({ length: 99 }, (_, i) => `${parent.code}${901 + i}`)
      : Array.from({ length: 99 }, (_, i) => `${parent.code.slice(0, 2)}${String(i + 1).padStart(2, "0")}`);
  return candidates.find((code) => !used.has(code)) ?? null;
}

const template = (
  id: string,
  name: string,
  memo: string,
  debit: string[],
  credit: string[],
): JournalTemplate => ({
  id,
  name,
  memo,
  lines: [
    ...debit.map((code) => ({ account: code, side: "debit" as const })),
    ...credit.map((code) => ({ account: code, side: "credit" as const })),
  ],
});

export const BASE_TEMPLATES: JournalTemplate[] = [
  template("t-buy", "شراء مواد أولية نقداً", "شراء مواد أولية", [RAW], [CASH]),
  template("t-buy-credit", "شراء مواد على الحساب", "شراء مواد على الحساب", [RAW], [SUPPLIERS]),
  template("t-wip", "تحميل عيار بالمواد والأجور والإهلاك", "تكلفة عيار", [WIP], [RAW, PACKAGING, CASH, DEPRECIATION_TOTAL]),
  template("t-finish", "تحويل الإنتاج إلى منتجات جاهزة", "إنهاء عيار", [FINISHED], [WIP]),
  template("t-sale", "بيع على الحساب مع التكلفة", "بيع منتجات", [RECEIVABLES, COST_OF_SALES], [SALES, FINISHED]),
  template("t-collect", "قبض من عميل", "قبض من عميل", [CASH], [RECEIVABLES]),
  template("t-donation", "تبرع نقدي", "تبرع نقدي", [CASH], [DONATIONS_CASH]),
  template("t-usd-buy", "تصريف من سوري إلى دولار", "تصريف: شراء دولار", [CASH_USD], [CASH]),
  template("t-usd-sell", "تصريف من دولار إلى سوري", "تصريف: بيع دولار", [CASH], [CASH_USD, EXCHANGE]),
  template("t-charity", "صرف على العمل الخيري", "صرف على العمل الخيري", [CHARITY], [CASH]),
  template("t-equipment", "شراء معدات", "شراء معدات", [EQUIPMENT], [CASH]),
  template("t-depreciation", "إهلاك المعدات", "إهلاك المعدات", [DEPRECIATION], [DEPRECIATION_TOTAL]),
  template("t-spoil", "إتلاف منتجات جاهزة", "تلف منتجات", [SPOILAGE], [FINISHED]),
];
