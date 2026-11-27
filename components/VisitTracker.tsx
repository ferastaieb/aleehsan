"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { recordVisit } from "@/app/actions";

const STORAGE_KEY = "charty_last_visit";

/** Counts each browser once per day, wherever it lands on the public site. */
export default function VisitTracker() {
  const isAdmin = usePathname().startsWith("/admin");

  useEffect(() => {
    if (isAdmin) return;
    const today = new Date().toLocaleDateString("en-CA");
    try {
      if (localStorage.getItem(STORAGE_KEY) === today) return;
      localStorage.setItem(STORAGE_KEY, today);
    } catch {
      // Storage blocked (private mode): still count the visit.
    }
    recordVisit().catch(() => {});
  }, [isAdmin]);

  return null;
}
