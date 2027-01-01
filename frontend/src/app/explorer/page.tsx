import React, { Suspense } from "react";
import { ExplorerWorkbench } from "@/components/explorer-workbench";

export default function ExplorerPage() {
  return (
    <Suspense
      fallback={
        <div className="surface-card h-72 animate-pulse rounded-xl bg-surface-muted" />
      }
    >
      <ExplorerWorkbench />
    </Suspense>
  );
}
