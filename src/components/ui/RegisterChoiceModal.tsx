"use client";

import React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { User, Users, X, ArrowRight, ShieldCheck } from "lucide-react";
import type { TournamentSlotBreakdown } from "@/lib/slots";

interface RegisterChoiceModalProps {
  open: boolean;
  onClose: () => void;
  individualFee: number;
  squadFee: number;
  slots?: TournamentSlotBreakdown;
}

export function RegisterChoiceModal({
  open,
  onClose,
  individualFee,
  squadFee,
  slots,
}: RegisterChoiceModalProps) {
  const soloSoldOut = slots?.solo.soldOut ?? false;
  const squadSoldOut = slots?.squad.soldOut ?? false;
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 10 }}
            transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel relative w-full max-w-2xl rounded-2xl p-6 sm:p-8"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close registration choice modal"
              className="absolute right-4 top-4 rounded-lg border border-slate-200/15 p-2 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-6">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
                <ShieldCheck className="h-3.5 w-3.5" /> Choose Entry Category
              </span>
              <h2 className="mt-3 font-display text-3xl font-bold tracking-wide text-metallic">
                REGISTER FOR WINTER ARC
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Limited Solo &amp; Squad slots • UPI QR manual verification • Instant Registration ID
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {soloSoldOut ? (
                <div className="flex flex-col justify-between rounded-xl border border-rose-400/30 bg-rose-500/[0.06] p-5 opacity-80">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
                        <User className="h-6 w-6" />
                      </div>
                      <span className="font-mono-code text-2xl font-bold text-white">
                        ₹{individualFee}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold text-white">
                      INDIVIDUAL PLAYER
                    </h3>
                    <p className="mt-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                      SOLD OUT ({slots?.solo.occupied ?? 12} / {slots?.solo.limit ?? 12})
                    </p>
                  </div>
                  <div className="mt-5 text-xs font-semibold uppercase tracking-wider text-rose-300">
                    Solo Slots Full
                  </div>
                </div>
              ) : (
                <Link
                  href="/register/individual"
                  onClick={onClose}
                  className="glass-panel-hover group flex flex-col justify-between rounded-xl border border-slate-200/15 bg-white/[0.03] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                        <User className="h-6 w-6" />
                      </div>
                      <span className="font-mono-code text-2xl font-bold text-white">
                        ₹{individualFee}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold text-white">
                      INDIVIDUAL PLAYER
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      Solo entry for 1 player. Requires Free Fire UID, IGN, contact info, and
                      eligibility confirmation.
                    </p>
                    {slots && (
                      <p className="mt-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                        {slots.solo.available} / {slots.solo.limit} SOLO SLOTS AVAILABLE
                      </p>
                    )}
                  </div>
                  <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-sky-400 group-hover:translate-x-1 transition-transform">
                    <span>Continue as Individual</span>
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </Link>
              )}

              {squadSoldOut ? (
                <div className="flex flex-col justify-between rounded-xl border border-rose-400/30 bg-rose-500/[0.06] p-5 opacity-80">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
                        <Users className="h-6 w-6" />
                      </div>
                      <span className="font-mono-code text-2xl font-bold text-rose-200">
                        ₹{squadFee}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold text-white">
                      SQUAD OF FOUR
                    </h3>
                    <p className="mt-1.5 text-xs font-bold uppercase tracking-wider text-rose-300">
                      SOLD OUT ({slots?.squad.occupied ?? 12} / {slots?.squad.limit ?? 12})
                    </p>
                  </div>
                  <div className="mt-5 text-xs font-semibold uppercase tracking-wider text-rose-300">
                    Squad Slots Full
                  </div>
                </div>
              ) : (
                <Link
                  href="/register/squad"
                  onClick={onClose}
                  className="glass-panel-hover group flex flex-col justify-between rounded-xl border border-sky-400/30 bg-sky-500/[0.06] p-5"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
                        <Users className="h-6 w-6" />
                      </div>
                      <span className="font-mono-code text-2xl font-bold text-sky-300">
                        ₹{squadFee}
                      </span>
                    </div>
                    <h3 className="mt-4 font-display text-xl font-bold text-white">
                      SQUAD OF FOUR
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                      4-player team entry submitted by Squad Captain. Enforces unique Free Fire UIDs
                      across the tournament.
                    </p>
                    {slots && (
                      <p className="mt-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                        {slots.squad.available} / {slots.squad.limit} SQUAD SLOTS AVAILABLE
                      </p>
                    )}
                  </div>
                  <div className="mt-5 flex items-center gap-2 text-sm font-semibold text-sky-300 group-hover:translate-x-1 transition-transform">
                    <span>Register 4-Player Squad</span>
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </Link>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
