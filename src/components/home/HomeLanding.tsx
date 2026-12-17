"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import gsap from "gsap";
import {
  Calendar,
  Clock,
  Shield,
  Users,
  User,
  Trophy,
  ChevronDown,
  ChevronRight,
  Megaphone,
  Gamepad2,
  Mail,
  Phone,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  Crosshair,
  Swords,
  Award,
} from "lucide-react";
import { HeroScene } from "@/components/three/HeroScene";
import { WeaponShowcaseCard } from "@/components/three/WeaponShowcase3D";
import {
  FeaturedCharactersAndPromo,
  HeroImageShowcase,
  SuppliedWeaponHighlight,
  WinterBattlefieldSection,
} from "@/components/home/AnimatedMediaSections";
import { CountdownTimer } from "@/components/ui/CountdownTimer";
import { RegisterChoiceModal } from "@/components/ui/RegisterChoiceModal";
import { usePerformanceMode } from "@/components/providers/PerformanceProvider";
import { useLiveSlots } from "@/hooks/useLiveSlots";
import { formatINR, formatISTDate, formatISTDateTime } from "@/lib/utils";
import type { PublicSiteBundle } from "@/lib/data/public";

interface HomeLandingProps {
  bundle: PublicSiteBundle;
}

const FEATURED_WEAPONS = [
  {
    name: "FROSTBITE AR-X",
    category: "Assault Rifle",
    variant: "assault_rifle" as const,
    accentColor: "#38bdf8",
    description:
      "Mid-to-long range precision assault platform engineered with frost-core stabilizers for squad engagements.",
    stats: [
      { label: "Damage", value: 84 },
      { label: "Accuracy", value: 88 },
      { label: "Rate of Fire", value: 79 },
    ],
  },
  {
    name: "CRIMSON ZERO SR-99",
    category: "Sniper Rifle",
    variant: "sniper_rifle" as const,
    accentColor: "#ef4444",
    description:
      "High-velocity marksman rifle with thermal optic shroud and crimson muzzle brake for long-range eliminations.",
    stats: [
      { label: "Damage", value: 96 },
      { label: "Range", value: 95 },
      { label: "Armor Pierce", value: 91 },
    ],
  },
  {
    name: "GLACIER VECTOR SMG",
    category: "Tactical SMG",
    variant: "tactical_smg" as const,
    accentColor: "#00e5ff",
    description:
      "Compact close-quarters rush SMG built for aggressive final-zone pushes and rapid squad wipes.",
    stats: [
      { label: "Rate of Fire", value: 94 },
      { label: "Mobility", value: 92 },
      { label: "Reload Speed", value: 87 },
    ],
  },
];

export function HomeLanding({ bundle }: HomeLandingProps) {
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const heroRef = useRef<HTMLDivElement>(null);
  const { prefersReducedMotion, liteMode } = usePerformanceMode();

  const {
    tournament,
    stats,
    announcements,
    matches,
    leaderboardPreview,
    contactInfo,
    faqItems,
    themeConfig,
    siteContent,
    visualSections,
    tournamentVisuals,
    assets3D,
    mediaGallery,
  } = bundle;

  useEffect(() => {
    if (prefersReducedMotion || liteMode || !heroRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from(".hero-stagger", {
        y: 22,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform",
      });
    }, heroRef);
    return () => ctx.revert();
  }, [prefersReducedMotion, liteMode]);

  const {
    slots,
    totalRegistrations: liveTotalRegistrations,
    totalPlayers: liveTotalPlayers,
    isLoading: slotsLoading,
    error: slotsError,
    refreshSlots,
  } = useLiveSlots({
    initialSlots: stats.slots,
    initialTotalRegistrations: stats.totalRegistrations,
    initialTotalPlayers: stats.totalPlayers,
    tournamentId: tournament.id,
  });

  const soloSlots = slots.solo;
  const squadSlots = slots.squad;
  const bannerImage =
    tournamentVisuals.banner_image_url ||
    visualSections.hero.banner_image_url ||
    themeConfig.hero_banner_url ||
    tournament.banner_url;

  return (
    <>
      {/* HERO SECTION */}
      <section
        ref={heroRef}
        className="relative overflow-hidden border-b border-slate-200/10 pb-20 pt-14 sm:pb-28 sm:pt-20"
      >
        {(bannerImage || mediaGallery.hero_bg_url) && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden opacity-25"
          >
            <Image
              src={bannerImage || mediaGallery.hero_bg_url}
              alt=""
              fill
              priority
              sizes="100vw"
              className={`object-cover ${prefersReducedMotion || liteMode ? "" : "animate-ken-burns"}`}
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#050608]/80 via-[#050608]/65 to-[#050608]" />
          </div>
        )}
        <HeroScene
          enable3D={themeConfig.enable_3d_hero}
          enableSnow={themeConfig.enable_snow_particles}
          showcaseMode={assets3D.hero_showcase_mode}
          snowCount={assets3D.snow_count}
          redAccentIntensity={assets3D.red_accent_intensity}
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="hero-stagger flex flex-wrap items-center gap-3">
                <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-sky-400/40 bg-sky-500/15 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-sky-200">
                  <Sparkles className="h-3.5 w-3.5 text-sky-300" strokeWidth={2.2} />
                  <span>{siteContent.hero_eyebrow}</span>
                  <span className="text-rose-400">
                    • {tournament.organizer_brand || "IQOOXLUCKY"}
                  </span>
                </div>
                {mediaGallery.brand_logo_url && (
                  <div className="flex h-8 items-center rounded-full border border-white/25 bg-white/95 px-3 py-1 shadow-[0_0_18px_rgba(56,189,248,0.25)]">
                    <Image
                      src={mediaGallery.brand_logo_url}
                      alt="Free Fire Logo"
                      width={82}
                      height={24}
                      className="h-4 w-auto object-contain"
                    />
                  </div>
                )}
              </div>

              <h1 className="hero-stagger mt-6 font-display text-5xl font-bold uppercase leading-[0.94] tracking-wider text-metallic sm:text-7xl lg:text-8xl">
                {visualSections.hero.heading || siteContent.hero_title}
              </h1>

              <p className="hero-stagger mt-3 font-display text-lg font-bold tracking-[0.16em] text-sky-300 sm:text-2xl">
                {visualSections.hero.subheading || siteContent.hero_subtitle}
              </p>

              <p className="hero-stagger mt-4 max-w-2xl text-sm leading-relaxed text-slate-200 sm:text-base">
                {visualSections.hero.description || tournament.description}
              </p>

              {/* Quick metadata pills */}
              <div className="hero-stagger mt-7 flex flex-wrap gap-3 text-xs sm:text-sm">
                <div className="glass-panel flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-slate-100">
                  <Calendar className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
                  <span>{formatISTDate(tournament.tournament_date)}</span>
                </div>
                <div className="glass-panel flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-slate-100">
                  <Trophy className="h-4 w-4 text-amber-400" strokeWidth={2.2} />
                  <span>Prize Pool: {tournament.prize_pool || "To Be Announced"}</span>
                </div>
                <div className="glass-panel flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-slate-100">
                  <Shield className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
                  <span>
                    Solo {formatINR(tournament.individual_fee)} • Squad{" "}
                    {formatINR(tournament.squad_fee)}
                  </span>
                </div>
              </div>

              {/* CTAs */}
              <div className="hero-stagger mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => setRegModalOpen(true)}
                  className="btn-frost flex min-h-[48px] items-center gap-2 rounded-xl px-7 py-3.5 text-sm uppercase tracking-wider sm:text-base"
                >
                  <span>
                    {tournamentVisuals.cta_button_label ||
                      visualSections.hero.primary_cta_label ||
                      "Register Now"}
                  </span>
                  <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                </button>
                <Link
                  href="/tournament"
                  className="btn-silver flex min-h-[48px] items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold uppercase tracking-wider sm:text-base"
                >
                  <Gamepad2 className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
                  <span>{visualSections.hero.secondary_cta_label || "Explore Tournament"}</span>
                </Link>
              </div>
            </div>

            {mediaGallery.show_hero_showcase && mediaGallery.hero_showcase_url && (
              <div className="hero-stagger lg:col-span-5">
                <HeroImageShowcase
                  imageUrl={mediaGallery.hero_showcase_url}
                  logoUrl={mediaGallery.brand_logo_url}
                  organizerBrand={tournament.organizer_brand || "IQOOXLUCKY"}
                  prizePool={tournament.prize_pool || "₹1,000"}
                />
              </div>
            )}
          </div>

          {/* Countdown + Live Slot Overview Card */}
          <div className="hero-stagger mt-12 grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-[0.24em] text-slate-300">
                Countdown to Battle — Asia/Kolkata (IST)
              </p>
              <CountdownTimer
                targetDate={tournament.tournament_date}
                startTime={tournament.start_time}
              />
            </div>

            <div className="glass-panel rounded-2xl p-5 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-slate-200/10 pb-3">
                <span className="text-xs font-semibold uppercase tracking-widest text-slate-300">
                  {tournamentVisuals.overview_heading || "Tournament Overview"}
                </span>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold uppercase text-emerald-300">
                  {tournament.status.replace("_", " ")}
                </span>
              </div>
              <div className="mt-3 space-y-2 text-xs text-slate-300 sm:text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-400">Organizer</span>
                  <span className="font-semibold text-white">
                    {tournament.organizer_brand || "IQOOXLUCKY"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Registrations Open</span>
                  <span className="font-semibold text-white">
                    {tournament.registration_opens_at
                      ? formatISTDateTime(tournament.registration_opens_at)
                      : "Open Now"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Solo Slots Available</span>
                  <span
                    className={`font-mono-code font-semibold ${
                      soloSlots.soldOut ? "text-rose-300" : "text-sky-300"
                    }`}
                  >
                    {soloSlots.soldOut
                      ? `SOLD OUT (${soloSlots.limit})`
                      : `${soloSlots.available} / ${soloSlots.limit}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Squad Slots Available</span>
                  <span
                    className={`font-mono-code font-semibold ${
                      squadSlots.soldOut ? "text-rose-300" : "text-sky-300"
                    }`}
                  >
                    {squadSlots.soldOut
                      ? `SOLD OUT (${squadSlots.limit})`
                      : `${squadSlots.available} / ${squadSlots.limit}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Registered Players</span>
                  <span className="font-mono-code font-semibold text-white">
                    {liveTotalPlayers}
                  </span>
                </div>
                {slotsLoading && (
                  <p className="text-[11px] text-sky-300/80">Syncing live slot availability...</p>
                )}
                {slotsError && (
                  <p className="text-[11px] text-amber-300">
                    {slotsError}{" "}
                    <button
                      type="button"
                      onClick={() => void refreshSlots()}
                      className="underline"
                    >
                      Retry
                    </button>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* LIVE TOURNAMENT OVERVIEW & STATS (INDEPENDENT SOLO & SQUAD LIMITS) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            {
              label: "Solo Slots Available",
              value: soloSlots.soldOut
                ? "SOLD OUT"
                : `${soloSlots.available} / ${soloSlots.limit}`,
              sub: `${soloSlots.occupied} registered • ₹${tournament.individual_fee}`,
              icon: User,
            },
            {
              label: "Squad Slots Available",
              value: squadSlots.soldOut
                ? "SOLD OUT"
                : `${squadSlots.available} / ${squadSlots.limit}`,
              sub: `${squadSlots.occupied} squads registered • ₹${tournament.squad_fee}`,
              icon: Users,
            },
            {
              label: "Registered Entries",
              value: liveTotalRegistrations,
              sub: "Solo + Squad active entries",
              icon: Shield,
            },
            {
              label: "Total Players",
              value: liveTotalPlayers,
              sub: `Prize Pool: ${tournament.prize_pool || "₹1,000"}`,
              icon: Gamepad2,
            },
          ].map((item, idx) => (
            <motion.div
              key={item.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.06 }}
              className="glass-panel rounded-2xl p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  {item.label}
                </span>
                <item.icon className="h-4 w-4 text-sky-300" strokeWidth={2.2} />
              </div>
              <p className="mt-3 font-mono-code text-2xl font-bold text-white sm:text-3xl">
                {item.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">{item.sub}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* TWO LARGE REGISTRATION CATEGORY CARDS */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-sky-400">
              Entry Categories
            </p>
            <h2 className="mt-1 font-display text-3xl font-bold uppercase tracking-wide text-metallic sm:text-4xl">
              {visualSections.categories.heading}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{visualSections.categories.description}</p>
          </div>
          <Link href="/track" className="text-sm font-semibold text-sky-300 hover:underline">
            Already registered? Track Status →
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <div className="glass-panel glass-panel-hover rounded-2xl p-7">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/20 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-slate-200">
                <User className="h-3.5 w-3.5 text-sky-300" /> Solo Entry
              </span>
              <span className="font-mono-code text-3xl font-bold text-white">
                {formatINR(tournament.individual_fee)}
              </span>
            </div>
            <h3 className="mt-5 font-display text-2xl font-bold text-white">
              INDIVIDUAL PLAYER — {formatINR(tournament.individual_fee)}
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Enter as an independent Garena Free Fire competitor with verified UID and UPI QR
              payment proof.
            </p>
            <ul className="mt-5 space-y-2 text-sm text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-sky-300" /> Unique Registration ID
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-sky-300" /> Duplicate Free Fire UID Guard
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-sky-300" /> Player Dashboard & Room Credentials
              </li>
            </ul>
            <div className="mt-5 rounded-xl border border-white/10 bg-black/45 p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                <span className={soloSlots.soldOut ? "text-rose-300" : "text-sky-200"}>
                  {soloSlots.soldOut
                    ? `SOLD OUT (${soloSlots.limit} / ${soloSlots.limit})`
                    : `${soloSlots.available} / ${soloSlots.limit} SOLO SLOTS AVAILABLE`}
                </span>
                <span className="font-mono-code text-slate-300">
                  {soloSlots.occupied}/{soloSlots.limit}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    soloSlots.soldOut
                      ? "bg-rose-500"
                      : "bg-gradient-to-r from-sky-400 to-cyan-300"
                  }`}
                  style={{ width: `${soloSlots.percentUsed}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                <span>Total Slots: {soloSlots.limit}</span>
                <span>Registered: {soloSlots.occupied}</span>
                <span>Available: {soloSlots.available}</span>
              </div>
            </div>
            {soloSlots.soldOut ? (
              <button
                type="button"
                disabled
                className="mt-6 inline-flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 px-5 py-3 text-sm font-bold uppercase tracking-wider text-rose-200"
              >
                SOLD OUT — SOLO SLOTS FULL
              </button>
            ) : (
              <Link
                href="/register/individual"
                className="btn-silver mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 py-3 text-sm font-semibold uppercase tracking-wider"
              >
                Register Individual ({formatINR(tournament.individual_fee)})
              </Link>
            )}
          </div>

          <div className="glass-panel glass-panel-hover rounded-2xl border-sky-400/35 p-7">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
                <Users className="h-3.5 w-3.5 text-sky-300" /> 4-Player Roster
              </span>
              <span className="font-mono-code text-3xl font-bold text-sky-300">
                {formatINR(tournament.squad_fee)}
              </span>
            </div>
            <h3 className="mt-5 font-display text-2xl font-bold text-white">
              SQUAD REGISTRATION — {formatINR(tournament.squad_fee)}
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Squad Captain submits all {tournament.squad_size} unique Free Fire UIDs in a single
              team registration.
            </p>
            <ul className="mt-5 space-y-2 text-sm text-slate-300">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-sky-300" /> Exactly {tournament.squad_size} Unique Player UIDs
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-sky-300" /> Captain Roster Editing Before Lock
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-sky-300" /> Single {formatINR(tournament.squad_fee)} UPI QR Verification
              </li>
            </ul>
            <div className="mt-5 rounded-xl border border-white/10 bg-black/45 p-4">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider">
                <span className={squadSlots.soldOut ? "text-rose-300" : "text-sky-200"}>
                  {squadSlots.soldOut
                    ? `SOLD OUT (${squadSlots.limit} / ${squadSlots.limit})`
                    : `${squadSlots.available} / ${squadSlots.limit} SQUAD SLOTS AVAILABLE`}
                </span>
                <span className="font-mono-code text-slate-300">
                  {squadSlots.occupied}/{squadSlots.limit}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    squadSlots.soldOut
                      ? "bg-rose-500"
                      : "bg-gradient-to-r from-sky-400 to-cyan-300"
                  }`}
                  style={{ width: `${squadSlots.percentUsed}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                <span>Total Slots: {squadSlots.limit}</span>
                <span>Registered: {squadSlots.occupied}</span>
                <span>Available: {squadSlots.available}</span>
              </div>
            </div>
            {squadSlots.soldOut ? (
              <button
                type="button"
                disabled
                className="mt-6 inline-flex min-h-[48px] w-full cursor-not-allowed items-center justify-center rounded-xl border border-rose-400/35 bg-rose-500/15 px-5 py-3 text-sm font-bold uppercase tracking-wider text-rose-200"
              >
                SOLD OUT — SQUAD SLOTS FULL
              </button>
            ) : (
              <Link
                href="/register/squad"
                className="btn-frost mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-xl px-5 py-3 text-sm uppercase tracking-wider"
              >
                Register Squad ({formatINR(tournament.squad_fee)})
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* FEATURED WEAPON SHOWCASES (SUPPLIED ART + 3D ROTATING MODELS) */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="mb-8">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.25em] text-sky-400">
            <Crosshair className="h-4 w-4" /> Free Fire Tactical Arsenal
          </span>
          <h2 className="mt-2 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
            {visualSections.weapons.heading}
          </h2>
          <p className="mt-1 text-sm text-slate-400">{visualSections.weapons.description}</p>
        </div>

        {mediaGallery.show_weapon_gallery && mediaGallery.weapon_image_url && (
          <SuppliedWeaponHighlight imageUrl={mediaGallery.weapon_image_url} />
        )}

        <div className="grid gap-6 md:grid-cols-3">
          {FEATURED_WEAPONS.map((weapon) => (
            <WeaponShowcaseCard key={weapon.name} {...weapon} />
          ))}
        </div>
      </section>

      {/* FEATURED CHARACTERS & PROMOTIONAL GALLERY */}
      <FeaturedCharactersAndPromo mediaGallery={mediaGallery} tournament={tournament} />

      {/* WINTER BATTLEFIELD ENVIRONMENT */}
      {mediaGallery.show_battlefield_section && mediaGallery.battlefield_image_url && (
        <WinterBattlefieldSection
          imageUrl={mediaGallery.battlefield_image_url}
          tournament={tournament}
        />
      )}

      {/* GAMING CHARACTER & PRIZE POOL SHOWCASE */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="glass-panel relative overflow-hidden rounded-2xl p-7 lg:col-span-7">
            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/35 bg-rose-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-rose-300">
                <Swords className="h-3.5 w-3.5" /> Combat Division
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold uppercase text-metallic">
                {visualSections.character.heading}
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-300">
                {visualSections.character.description}
              </p>
              <div className="mt-6 grid grid-cols-3 gap-3 text-center text-xs">
                <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-3">
                  <span className="block text-slate-400">Game</span>
                  <strong className="mt-1 block text-white">
                    {tournament.game_name || "Garena Free Fire"}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-3">
                  <span className="block text-slate-400">Organizer</span>
                  <strong className="mt-1 block text-sky-300">
                    {tournament.organizer_brand || "IQOOXLUCKY"}
                  </strong>
                </div>
                <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-3">
                  <span className="block text-slate-400">Format</span>
                  <strong className="mt-1 block text-white">Solo & Squad</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="glass-panel flex flex-col justify-between rounded-2xl border-sky-400/30 p-7 lg:col-span-5">
            <div>
              <div className="flex items-center gap-2 text-amber-400">
                <Award className="h-6 w-6" />
                <h2 className="font-display text-2xl font-bold uppercase text-white">
                  {visualSections.prize.heading}
                </h2>
              </div>
              <p className="mt-4 font-display text-5xl font-bold text-metallic">
                {tournament.prize_pool || "To Be Announced"}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                {visualSections.prize.description}
              </p>
            </div>
            <Link
              href="/tournament"
              className="btn-silver mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold uppercase"
            >
              View Full Tournament Format
            </Link>
          </div>
        </div>
      </section>

      {/* FORMAT, MATCH SCHEDULE & ANNOUNCEMENTS */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sky-300">
              <Gamepad2 className="h-5 w-5" />
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Tournament Format
              </h3>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Mode</dt>
                <dd className="text-right font-medium text-slate-100">
                  {tournament.match_info?.mode || "To Be Announced"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Maps</dt>
                <dd className="text-right font-medium text-slate-100">
                  {tournament.match_info?.maps || "To Be Announced"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Scoring</dt>
                <dd className="text-right font-medium text-slate-100">
                  {tournament.match_info?.scoring_system || "To Be Announced"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-400">Check-In</dt>
                <dd className="text-right font-medium text-slate-100">
                  {tournament.match_info?.check_in_window || "To Be Announced"}
                </dd>
              </div>
            </dl>
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sky-300">
                <Clock className="h-5 w-5" />
                <h3 className="font-display text-xl font-bold uppercase text-white">
                  Match Schedule
                </h3>
              </div>
              <Link href="/tournament" className="text-xs font-semibold text-sky-400 hover:underline">
                Full Schedule →
              </Link>
            </div>
            {matches.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">
                Match lobbies and timings will appear here once published by the organizer.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5 text-xs">
                {matches.slice(0, 4).map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/10 bg-white/[0.02] p-3"
                  >
                    <div>
                      <p className="font-semibold text-white">
                        R{m.round_number ?? 1} • {m.lobby_name || m.match_name}
                      </p>
                      <p className="text-slate-400">{formatISTDateTime(m.match_date)}</p>
                    </div>
                    <span className="uppercase text-sky-300">{m.status}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sky-300">
              <Megaphone className="h-5 w-5" />
              <h3 className="font-display text-xl font-bold uppercase text-white">
                Announcements
              </h3>
            </div>
            {announcements.length === 0 ? (
              <p className="mt-4 text-sm text-slate-400">
                No announcements published yet. Official updates appear here and in your Player
                Dashboard.
              </p>
            ) : (
              <ul className="mt-4 space-y-3">
                {announcements.slice(0, 3).map((ann) => (
                  <li key={ann.id} className="border-l-2 border-sky-400/50 pl-3">
                    <p className="text-sm font-semibold text-white">{ann.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{ann.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* RULES PREVIEW & LEADERBOARD PREVIEW */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold uppercase text-metallic sm:text-3xl">
                  Tournament Rules
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Dynamically managed by {tournament.organizer_brand || "IQOOXLUCKY"} & Super Admin.
                </p>
              </div>
              <Link href="/rules" className="btn-silver rounded-xl px-4 py-2 text-xs font-semibold">
                All {tournament.rules.length} Rules
              </Link>
            </div>

            <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {tournament.rules.slice(0, 6).map((rule, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl border border-slate-200/10 bg-white/[0.02] p-3 text-xs text-slate-200"
                >
                  <span className="font-mono-code font-bold text-sky-400">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-panel rounded-2xl p-6 sm:p-8 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sky-300">
                <Trophy className="h-5 w-5" />
                <h2 className="font-display text-2xl font-bold uppercase text-metallic">
                  Leaderboard
                </h2>
              </div>
              <Link href="/leaderboard" className="text-xs font-semibold text-sky-400 hover:underline">
                View Full →
              </Link>
            </div>

            {leaderboardPreview.length === 0 ? (
              <p className="mt-5 text-sm text-slate-400">
                No official match scores published yet. Verified standings appear here after
                organizer approval.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5 text-xs">
                {leaderboardPreview.map((row, idx) => (
                  <div
                    key={row.registration_id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/10 bg-white/[0.02] px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-code font-bold text-sky-400">#{idx + 1}</span>
                      <span className="font-semibold text-white">{row.display_name}</span>
                    </div>
                    <span className="font-mono-code font-bold text-sky-300">
                      {row.total_points} pts
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* FAQ & ORGANIZER CONTACT */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <div className="mb-5 flex items-center gap-2 text-sky-300">
              <HelpCircle className="h-5 w-5" />
              <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-metallic">
                Frequently Asked Questions
              </h2>
            </div>
            {faqItems.length === 0 ? (
              <div className="glass-panel rounded-2xl p-6 text-sm text-slate-400">
                FAQs can be added directly by the organizer or super admin from the dashboard.
              </div>
            ) : (
              <div className="space-y-3">
                {faqItems.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={idx} className="glass-panel rounded-xl">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex w-full items-center justify-between px-5 py-4 text-left text-sm font-semibold text-white"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 text-sky-300 transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="border-t border-slate-200/10 px-5 py-3.5 text-sm text-slate-300">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="glass-panel rounded-2xl p-6 sm:p-7">
              <h2 className="font-display text-2xl font-bold uppercase tracking-wider text-metallic">
                Organizer — {tournament.organizer_brand || "IQOOXLUCKY"}
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Need help with UTR verification, squad rosters, or room timings?
              </p>
              <div className="mt-6 space-y-4 text-sm text-slate-200">
                <div className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-sky-300 shrink-0" />
                  <span className="break-all">{contactInfo.support_email}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-sky-300 shrink-0" />
                  <span>{contactInfo.support_phone}</span>
                </div>
              </div>
              <Link
                href="/contact"
                className="btn-silver mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl px-4 py-3 text-sm font-semibold"
              >
                Open Contact & Social Channels
              </Link>
            </div>
          </div>
        </div>
      </section>

      <RegisterChoiceModal
        open={regModalOpen}
        onClose={() => setRegModalOpen(false)}
        individualFee={tournament.individual_fee}
        squadFee={tournament.squad_fee}
        slots={slots}
      />
    </>
  );
}
