import type { Employee, EmployeeStatus, WageType, WorkDay } from "./types";

export const WORK_DAYS: { value: WorkDay; label: string }[] = [
  { value: "sat", label: "السبت" },
  { value: "sun", label: "الأحد" },
  { value: "mon", label: "الإثنين" },
  { value: "tue", label: "الثلاثاء" },
  { value: "wed", label: "الأربعاء" },
  { value: "thu", label: "الخميس" },
  { value: "fri", label: "الجمعة" },
];

export const WAGE_TYPES: { value: WageType; label: string }[] = [
  { value: "batch", label: "على كل عيار" },
  { value: "monthly", label: "شهري" },
  { value: "weekly", label: "أسبوعي" },
  { value: "daily", label: "يومي" },
  { value: "hourly", label: "بالساعة" },
];

export const EMPLOYEE_STATUSES: { value: EmployeeStatus; label: string }[] = [
  { value: "active", label: "على رأس العمل" },
  { value: "paused", label: "متوقف" },
];

export const WORK_AREAS: { value: Employee["work_area"]; label: string }[] = [
  { value: "production", label: "إنتاج (عجن، طباعة، شوي، تغليف)" },
  { value: "admin", label: "إدارة" },
];

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

// Average weeks in a month, used to turn weekly figures into monthly ones.
const WEEKS_PER_MONTH = 52 / 12;
// Three or four batches a week.
const BATCHES_PER_MONTH = 3.5 * WEEKS_PER_MONTH;

export function isWorkDay(value: unknown): value is WorkDay {
  return WORK_DAYS.some((day) => day.value === value);
}

export function isWageType(value: unknown): value is WageType {
  return WAGE_TYPES.some((type) => type.value === value);
}

export function isEmployeeStatus(value: unknown): value is EmployeeStatus {
  return EMPLOYEE_STATUSES.some((status) => status.value === value);
}

export function isTime(value: unknown): value is string {
  return typeof value === "string" && TIME_PATTERN.test(value);
}

export function isDateOnly(value: unknown): value is string {
  return (
    typeof value === "string" &&
    DATE_PATTERN.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

/** "YYYY-MM" */
export function isMonth(value: unknown): value is string {
  return typeof value === "string" && MONTH_PATTERN.test(value);
}

const monthFormatter = new Intl.DateTimeFormat("ar-SY", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "2026-11" → "تشرين الثاني ٢٠٢٦" */
export function formatMonth(period: string): string {
  const match = MONTH_PATTERN.exec(period);
  if (!match) return period;
  return monthFormatter.format(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, 1),
  );
}

const dayFormatter = new Intl.DateTimeFormat("ar-SY", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "2026-11-27" → "٢٧ تشرين الثاني ٢٠٢٦" */
export function formatDay(date: string): string {
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  return Number.isNaN(timestamp) ? date : dayFormatter.format(timestamp);
}

/** Today in Syria as "YYYY-MM-DD", whatever the server's time zone. */
export function todayInSyria(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Damascus",
  }).format(new Date());
}

/** `count` months ending with `from`'s month, newest first, as "YYYY-MM". */
export function recentMonths(from: string, count: number): string[] {
  const year = Number(from.slice(0, 4));
  const month = Number(from.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - index, 1));
    return date.toISOString().slice(0, 7);
  });
}

function toMinutes(time: string): number | null {
  const match = TIME_PATTERN.exec(time);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Length of one shift in hours; a shift that ends before it starts runs past midnight. */
export function shiftHours(start: string, end: string): number {
  const startMinutes = toMinutes(start);
  const endMinutes = toMinutes(end);
  if (startMinutes === null || endMinutes === null) return 0;
  let diff = endMinutes - startMinutes;
  if (diff < 0) diff += 24 * 60;
  return diff / 60;
}

export function weeklyHours(employee: Employee): number {
  return (
    shiftHours(employee.start_time, employee.end_time) *
    employee.work_days.length
  );
}

/** Estimated monthly pay, whatever the wage period is. */
export function monthlyWage(employee: Employee): number {
  switch (employee.wage_type) {
    case "batch":
      return employee.wage * BATCHES_PER_MONTH;
    case "monthly":
      return employee.wage;
    case "weekly":
      return employee.wage * WEEKS_PER_MONTH;
    case "daily":
      return employee.wage * employee.work_days.length * WEEKS_PER_MONTH;
    case "hourly":
      return employee.wage * weeklyHours(employee) * WEEKS_PER_MONTH;
  }
}

const timeFormatter = new Intl.DateTimeFormat("ar-SA", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});

/** "17:30" → "٥:٣٠ م" */
export function formatTime(time: string): string {
  const minutes = toMinutes(time);
  if (minutes === null) return "—";
  return timeFormatter.format(
    Date.UTC(1970, 0, 1, Math.floor(minutes / 60), minutes % 60),
  );
}
