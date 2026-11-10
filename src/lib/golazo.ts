"use client";
import { useApi } from "@/lib/api";

/** Whether DAILY GOLAZO is open to players, and whether you're an admin (src/server/golazo.ts). */
export interface GolazoAccess { open: boolean; admin: boolean }
export const useGolazoAccess = () => useApi<GolazoAccess>("/api/golazo");
