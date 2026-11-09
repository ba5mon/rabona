"use client";
import { useT } from "./I18n";

/** Translated text: `<T>Play today</T>`. The English is the key (src/i18n/<lang>.json); missing ones stay English. */
export function T({ children, vars }: { children: string | number; vars?: Record<string, string | number> }) {
  const t = useT();
  return <>{typeof children === "string" ? t(children, vars) : children}</>;
}
