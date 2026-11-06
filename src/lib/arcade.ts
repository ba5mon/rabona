"use client";
import { useApi } from "@/lib/api";

/** Whether Keepy-Uppy is open to players, whether you're an admin, and (if it opens on a date) when. */
export interface ArcadeAccess { open: boolean; admin: boolean; opensAt: string | null; opensIn: number | null }

/** Asks the server (src/server/arcade.ts): ARCADE_OPEN=on opens it now, ARCADE_OPEN_AT on a date with a countdown. */
export const useArcadeAccess = () => useApi<ArcadeAccess>("/api/arcade/keepy?access=1");
