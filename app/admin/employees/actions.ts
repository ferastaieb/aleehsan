"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAdmin } from "@/lib/auth";
import { loadPayroll, savePayroll } from "@/lib/db";
import {
  WORK_DAYS,
  isDateOnly,
  isEmployeeStatus,
  isMonth,
  isTime,
  isWageType,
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
  revalidatePath("/expenses");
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

export async function addSalaryPayment(formData: FormData) {
  await requireAdmin();
  const payroll = await loadWithFormEdits(formData);

  const employee = payroll.employees.find(
    (candidate) => candidate.id === Number(formData.get("payment_employee")),
  );
  const amount = Number(formData.get("payment_amount"));
  const period = formData.get("payment_period");
  const paidOn = formData.get("payment_paid_on");

  if (
    !employee ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !isMonth(period) ||
    !isDateOnly(paidOn)
  ) {
    await persist(payroll, "payment_error=1#payments");
    return;
  }

  payroll.payments.push({
    id: payroll.payments.reduce((maxId, payment) => Math.max(maxId, payment.id), 0) + 1,
    employee_id: employee.id,
    employee_name: employee.name || "موظف بدون اسم",
    amount,
    period,
    paid_on: paidOn,
    note: readText(formData, "payment_note", ""),
    created_at: new Date().toISOString(),
  });

  await persist(payroll, "payment_added=1#payments");
}

export async function deleteSalaryPayment(paymentId: number, formData: FormData) {
  await requireAdmin();
  const payroll = await loadWithFormEdits(formData);
  payroll.payments = payroll.payments.filter((payment) => payment.id !== paymentId);
  await persist(payroll, "payment_deleted=1#payments");
}
