"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ADMIN_SALARIES, CASH, COST_OF_SALES, WAGES_DUE } from "@/lib/accounting/chart";
import { wagesDue } from "@/lib/accounting/context";
import { LedgerError, addEntry, reverseEntry, round2 } from "@/lib/accounting/engine";
import { salaryMemo } from "@/lib/accounting/seed";
import { requireAdmin } from "@/lib/auth";
import { loadPayroll, savePayroll, updateLedger } from "@/lib/db";
import {
  WORK_DAYS,
  formatMonth,
  isDateOnly,
  isEmployeeStatus,
  isMonth,
  isTime,
  isWageType,
  todayInSyria,
} from "@/lib/employees";
import type { Employee, Payroll } from "@/lib/types";

const PAGE_PATH = "/admin/employees";

function readText(formData: FormData, key: string, fallback: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : fallback;
}

// Every button on the page submits the whole form, so adding or deleting
// also keeps unsaved edits on the employee cards.
function applyFormEdits(employees: Employee[], formData: FormData) {
  const ids = new Set(
    formData
      .getAll("employee_id")
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value)),
  );

  return employees.map((employee): Employee => {
    if (!ids.has(employee.id)) {
      return employee;
    }
    const field = (name: string) => `employee_${name}_${employee.id}`;

    const wage = Number(formData.get(field("wage")));
    const wageType = formData.get(field("wage_type"));
    const status = formData.get(field("status"));
    const startTime = formData.get(field("start_time"));
    const endTime = formData.get(field("end_time"));
    const hireDate = readText(formData, field("hire_date"), employee.hire_date);
    const checkedDays = new Set(formData.getAll(field("days")));

    return {
      ...employee,
      name: readText(formData, field("name"), employee.name),
      role: readText(formData, field("role"), employee.role),
      work_area: formData.get(field("work_area")) === "admin" ? "admin" : "production",
      phone: readText(formData, field("phone"), employee.phone),
      wage: Number.isFinite(wage) && wage >= 0 ? wage : employee.wage,
      wage_type: isWageType(wageType) ? wageType : employee.wage_type,
      work_days: WORK_DAYS.map((day) => day.value).filter((day) =>
        checkedDays.has(day),
      ),
      start_time: isTime(startTime) ? startTime : employee.start_time,
      end_time: isTime(endTime) ? endTime : employee.end_time,
      hire_date: hireDate === "" || isDateOnly(hireDate) ? hireDate : employee.hire_date,
      status: isEmployeeStatus(status) ? status : employee.status,
      notes: readText(formData, field("notes"), employee.notes),
    };
  });
}

async function loadWithFormEdits(formData: FormData): Promise<Payroll> {
  const payroll = await loadPayroll();
  return { ...payroll, employees: applyFormEdits(payroll.employees, formData) };
}

async function persist(payroll: Payroll, query: string): Promise<never> {
  await savePayroll(payroll);
  revalidatePath(PAGE_PATH);
  redirect(`${PAGE_PATH}?${query}`);
}

export async function saveEmployeesForm(formData: FormData) {
  await requireAdmin();
  await persist(await loadWithFormEdits(formData), "saved=1");
}

export async function addEmployee(formData: FormData) {
  await requireAdmin();
  const payroll = await loadWithFormEdits(formData);
  const id =
    payroll.employees.reduce((maxId, employee) => Math.max(maxId, employee.id), 0) + 1;

  payroll.employees.push({
    id,
    name: "",
    role: "",
    work_area: "production",
    phone: "",
    wage: 0,
    wage_type: "monthly",
    work_days: ["sat", "sun", "mon", "tue", "wed", "thu"],
    start_time: "09:00",
    end_time: "17:00",
    hire_date: "",
    status: "active",
    notes: "",
    created_at: new Date().toISOString(),
  });

  await persist(payroll, `new=${id}#employee-${id}`);
}

export async function deleteEmployee(employeeId: number, formData: FormData) {
  await requireAdmin();
  const payroll = await loadWithFormEdits(formData);
  payroll.employees = payroll.employees.filter(
    (employee) => employee.id !== employeeId,
  );
  await persist(payroll, "deleted=1");
}

/** Saves the payment (or its removal) and its accounting entry together. */
async function savePayment(
  formData: FormData,
  apply: Parameters<typeof updateLedger>[0],
  query: string,
): Promise<never> {
  let problem: string | null = null;
  try {
    await updateLedger(apply);
  } catch (error) {
    if (!(error instanceof LedgerError)) throw error;
    problem = error.message;
  }
  if (problem) {
    // Keep the edits typed on the employee cards even when the payment fails.
    await persist(
      await loadWithFormEdits(formData),
      `payment_error=${encodeURIComponent(problem)}#payments`,
    );
  }
  revalidatePath(PAGE_PATH);
  redirect(`${PAGE_PATH}?${query}`);
}

export async function addSalaryPayment(formData: FormData) {
  await requireAdmin();
  const amount = round2(Number(formData.get("payment_amount")));
  const period = formData.get("payment_period");
  const paidOn = formData.get("payment_paid_on");
  const note = readText(formData, "payment_note", "");

  await savePayment(
    formData,
    async (ledger) => {
      const payroll = await loadWithFormEdits(formData);
      const employee = payroll.employees.find(
        (candidate) => candidate.id === Number(formData.get("payment_employee")),
      );
      if (
        !employee ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !isMonth(period) ||
        !isDateOnly(paidOn)
      ) {
        throw new LedgerError("اختر الموظف وأدخل مبلغاً أكبر من صفر وتاريخ الدفع.");
      }

      // Taken from the entries too: a deleted payment's number is not reused.
      const id =
        Math.max(
          0,
          ...payroll.payments.map((payment) => payment.id),
          ...ledger.entries.map((entry) => Number(/^salary:(\d+)$/.exec(entry.ref ?? "")?.[1] ?? 0)),
        ) + 1;
      const employeeName = employee.name || "موظف بدون اسم";

      // Wages already charged to batches settle what is owed; the rest is a
      // cost of its own.
      const owed =
        employee.work_area === "admin" ? 0 : Math.min(amount, Math.max(0, wagesDue(ledger)));
      const rest = round2(amount - owed);
      const { ledger: next } = addEntry(ledger, {
        draft: {
          date: paidOn,
          memo: salaryMemo(formatMonth(period)),
          kind: "salary",
          lines: [
            { account: WAGES_DUE, debit: owed, credit: 0 },
            {
              account: employee.work_area === "admin" ? ADMIN_SALARIES : COST_OF_SALES,
              debit: rest,
              credit: 0,
            },
            { account: CASH, debit: 0, credit: amount },
          ].filter((line) => line.debit > 0 || line.credit > 0),
          party: employeeName,
          period,
          ref: `salary:${id}`,
          ...(note ? { note } : {}),
        },
      });

      return {
        ledger: next,
        payroll: {
          ...payroll,
          payments: [
            ...payroll.payments,
            {
              id,
              employee_id: employee.id,
              employee_name: employeeName,
              amount,
              period,
              paid_on: paidOn,
              note,
              created_at: new Date().toISOString(),
            },
          ],
        },
      };
    },
    "payment_added=1#payments",
  );
}

export async function deleteSalaryPayment(paymentId: number, formData: FormData) {
  await requireAdmin();
  await savePayment(
    formData,
    async (ledger) => {
      const payroll = await loadWithFormEdits(formData);
      const entry = ledger.entries.find(
        (item) => item.ref === `salary:${paymentId}` && item.reversed_by === undefined,
      );
      return {
        ledger: entry ? reverseEntry(ledger, entry.id, todayInSyria()).ledger : ledger,
        payroll: {
          ...payroll,
          payments: payroll.payments.filter((payment) => payment.id !== paymentId),
        },
      };
    },
    "payment_deleted=1#payments",
  );
}
