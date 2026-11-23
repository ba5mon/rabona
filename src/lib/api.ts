"use client";
import { useCallback, useEffect, useState } from "react";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    cache: "no-store",
  });
  const text = await res.text().catch(() => null);
  let data: { error?: string } | null = null;
  try { data = text ? JSON.parse(text) : {}; } catch { /* not JSON: a cut-off reply, or a proxy's or host's own page */ }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Request failed (${res.status})`);
  // An "OK" whose body couldn't be read used to come back as {}, and pages crashed reading it (Sentry RABONA-16,
  // RABONA-G: rows of undefined; RABONA-15: Invalid Date). Treat it as the network error it is, so "Retry" shows.
  if (data === null || text === null) throw new ApiError(0, "Network error — check your connection.");
  return data as T;
}

export function useApi<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(!!url);
  const load = useCallback(async () => {
    if (!url) return;
    setLoading(true);
    setError(null);
    try {
      setData(await api<T>(url));
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError(0, "Network error — check your connection."));
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, error, loading, reload: load, setData };
}
