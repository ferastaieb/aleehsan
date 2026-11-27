"use client";

import { useEffect } from "react";

/**
 * Next.js ignores the #hash when a server action redirects, and resets to the
 * top. This re-renders with every server update of the page, so it runs after
 * each redirect, including repeated ones to the same URL.
 */
export default function ScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) {
      document.getElementById(id)?.scrollIntoView({ block: "start" });
    }
  });

  return null;
}
