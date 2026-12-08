import type { ReactNode } from "react";

/** Evenly spaced children, vertical unless `row`. */
export function Stack({ row, children }: { row?: boolean; children: ReactNode }) {
  return <div className={row ? "stack stack-row" : "stack"}>{children}</div>;
}
