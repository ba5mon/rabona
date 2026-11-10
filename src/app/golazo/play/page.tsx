"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { GolazoGame } from "@/components/game/GolazoGame";
import { useGolazoAccess } from "@/lib/golazo";

/** DAILY GOLAZO's game screen. Locked for players until GOLAZO_OPEN=on: they're sent to the "coming soon" page. */
export default function GolazoPlayPage() {
  const router = useRouter();
  const access = useGolazoAccess().data;
  const allowed = !!access && (access.open || access.admin);
  useEffect(() => { if (access && !allowed) router.replace("/golazo"); }, [access, allowed, router]);
  if (!allowed) return <div className="card mx-auto h-72 max-w-2xl animate-pulse" />;
  return <GolazoGame />;
}
