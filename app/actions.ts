"use server";

import { incrementVisitors } from "@/lib/db";

export async function recordVisit() {
  await incrementVisitors();
}
