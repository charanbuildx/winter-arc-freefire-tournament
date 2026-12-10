import { Sparkles } from "lucide-react";

export default function GlobalLoading() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 shadow-[0_0_25px_rgba(56,189,248,0.28)]">
        <Sparkles className="h-7 w-7 text-sky-300" />
      </div>
      <p className="mt-4 font-display text-lg font-bold uppercase tracking-[0.25em] text-sky-300">
        LOADING WINTER ARC ARENA...
      </p>
    </div>
  );
}
