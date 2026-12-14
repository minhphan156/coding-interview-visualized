// S8: request persistent storage on first interaction so the home-screen
// (standalone) container keeps progress across evictions.
"use client";

import { useEffect } from "react";

export function StoragePersist() {
  useEffect(() => {
    let interacted = false;
    const request = () => {
      if (interacted) return;
      interacted = true;
      navigator.storage?.persist?.().catch(() => {});
      window.removeEventListener("click", request);
      window.removeEventListener("keydown", request);
    };
    window.addEventListener("click", request);
    window.addEventListener("keydown", request);
    return () => {
      window.removeEventListener("click", request);
      window.removeEventListener("keydown", request);
    };
  }, []);
  return null;
}