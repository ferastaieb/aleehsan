"use client";

import { useEffect, useRef, useState } from "react";

import type { OperationContext, OperationId, Values } from "@/lib/accounting/operations";

import OperationForm from "./OperationForm";

/** Opens one guided form at a time and shows what was saved afterwards. */
export function useGuidedStep(context: OperationContext, accountNames: [string, string][]) {
  const [open, setOpen] = useState<{ id: OperationId; preset: Values; run: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  // The button that opened the form may be far below it.
  useEffect(() => {
    if (open || message) top.current?.scrollIntoView({ block: "start" });
  }, [open, message]);

  return {
    top,
    start: (id: OperationId, preset: Values = {}) => {
      setMessage(null);
      setOpen((current) => ({ id, preset, run: (current?.run ?? 0) + 1 }));
    },
    notice: message ? (
      <p role="status" className="mb-6 rounded-xl bg-brand-lime px-5 py-4 font-bold">{message}</p>
    ) : null,
    form: open ? (
      <OperationForm
        key={open.run}
        id={open.id}
        context={context}
        preset={open.preset}
        accountNames={accountNames}
        onClose={() => setOpen(null)}
        onSaved={(saved) => {
          setOpen(null);
          setMessage(saved);
        }}
      />
    ) : null,
  };
}
