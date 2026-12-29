export const inputClass =
  "min-h-12 w-full rounded-xl border border-brand-ink/25 bg-white px-4 py-2 text-base text-brand-ink";

export const primaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-full bg-brand-dark px-6 font-bold text-white hover:bg-[#17402a] disabled:cursor-not-allowed disabled:opacity-60";

export const secondaryButton =
  "inline-flex min-h-12 items-center justify-center rounded-full border border-brand-ink/25 bg-white px-6 font-bold text-brand-ink hover:bg-brand-ivory disabled:opacity-60";

/** Sent with every save so a retry after a lost connection is stored once. */
export const newKey = () => Math.random().toString(36).slice(2, 12);
