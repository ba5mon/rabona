"use client";
import { useApi } from "@/lib/api";

/** Whether DAILY GOLAZO is open to players, whether you're an admin, and (if it opens on a date) when (src/server/golazo.ts). */
export interface GolazoAccess { open: boolean; admin: boolean; opensAt: string | null; opensIn: number | null }
export const useGolazoAccess = () => useApi<GolazoAccess>("/api/golazo");
