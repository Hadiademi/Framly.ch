"use client";

import { useEffect } from "react";

/**
 * Lands on the part an address names ("/profile#notifications", from an
 * e-mail). The page arrives in pieces, so the browser has often looked for
 * the part before it was there.
 */
export function HashTarget() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id && window.scrollY === 0) document.getElementById(id)?.scrollIntoView();
  }, []);
  return null;
}
