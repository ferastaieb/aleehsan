export type Settings = {
  id: number;
  total_surplus: number;
  disks_sold: number;
  families_supported: number;
  projects_launched: number;
  visitors_count: number;
  base_price: number;
  extra_price: number;
  project_title: string;
  progress_percent: number;
  remaining_amount: number;
  sales_points: string;
  updated_at: string;
};

export type Story = {
  id: number;
  title: string;
  description: string;
  image_url: string;
  position: number;
};

export type GalleryMediaType = "image" | "video";

export type GalleryItem = {
  id: number;
  title: string;
  description: string;
  media_url: string;
  media_type: GalleryMediaType;
  position: number;
};

export type Product = {
  id: number;
  name: string;
  description: string;
  image_url: string;
  price: number;
  /** Pieces in a bag; 0 when sold by the piece only. */
  pack_size: number;
  pack_price: number;
  sold: number;
  position: number;
};

export type DetailKind = "income" | "donation" | "expense" | "in-kind";

export type DetailEntry = {
  id: number;
  kind: DetailKind;
  description: string;
  amount: number | null;
  created_at: string;
};

export type Store = {
  settings: Settings;
  stories: Story[];
  gallery: GalleryItem[];
  products: Product[];
};

export type WageType =
  /** For each batch worked on; kept on account until paid. */
  | "batch"
  | "monthly"
  | "weekly"
  | "daily"
  | "hourly";

export type EmployeeStatus = "active" | "paused";

export type WorkDay = "sat" | "sun" | "mon" | "tue" | "wed" | "thu" | "fri";

export type Employee = {
  id: number;
  name: string;
  role: string;
  /** Decides whether wages are a production cost or an administrative one. */
  work_area: "production" | "admin";
  phone: string;
  wage: number;
  wage_type: WageType;
  work_days: WorkDay[];
  /** "HH:MM", 24-hour clock. */
  start_time: string;
  /** "HH:MM", 24-hour clock. */
  end_time: string;
  /** "YYYY-MM-DD", or "" when unknown. */
  hire_date: string;
  status: EmployeeStatus;
  notes: string;
  created_at: string;
};

export type SalaryPayment = {
  id: number;
  employee_id: number;
  /** Name at the time of payment, so history survives the employee being deleted. */
  employee_name: string;
  amount: number;
  /** Month the payment is for, "YYYY-MM". */
  period: string;
  /** "YYYY-MM-DD" */
  paid_on: string;
  note: string;
  created_at: string;
};

export type Payroll = {
  employees: Employee[];
  payments: SalaryPayment[];
};

/** A tool or machine on hand. Listing one does not touch the books. */
export type Equipment = {
  id: number;
  name: string;
  qty: number;
  note: string;
  /** The ledger entry that recorded its price, when it has one. */
  entry?: number;
  /** Set by the browser so a retried submit is saved once. */
  key?: string;
};

export type Recipe = {
  id: number;
  name: string;
  /** Pieces one batch gives; 0 when not written. */
  pieces: number;
  ingredients: { name: string; amount: string }[];
  method: string;
  updated_at: string;
  key?: string;
};

/** Private to the admin: never loaded by public pages. */
export type Workshop = {
  version: number;
  equipment: Equipment[];
  recipes: Recipe[];
};
