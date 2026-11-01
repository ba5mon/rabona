"use client";
import { useApi } from "./api";
import type { AccountInfo } from "./shared";

export const useAccount = () => useApi<AccountInfo>("/api/account");
