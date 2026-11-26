import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import type { FloodMapProps } from "./types";

const Impl = lazy(() => import("./FloodMapImpl"));

function Fallback() {
  return <div className="flex h-full w-full items-center justify-center bg-surface text-sm text-muted-foreground">Loading map…</div>;
}

export function FloodMap(props: FloodMapProps) {
  return (
    <ClientOnly fallback={<Fallback />}>
      <Suspense fallback={<Fallback />}>
        <Impl {...props} />
      </Suspense>
    </ClientOnly>
  );
}
