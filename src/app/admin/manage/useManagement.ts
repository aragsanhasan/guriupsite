"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/app/lib/firebase";

type Resource = "overview" | "campaigns" | "ads";

export async function managementRequest<T>(resource: Resource, init: RequestInit = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw Error("Sign in to continue.");
  const token = await user.getIdToken();
  const response = await fetch("/api/admin/manage/" + resource, {
    ...init, cache: "no-store",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Request failed.");
  return result;
}

export function useManagement<T>(resource: Resource) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function stop() {
      controller?.abort();
      clearTimeout(timer);
    }
    const unsubscribe = onAuthStateChanged(auth, user => {
      stop();
      setData(null);
      setError(user ? "" : "Sign in to continue.");
      if (!user) return;
      controller = new AbortController();
      const { signal } = controller;
      async function refresh() {
        try {
          const result = await managementRequest<T>(resource, { signal });
          if (!signal.aborted) {
            setData(result);
            setError("");
          }
        } catch (err) {
          if (!signal.aborted) {
            setData(null);
            setError(err instanceof Error ? err.message : "Request failed.");
          }
        }
        if (!signal.aborted && resource !== "campaigns") timer = setTimeout(refresh, 30_000);
      }
      void refresh();
    });
    return () => { unsubscribe(); stop(); };
  }, [resource]);
  return { data, error };
}
