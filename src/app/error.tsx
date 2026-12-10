"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("WINTER ARC route error:", error);
  }, [error]);

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="glass-panel max-w-md rounded-2xl p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 text-rose-300">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-3xl font-bold uppercase text-metallic">
          SOMETHING WENT WRONG
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          An unexpected error occurred while loading this page. Your registration and database
          records remain safe.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="btn-frost inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs uppercase"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Try Again
          </button>
          <Link href="/" className="btn-silver rounded-xl px-5 py-2.5 text-xs font-semibold">
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
