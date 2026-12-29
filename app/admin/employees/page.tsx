import { redirect } from "next/navigation";

import ScrollToHash from "@/components/ScrollToHash";
import { isAdmin } from "@/lib/auth";
import { staffBalances } from "@/lib/accounting/context";
import { KIND_LABELS } from "@/lib/accounting/operations";
import type { Ledger } from "@/lib/accounting/types";
import { loadLedger, loadPayroll } from "@/lib/db";
import {
  EMPLOYEE_STATUSES,
  WAGE_TYPES,
  WORK_AREAS,
  WORK_DAYS,
  formatDay,
  formatMonth,
  formatTime,
  monthlyWage,
  recentMonths,
  shiftHours,
  todayInSyria,
  weeklyHours,
} from "@/lib/employees";
import type { Employee, SalaryPayment } from "@/lib/types";

import AdminHeader from "../AdminHeader";
import AdminSaveButton from "../AdminSaveButton";
import ConfirmSubmitButton from "../ConfirmSubmitButton";
import SavedToast from "../SavedToast";
import {
  addEmployee,
  addSalaryPayment,
  addWageChange,
  cancelWageChange,
  deleteEmployee,
  deleteSalaryPayment,
  saveEmployeesForm,
} from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "الموظفون", robots: { index: false } };

type EmployeesPageProps = {
  searchParams: Promise<{
    saved?: string;
    deleted?: string;
    new?: string;
    payment_added?: string;
    payment_deleted?: string;
    payment_error?: string;
    change_added?: string;
  }>;
};

const numberFormatter = new Intl.NumberFormat("ar-SA");
const hoursFormatter = new Intl.NumberFormat("ar-SA", {
  maximumFractionDigits: 1,
});

// Arabic takes the plural noun after 3–10 and the singular otherwise.
const countNoun = (count: number, singular: string, plural: string) =>
  Number.isInteger(count) && count >= 3 && count <= 10 ? plural : singular;

const formatMoney = (value: number) =>
  `${numberFormatter.format(Math.round(value))} ليرة`;
const formatHours = (value: number) =>
  `${hoursFormatter.format(value)} ${countNoun(value, "ساعة", "ساعات")}`;

const wageTypeLabel = (employee: Employee) =>
  WAGE_TYPES.find((type) => type.value === employee.wage_type)?.label ?? "";

const displayName = (employee: Employee) => employee.name || "موظف جديد";

const cardClass =
  "rounded-3xl bg-white p-6 shadow-[0_20px_50px_-35px_rgba(15,46,28,0.3)]";
const inputClass =
  "rounded-xl border border-brand-sand bg-white px-4 py-2 text-brand-dark";

export default async function EmployeesPage({
  searchParams,
}: EmployeesPageProps) {
  if (!(await isAdmin())) {
    redirect(`/admin?next=${encodeURIComponent("/admin/employees")}`);
  }

  const params = await searchParams;
  const newEmployeeId = Number(params.new);
  const [{ employees, payments }, ledger] = await Promise.all([loadPayroll(), loadLedger()]);
  const balances = staffBalances(ledger);
  const totalOwed = [...balances.values()].reduce((sum, value) => sum + Math.max(0, value), 0);
  const activeEmployees = employees.filter(
    (employee) => employee.status === "active",
  );
  const today = todayInSyria();
  const currentMonth = today.slice(0, 7);
  const paidThisMonth = (employeeId: number) =>
    payments
      .filter(
        (payment) =>
          payment.employee_id === employeeId && payment.period === currentMonth,
      )
      .reduce((total, payment) => total + payment.amount, 0);
  const totalWeeklyHours = activeEmployees.reduce(
    (total, employee) => total + weeklyHours(employee),
    0,
  );
  const totalMonthlyWages = activeEmployees.reduce(
    (total, employee) => total + monthlyWage(employee),
    0,
  );

  const summary = [
    {
      label: "على رأس العمل",
      value: numberFormatter.format(activeEmployees.length),
      hint: `من أصل ${numberFormatter.format(employees.length)} ${countNoun(employees.length, "موظف", "موظفين")}`,
    },
    {
      label: "ساعات الدوام أسبوعياً",
      value: formatHours(totalWeeklyHours),
      hint: "مجموع ساعات الموظفين على رأس العمل",
    },
    {
      label: "مستحق للموظفين الآن",
      value: formatMoney(totalOwed),
      hint: "أجور ومكافآت لم تُدفع بعد",
    },
    {
      label: "تقدير الأجور الشهرية",
      value: formatMoney(totalMonthlyWages),
      hint: "أجر العيار محسوب على ٣ إلى ٤ عيارات في الأسبوع",
    },
  ];

  return (
    <div className="min-h-screen bg-app-background text-app-foreground">
      <AdminHeader
        current="/admin/employees"
        title="الموظفون والأجور"
        intro="هذه البيانات خاصة بالإدارة. الزوار يرون مجموع أجور كل شهر فقط."
      />

      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
        <ScrollToHash />
        <SavedToast show={params.saved === "1"} message="تم حفظ بيانات الموظفين." />
        <SavedToast show={params.deleted === "1"} message="تم حذف الموظف." />
        <SavedToast show={params.payment_added === "1"} message="تم تسجيل الدفعة." />
        <SavedToast show={params.change_added === "1"} message="تم تحديث حساب الموظف." />
        <SavedToast show={params.payment_deleted === "1"} message="تم حذف الدفعة." />

        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summary.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-brand-sand bg-white p-5 shadow-[0_12px_35px_-25px_rgba(15,46,28,0.35)]"
            >
              <p className="text-xs text-brand-dark/60">{item.label}</p>
              <p className="mt-2 text-2xl font-bold text-brand-dark tabular-nums">
                {item.value}
              </p>
              <p className="mt-1 text-[11px] text-brand-dark/50">{item.hint}</p>
            </div>
          ))}
        </section>

        <section className={cardClass}>
          <div className="mb-6">
            <h2 className="text-xl font-bold text-brand-dark">
              جدول الدوام الأسبوعي
            </h2>
            <p className="text-sm text-brand-dark/60">
              من يداوم في كل يوم ومتى، للموظفين على رأس العمل.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
            {WORK_DAYS.map((day) => {
              const onShift = activeEmployees.filter((employee) =>
                employee.work_days.includes(day.value),
              );
              return (
                <div
                  key={day.value}
                  className="flex flex-col gap-2 rounded-2xl border border-brand-sand bg-brand-ivory p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-dark">
                      {day.label}
                    </span>
                    <span className="text-[11px] text-brand-dark/50 tabular-nums">
                      {numberFormatter.format(onShift.length)}
                    </span>
                  </div>
                  {onShift.length > 0 ? (
                    <ul className="flex flex-col gap-1.5">
                      {onShift.map((employee) => (
                        <li
                          key={employee.id}
                          className="rounded-lg bg-white px-2 py-1.5 text-xs leading-relaxed text-brand-dark"
                        >
                          <span className="block font-semibold">
                            {displayName(employee)}
                          </span>
                          <span className="block text-brand-dark/60 tabular-nums">
                            {formatTime(employee.start_time)} –{" "}
                            {formatTime(employee.end_time)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-brand-dark/40">لا يوجد دوام</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <form action={saveEmployeesForm} className="grid gap-8">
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
          <section className={cardClass}>
            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-xl font-bold text-brand-dark">
                  بيانات الموظفين
                </h2>
                <p className="text-sm text-brand-dark/60">
                  أدخل معلومات كل موظف وأجره وأيام وساعات دوامه، ثم اضغط حفظ.
                </p>
              </div>
              <button
                type="submit"
                formAction={addEmployee}
                className="rounded-full border border-brand-dark/10 bg-brand-white px-4 py-2 text-sm text-brand-dark shadow-sm"
              >
                إضافة موظف جديد
              </button>
            </div>

            {employees.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-brand-sand bg-brand-ivory p-8 text-center text-sm text-brand-dark/60">
                لا يوجد موظفون بعد. اضغط «إضافة موظف جديد» للبدء.
              </div>
            ) : (
              <div className="grid gap-6">
                {employees.map((employee) => (
                  <EmployeeCard
                    key={employee.id}
                    employee={employee}
                    isNew={employee.id === newEmployeeId}
                    paidThisMonth={paidThisMonth(employee.id)}
                    owed={balances.get(employee.id) ?? 0}
                  />
                ))}
              </div>
            )}
          </section>

          {employees.length > 0 ? (
            <section className="flex flex-col items-start gap-2">
              <AdminSaveButton
                label="حفظ بيانات الموظفين"
                loadingLabel="جاري الحفظ..."
              />
              <p className="text-xs text-brand-dark/60">
                الساعات والتقديرات تتحدث بعد الحفظ.
              </p>
            </section>
          ) : null}

          {employees.length > 0 ? (
            <AccountsSection employees={employees} ledger={ledger} balances={balances} today={today} />
          ) : null}

          <PaymentsSection
            balances={balances}
            employees={employees}
            payments={payments}
            activeEmployees={activeEmployees.filter((employee) => employee.wage_type !== "batch")}
            currentMonth={currentMonth}
            today={today}
            paidThisMonth={paidThisMonth}
            error={params.payment_error}
          />
        </form>
      </main>
    </div>
  );
}

const ENTRIES_SHOWN = 12;

/** What each employee is owed, what made it up, and bonuses and deductions. */
function AccountsSection({
  employees,
  ledger,
  balances,
  today,
}: {
  employees: Employee[];
  ledger: Ledger;
  balances: Map<number, number>;
  today: string;
}) {
  const moves = new Map<number, { amount: number; entry: Ledger["entries"][number] }[]>();
  for (const entry of ledger.entries) {
    if (entry.reversed_by !== undefined || entry.kind === "reversal") continue;
    for (const { id, amount } of entry.staff ?? []) {
      moves.set(id, [{ amount, entry }, ...(moves.get(id) ?? [])]);
    }
  }

  return (
    <section id="accounts" className={`${cardClass} scroll-mt-6`}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-brand-dark">حسابات الموظفين</h2>
        <p className="text-sm text-brand-dark/60">
          عند «بدء عيار جديد» يُضاف أجر العيار إلى حساب كل موظف عمل عليه، ويبقى
          مستحقاً له حتى تسجّل دفعه في الأسفل.
        </p>
      </div>

      <ul className="grid gap-3">
        {employees.map((employee) => {
          const balance = balances.get(employee.id) ?? 0;
          const list = moves.get(employee.id) ?? [];
          return (
            <li key={employee.id} className="rounded-2xl border border-brand-sand bg-brand-ivory p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold text-brand-dark">{displayName(employee)}</span>
                <span className="font-semibold text-brand-dark tabular-nums">
                  {balance > 0
                    ? `له ${formatMoney(balance)}`
                    : balance < 0
                      ? `سلفة عليه ${formatMoney(-balance)}`
                      : "الحساب مسدّد"}
                </span>
              </div>
              {list.length > 0 ? (
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-brand-dark/70">آخر الحركات</summary>
                  <ul className="mt-2 divide-y divide-brand-sand rounded-xl bg-white px-4">
                    {list.slice(0, ENTRIES_SHOWN).map(({ amount, entry }) => (
                      <li key={entry.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                        <span className="font-semibold text-brand-dark tabular-nums">
                          {amount > 0 ? "+" : "−"} {formatMoney(Math.abs(amount))}
                        </span>
                        <span className="text-brand-dark">
                          {entry.kind === "salary" ? `${KIND_LABELS.salary} مدفوعة` : entry.memo}
                        </span>
                        <span className="text-xs text-brand-dark/60">{formatDay(entry.date)}</span>
                        {entry.note ? (
                          <span className="text-xs text-brand-dark/60">· {entry.note}</span>
                        ) : null}
                        {entry.kind === "wage_due" ? (
                          <ConfirmSubmitButton
                            formAction={cancelWageChange.bind(null, entry.id)}
                            confirmMessage={`إلغاء «${entry.memo}» بقيمة ${formatMoney(Math.abs(amount))} من حساب ${displayName(employee)}؟`}
                            className="ms-auto rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 transition hover:bg-red-50"
                          >
                            إلغاء
                          </ConfirmSubmitButton>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>

      <fieldset className="mt-6 grid gap-3 rounded-2xl border border-brand-sand p-4 md:grid-cols-2 lg:grid-cols-4">
        <legend className="px-2 text-xs font-semibold text-brand-dark/50">مكافأة أو خصم</legend>
        <label className="flex flex-col gap-2 text-sm">
          الموظف
          <select name="change_employee" className={inputClass} defaultValue="">
            <option value="" disabled>
              اختر الموظف
            </option>
            {employees.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {displayName(employee)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-sm">
          النوع
          <select name="change_type" className={inputClass} defaultValue="bonus">
            <option value="bonus">مكافأة (تزيد حسابه)</option>
            <option value="deduction">خصم (ينقص حسابه)</option>
            <option value="due">أجر عيارات لم تُسجَّل</option>
          </select>
        </label>
        <label className="flex flex-col gap-2 text-sm">
          المبلغ (ليرة جديدة)
          <input
            name="change_amount"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          التاريخ
          <input
            name="change_date"
            type="date"
            defaultValue={today}
            max={today}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm md:col-span-2 lg:col-span-3">
          السبب (اختياري، لا يظهر للزوار)
          <input name="change_reason" type="text" className={inputClass} />
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            formAction={addWageChange}
            className="w-full rounded-full bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white"
          >
            إضافة إلى الحساب
          </button>
        </div>
      </fieldset>
    </section>
  );
}

function PaymentsSection({
  balances,
  employees,
  payments,
  activeEmployees,
  currentMonth,
  today,
  paidThisMonth,
  error,
}: {
  balances: Map<number, number>;
  employees: Employee[];
  payments: SalaryPayment[];
  activeEmployees: Employee[];
  currentMonth: string;
  today: string;
  paidThisMonth: (employeeId: number) => number;
  error?: string;
}) {
  const expectedThisMonth = activeEmployees.reduce(
    (total, employee) => total + monthlyWage(employee),
    0,
  );
  const paidTotalThisMonth = payments
    .filter(
      (payment) =>
        payment.period === currentMonth &&
        activeEmployees.some((employee) => employee.id === payment.employee_id),
    )
    .reduce((total, payment) => total + payment.amount, 0);
  const paidPercent =
    expectedThisMonth > 0
      ? Math.min(100, Math.round((paidTotalThisMonth / expectedThisMonth) * 100))
      : 0;

  const months = new Map<string, SalaryPayment[]>();
  for (const payment of [...payments].sort((a, b) =>
    b.paid_on.localeCompare(a.paid_on),
  )) {
    months.set(payment.period, [...(months.get(payment.period) ?? []), payment]);
  }
  const monthGroups = [...months].sort(([first], [second]) =>
    second.localeCompare(first),
  );

  const payableEmployees = [...employees].sort(
    (first, second) =>
      Number(first.status !== "active") - Number(second.status !== "active"),
  );

  return (
    <section id="payments" className={`${cardClass} scroll-mt-6`}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-brand-dark">
          سجل دفعات الرواتب
        </h2>
        <p className="text-sm text-brand-dark/60">
          سجّل كل راتب تدفعه، ويُكتب قيده المحاسبي وينقص الصندوق تلقائياً.
          يرى الزوار مجموع كل شهر فقط، دون أسماء أو مبالغ فردية.
        </p>
      </div>

      {activeEmployees.length > 0 ? (
        <div className="mb-6 rounded-2xl border border-brand-sand bg-brand-ivory p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
            <span className="font-semibold text-brand-dark">
              رواتب {formatMonth(currentMonth)}
            </span>
            <span className="text-brand-dark/70 tabular-nums">
              دُفع {formatMoney(paidTotalThisMonth)} من أصل تقدير{" "}
              {formatMoney(expectedThisMonth)}
            </span>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-brand-dark/[0.06]">
            <div
              className="h-full rounded-full bg-brand-lime"
              style={{ width: `${paidPercent}%` }}
            />
          </div>
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {activeEmployees.map((employee) => {
              const paid = paidThisMonth(employee.id);
              const remaining = monthlyWage(employee) - paid;
              return (
                <li
                  key={employee.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-brand-dark">
                    {displayName(employee)}
                  </span>
                  {remaining <= 0.5 ? (
                    <span className="rounded-full bg-brand-lime/40 px-2.5 py-0.5 font-semibold text-brand-dark">
                      مدفوع
                    </span>
                  ) : (
                    <span className="rounded-full bg-brand-gold/25 px-2.5 py-0.5 text-brand-dark tabular-nums">
                      متبقٍّ {formatMoney(remaining)}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {error ? (
        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          لم يُحفظ: {error}
        </div>
      ) : null}

      {employees.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-brand-sand bg-brand-ivory p-6 text-center text-sm text-brand-dark/60">
          أضف موظفاً أولاً لتتمكن من تسجيل الرواتب.
        </p>
      ) : (
        <fieldset className="grid gap-3 rounded-2xl border border-brand-sand p-4 md:grid-cols-2 lg:grid-cols-4">
          <legend className="px-2 text-xs font-semibold text-brand-dark/50">
            تسجيل دفعة جديدة
          </legend>
          <label className="flex flex-col gap-2 text-sm lg:col-span-2">
            الموظف
            <select name="payment_employee" className={inputClass} defaultValue="">
              <option value="" disabled>
                اختر الموظف
              </option>
              {payableEmployees.map((employee) => (
                <option key={employee.id} value={employee.id}>
                  {displayName(employee)} —{" "}
                  {employee.wage_type === "batch"
                    ? `له ${formatMoney(Math.max(0, balances.get(employee.id) ?? 0))}`
                    : `${formatMoney(monthlyWage(employee))} شهرياً`}
                  {employee.status === "active" ? "" : " (متوقف)"}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm">
            المبلغ (ليرة جديدة)
            <input
              name="payment_amount"
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            عن شهر
            <select
              name="payment_period"
              defaultValue={currentMonth}
              className={inputClass}
            >
              {recentMonths(currentMonth, 12).map((month) => (
                <option key={month} value={month}>
                  {formatMonth(month)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm">
            تاريخ الدفع
            <input
              name="payment_paid_on"
              type="date"
              defaultValue={today}
              max={today}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm md:col-span-1 lg:col-span-2">
            ملاحظة (اختياري)
            <input
              name="payment_note"
              type="text"
              placeholder="مثال: نقداً، أو دفعة أولى"
              className={inputClass}
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              formAction={addSalaryPayment}
              className="w-full rounded-full bg-brand-dark px-5 py-2.5 text-sm font-semibold text-white"
            >
              تسجيل الدفعة
            </button>
          </div>
        </fieldset>
      )}

      {monthGroups.length > 0 ? (
        <div className="mt-6 grid gap-4">
          {monthGroups.map(([month, monthPayments]) => (
            <div
              key={month}
              className="overflow-hidden rounded-2xl border border-brand-sand"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2 bg-brand-ivory px-4 py-3">
                <span className="font-bold text-brand-dark">
                  {formatMonth(month)}
                </span>
                <span className="text-sm text-brand-dark/70 tabular-nums">
                  المجموع:{" "}
                  {formatMoney(
                    monthPayments.reduce(
                      (total, payment) => total + payment.amount,
                      0,
                    ),
                  )}
                </span>
              </div>
              <ul className="divide-y divide-brand-sand bg-white">
                {monthPayments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm"
                  >
                    <span className="font-semibold text-brand-dark">
                      {payment.employee_name}
                    </span>
                    <span className="text-brand-dark tabular-nums">
                      {formatMoney(payment.amount)}
                    </span>
                    <span className="text-xs text-brand-dark/60">
                      دُفع في {formatDay(payment.paid_on)}
                    </span>
                    {payment.note ? (
                      <span className="text-xs text-brand-dark/60">
                        · {payment.note}
                      </span>
                    ) : null}
                    <ConfirmSubmitButton
                      formAction={deleteSalaryPayment.bind(null, payment.id)}
                      confirmMessage={`حذف دفعة ${payment.employee_name} (${formatMoney(payment.amount)})؟ سيعود المبلغ إلى الصندوق بقيد تصحيح.`}
                      className="ms-auto rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 transition hover:bg-red-50"
                    >
                      حذف
                    </ConfirmSubmitButton>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-center text-sm text-brand-dark/50">
          لا توجد دفعات مسجلة بعد.
        </p>
      )}
    </section>
  );
}

function EmployeeCard({
  employee,
  isNew,
  paidThisMonth,
  owed,
}: {
  employee: Employee;
  isNew: boolean;
  paidThisMonth: number;
  owed: number;
}) {
  const field = (name: string) => `employee_${name}_${employee.id}`;
  const isActive = employee.status === "active";
  const dailyHours = shiftHours(employee.start_time, employee.end_time);

  return (
    <div
      id={`employee-${employee.id}`}
      className={`grid scroll-mt-6 gap-5 rounded-2xl border p-4 md:p-5 ${
        isNew
          ? "border-brand-lime bg-brand-lime/10"
          : "border-brand-sand bg-brand-ivory"
      }`}
    >
      <input type="hidden" name="employee_id" value={employee.id} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold text-brand-dark">
            {displayName(employee)}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-brand-dark/60">
            {employee.role ? <span>{employee.role}</span> : null}
            <span
              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                isActive
                  ? "bg-brand-lime/40 text-brand-dark"
                  : "bg-brand-sand text-brand-dark/70"
              }`}
            >
              {EMPLOYEE_STATUSES.find((s) => s.value === employee.status)?.label}
            </span>
          </div>
        </div>
        <ConfirmSubmitButton
          formAction={deleteEmployee.bind(null, employee.id)}
          confirmMessage={`حذف «${displayName(employee)}» نهائياً؟`}
          className="rounded-full border border-red-200 px-3 py-1 text-xs text-red-600 transition hover:bg-red-50"
        >
          حذف الموظف
        </ConfirmSubmitButton>
      </div>

      <fieldset className="grid gap-3 md:grid-cols-2">
        <legend className="mb-2 text-xs font-semibold text-brand-dark/50">
          المعلومات الأساسية
        </legend>
        <label className="flex flex-col gap-2 text-sm">
          الاسم الكامل
          <input
            name={field("name")}
            type="text"
            defaultValue={employee.name}
            placeholder="مثال: أم أحمد"
            autoFocus={isNew}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          الوظيفة / المهمة
          <input
            name={field("role")}
            type="text"
            defaultValue={employee.role}
            placeholder="مثال: تحضير العجين"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          مجال العمل
          <select
            name={field("work_area")}
            defaultValue={employee.work_area}
            className={inputClass}
          >
            {WORK_AREAS.map((area) => (
              <option key={area.value} value={area.value}>
                {area.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-sm">
          رقم الهاتف
          <input
            name={field("phone")}
            type="tel"
            dir="ltr"
            defaultValue={employee.phone}
            placeholder="09xxxxxxxx"
            className={`${inputClass} text-right`}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          تاريخ المباشرة
          <input
            name={field("hire_date")}
            type="date"
            defaultValue={employee.hire_date}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          الحالة
          <select
            name={field("status")}
            defaultValue={employee.status}
            className={inputClass}
          >
            {EMPLOYEE_STATUSES.map((status) => (
              <option key={status.value} value={status.value}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
      </fieldset>

      <fieldset className="grid gap-3 md:grid-cols-2">
        <legend className="mb-2 text-xs font-semibold text-brand-dark/50">
          الأجر
        </legend>
        <label className="flex flex-col gap-2 text-sm">
          قيمة الأجر (ليرة جديدة)
          <input
            name={field("wage")}
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            defaultValue={employee.wage}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-2 text-sm">
          نوع الأجر
          <select
            name={field("wage_type")}
            defaultValue={employee.wage_type}
            className={inputClass}
          >
            {WAGE_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-xs font-semibold text-brand-dark/50">
          أوقات الدوام
        </legend>
        <div className="flex flex-wrap gap-2" role="group" aria-label="أيام الدوام">
          {WORK_DAYS.map((day) => (
            <label
              key={day.value}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-brand-sand bg-white px-3 py-1.5 text-sm text-brand-dark transition has-checked:border-brand-lime has-checked:bg-brand-lime/40"
            >
              <input
                type="checkbox"
                name={field("days")}
                value={day.value}
                defaultChecked={employee.work_days.includes(day.value)}
                className="h-4 w-4 accent-brand-dark"
              />
              {day.label}
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 md:max-w-md">
          <label className="flex flex-col gap-2 text-sm">
            من الساعة
            <input
              name={field("start_time")}
              type="time"
              defaultValue={employee.start_time}
              className={inputClass}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm">
            إلى الساعة
            <input
              name={field("end_time")}
              type="time"
              defaultValue={employee.end_time}
              className={inputClass}
            />
          </label>
        </div>
      </fieldset>

      <label className="flex flex-col gap-2 text-sm">
        ملاحظات
        <textarea
          name={field("notes")}
          rows={2}
          defaultValue={employee.notes}
          placeholder="أي معلومات إضافية: سلفة، إجازة، طريقة الدفع..."
          className={inputClass}
        />
      </label>

      <dl className="grid grid-cols-2 gap-2 rounded-xl bg-white px-4 py-3 text-xs text-brand-dark/70 lg:grid-cols-5">
        <div>
          <dt>الدوام اليومي</dt>
          <dd className="font-semibold text-brand-dark tabular-nums">
            {formatHours(dailyHours)}
          </dd>
        </div>
        <div>
          <dt>الدوام الأسبوعي</dt>
          <dd className="font-semibold text-brand-dark tabular-nums">
            {formatHours(weeklyHours(employee))}
          </dd>
        </div>
        <div>
          <dt>الأجر الشهري التقديري</dt>
          <dd className="font-semibold text-brand-dark tabular-nums">
            {formatMoney(monthlyWage(employee))}
            {employee.wage_type !== "monthly" ? (
              <span className="font-normal text-brand-dark/50">
                {" "}
                (أجر {wageTypeLabel(employee)})
              </span>
            ) : null}
          </dd>
        </div>
        <div>
          <dt>المدفوع عن هذا الشهر</dt>
          <dd className="font-semibold text-brand-dark tabular-nums">
            {formatMoney(paidThisMonth)}
          </dd>
        </div>
        <div>
          <dt>المستحق له الآن</dt>
          <dd className="font-semibold text-brand-dark tabular-nums">{formatMoney(owed)}</dd>
        </div>
      </dl>
    </div>
  );
}
