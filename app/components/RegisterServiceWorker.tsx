"use client";

import { useEffect } from "react";
import { isNativeApp } from "@/lib/api";

export default function RegisterServiceWorker() {
  useEffect(() => {
    if (isNativeApp()) return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // The app stays usable in browsers that reject service workers.
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
