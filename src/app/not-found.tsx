import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="glass-panel max-w-md rounded-2xl p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/35 bg-sky-500/10 text-sky-400">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h1 className="mt-4 font-display text-4xl font-bold uppercase text-metallic">
          404 — SECTOR NOT FOUND
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          The page or registration route you requested could not be located.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/" className="btn-frost rounded-xl px-5 py-2.5 text-xs uppercase">
            Return Home
          </Link>
          <Link href="/track" className="btn-silver rounded-xl px-5 py-2.5 text-xs font-semibold">
            Track Registration
          </Link>
        </div>
      </div>
    </div>
  );
}
