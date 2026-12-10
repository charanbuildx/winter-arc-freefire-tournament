"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  X,
  Shield,
  Trophy,
  Sparkles,
  UserCheck,
  Zap,
  ZapOff,
  LogIn,
  Home,
  Search,
  ScrollText,
  Phone,
  Gamepad2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePerformanceMode } from "@/components/providers/PerformanceProvider";
import type { UserRole } from "@/types/database";

interface NavbarProps {
  userRole: UserRole | null;
  userEmail: string | null;
  onOpenRegisterModal?: () => void;
}

const NAV_LINKS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/tournament", label: "Tournament", icon: Gamepad2 },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
  { href: "/rules", label: "Rules", icon: ScrollText },
  { href: "/track", label: "Track", icon: Search },
  { href: "/contact", label: "Contact", icon: Phone },
];

export function Navbar({ userRole, userEmail, onOpenRegisterModal }: NavbarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { liteMode, setLiteMode } = usePerformanceMode();

  const adminHref =
    userRole === "super_admin"
      ? "/admin/super"
      : userRole === "organizer"
        ? "/admin/organizer"
        : null;

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200/15 bg-[#050608]/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-3 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/50 bg-sky-500/15 shadow-[0_0_20px_rgba(56,189,248,0.28)]">
            <Sparkles className="h-5 w-5 text-sky-300" strokeWidth={2.2} />
          </div>
          <div>
            <span className="font-display text-xl font-bold tracking-widest text-metallic">
              WINTER ARC
            </span>
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-400">
              IQOOXLUCKY Arena
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-1 xl:flex">
          {NAV_LINKS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider transition-colors",
                  active
                    ? "bg-sky-500/20 text-sky-200 border border-sky-400/30"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon className="h-3.5 w-3.5 text-sky-300" strokeWidth={2.2} />
                <span>{item.label}</span>
              </Link>
            );
          })}
          <Link
            href="/dashboard"
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold uppercase tracking-wider transition-colors",
              pathname === "/dashboard"
                ? "bg-sky-500/20 text-sky-200 border border-sky-400/30"
                : "text-slate-200 hover:bg-white/10 hover:text-white"
            )}
          >
            <UserCheck className="h-3.5 w-3.5 text-sky-300" strokeWidth={2.2} />
            <span>Dashboard</span>
          </Link>
        </nav>

        <div className="hidden items-center gap-2 xl:flex">
          <button
            type="button"
            onClick={() => setLiteMode(!liteMode)}
            title={liteMode ? "Switch to Full 3D Visuals" : "Enable Lite Performance Mode"}
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300/20 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-sky-400/50 hover:text-white"
          >
            {liteMode ? (
              <ZapOff className="h-4 w-4 text-amber-400" strokeWidth={2.2} />
            ) : (
              <Zap className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
            )}
            <span>{liteMode ? "Lite 3D" : "3D FX"}</span>
          </button>

          {adminHref ? (
            <Link
              href={adminHref}
              className="btn-silver flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold uppercase"
            >
              <Shield className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
              <span>{userRole === "super_admin" ? "Super Admin" : "Organizer"}</span>
            </Link>
          ) : !userEmail ? (
            <Link
              href="/login"
              className="btn-silver flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold uppercase"
            >
              <LogIn className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
              <span>Login</span>
            </Link>
          ) : null}

          {onOpenRegisterModal ? (
            <button
              type="button"
              onClick={onOpenRegisterModal}
              className="btn-frost min-h-[40px] rounded-xl px-4 py-2 text-xs uppercase tracking-wider"
            >
              Register Now
            </button>
          ) : (
            <Link
              href="/register"
              className="btn-frost flex min-h-[40px] items-center rounded-xl px-4 py-2 text-xs uppercase tracking-wider"
            >
              Register Now
            </Link>
          )}
        </div>

        {/* Tablet & Mobile Controls */}
        <div className="flex items-center gap-2 xl:hidden">
          <Link
            href="/register"
            className="btn-frost flex min-h-[40px] items-center rounded-lg px-3 py-2 text-xs uppercase tracking-wider"
          >
            Register
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200/20 bg-white/10 text-white"
          >
            {mobileOpen ? (
              <X className="h-5 w-5 text-white" strokeWidth={2.2} />
            ) : (
              <Menu className="h-5 w-5 text-white" strokeWidth={2.2} />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-slate-200/15 bg-[#080a0f] px-4 pb-5 pt-3 xl:hidden">
          <div className="grid gap-1 sm:grid-cols-2">
            {NAV_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium",
                    pathname === item.href
                      ? "bg-sky-500/20 text-sky-200"
                      : "text-slate-200 hover:bg-white/10"
                  )}
                >
                  <Icon className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <Link
              href="/dashboard"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              <UserCheck className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
              <span>Player Dashboard</span>
            </Link>
            <Link
              href={adminHref || "/login"}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              {adminHref ? (
                <Shield className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
              ) : (
                <LogIn className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
              )}
              <span>{adminHref ? "Admin Console" : "Login / Sign Up"}</span>
            </Link>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-200/10 pt-3">
            <button
              type="button"
              onClick={() => setLiteMode(!liteMode)}
              className="flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300/20 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200"
            >
              {liteMode ? (
                <ZapOff className="h-4 w-4 text-amber-400" />
              ) : (
                <Zap className="h-4 w-4 text-sky-300" />
              )}
              <span>{liteMode ? "Lite Mode ON (Tap for 3D)" : "3D FX ON (Tap for Lite)"}</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
