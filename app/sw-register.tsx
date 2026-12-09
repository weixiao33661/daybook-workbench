"use client";
import { useEffect } from "react";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export default function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (
      window.location.protocol !== "https:" &&
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1"
    ) {
      return;
    }
    const scope = `${BASE_PATH}/`;
    navigator.serviceWorker.register(`${BASE_PATH}/sw.js`, { scope }).catch(() => undefined);
  }, []);
  return null;
}
