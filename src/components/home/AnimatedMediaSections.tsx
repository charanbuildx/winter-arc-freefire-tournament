"use client";

import React, { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import {
  Crosshair,
  Flame,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { usePerformanceMode } from "@/components/providers/PerformanceProvider";
import { formatINR, formatISTDate } from "@/lib/utils";
import type { MediaGalleryConfig, Tournament } from "@/types/database";

export function HeroImageShowcase({
  imageUrl,
  logoUrl,
  organizerBrand,
  prizePool,
}: {
  imageUrl: string;
  logoUrl: string;
  organizerBrand: string;
  prizePool: string;
}) {
  const { liteMode, prefersReducedMotion } = usePerformanceMode();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const disableFx = liteMode || prefersReducedMotion;

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (disableFx) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 8, ry: px * 10 });
  }

  return (
    <motion.div
      initial={disableFx ? false : { opacity: 0, scale: 0.95, y: 18 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.7, ease: "easeOut" }}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={
        disableFx
          ? undefined
          : {
              transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: "transform 0.18s ease-out",
            }
      }
      className="group relative overflow-hidden rounded-2xl border border-sky-400/40 bg-[#080c16]/90 shadow-[0_25px_70px_rgba(14,165,233,0.22)] animate-blue-aura"
    >
      <motion.div
        animate={disableFx ? undefined : { y: [-4, 4, -4] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        className="relative aspect-video w-full overflow-hidden"
      >
        <Image
          src={imageUrl}
          alt="WINTER ARC Electric Blue Weapon & Operative Showcase"
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 48vw"
          className="object-cover transition-transform duration-700 group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050608] via-[#050608]/25 to-sky-500/10" />

        {/* Metallic reflection sweep */}
        {!disableFx && (
          <div className="animate-sheen-hover pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 group-hover:opacity-100" />
        )}
      </motion.div>

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-sky-400/20 bg-[#070b14]/95 px-5 py-3.5">
        <div className="flex items-center gap-3">
          {logoUrl && (
            <div className="flex h-8 items-center rounded-lg bg-white/95 px-2.5 py-1 shadow-sm">
              <Image
                src={logoUrl}
                alt="Free Fire Official Logo"
                width={76}
                height={24}
                className="h-5 w-auto object-contain"
              />
            </div>
          )}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-sky-300">
              {organizerBrand} Showcase
            </p>
            <p className="text-xs text-slate-300">Electric Frost Combat Edition</p>
          </div>
        </div>
        <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-1 font-mono-code text-xs font-bold text-white">
          Prize: {prizePool}
        </span>
      </div>
    </motion.div>
  );
}

export function SuppliedWeaponHighlight({
  imageUrl,
}: {
  imageUrl: string;
}) {
  const { liteMode, prefersReducedMotion } = usePerformanceMode();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const disableFx = liteMode || prefersReducedMotion;

  function onMove(e: React.MouseEvent<HTMLDivElement>) {
    if (disableFx) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -y * 10, ry: x * 12 });
  }

  return (
    <motion.div
      initial={disableFx ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.6 }}
      onMouseMove={onMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={
        disableFx
          ? undefined
          : {
              transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              transition: "transform 0.2s ease-out",
            }
      }
      className="group glass-panel relative mb-8 overflow-hidden rounded-2xl border-sky-400/35 animate-blue-aura"
    >
      <div className="grid items-center lg:grid-cols-12">
        <div className="relative aspect-video w-full overflow-hidden lg:col-span-7">
          <Image
            src={imageUrl}
            alt="Electric Blue Energy Rifle & Katana Showcase"
            fill
            sizes="(max-width: 1024px) 100vw, 58vw"
            className="object-cover transition-transform duration-700 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#0a0f1c]/90" />
          {!disableFx && (
            <div className="animate-sheen-hover pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-sky-200/25 to-transparent opacity-0 group-hover:opacity-100" />
          )}
        </div>
        <div className="p-6 sm:p-8 lg:col-span-5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
            <Crosshair className="h-3.5 w-3.5" /> Signature Loadout Art
          </span>
          <h3 className="mt-4 font-display text-3xl font-bold uppercase text-metallic">
            VOLT FROST RIFLE & KATANA
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            High-voltage precision rifle paired with cryo-blade close-combat gear. Tilt across the
            card or inspect the interactive 3D weapon models below.
          </p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs">
            <span className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-1.5 font-semibold text-sky-200">
              Electric Blue Aura
            </span>
            <span className="rounded-lg border border-slate-300/20 bg-white/5 px-3 py-1.5 font-semibold text-slate-200">
              3D Interactive Below
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export function FeaturedCharactersAndPromo({
  mediaGallery,
  tournament,
}: {
  mediaGallery: MediaGalleryConfig;
  tournament: Tournament;
}) {
  const { liteMode, prefersReducedMotion } = usePerformanceMode();
  const disableFx = liteMode || prefersReducedMotion;

  return (
    <section className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      {mediaGallery.show_characters_section && mediaGallery.characters_image_url && (
        <motion.div
          initial={disableFx ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.65 }}
          className="glass-panel overflow-hidden rounded-2xl border-sky-400/30"
        >
          <div className="grid items-center lg:grid-cols-12">
            <div className="order-2 p-6 sm:p-8 lg:order-1 lg:col-span-5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
                <Users className="h-3.5 w-3.5" /> Featured Squad Lineup
              </span>
              <h2 className="mt-4 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
                ASSEMBLE YOUR 4-PLAYER SQUAD
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
                Lead your four-player roster into the Winter Arc arena or compete solo. Every
                participant enters with a verified Free Fire UID and manual UPI ticket approval.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/register/squad"
                  className="btn-frost inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs uppercase tracking-wider"
                >
                  <span>Squad Entry ({formatINR(tournament.squad_fee)})</span>
                </Link>
                <Link
                  href="/register/individual"
                  className="btn-silver inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold uppercase"
                >
                  <span>Solo Entry ({formatINR(tournament.individual_fee)})</span>
                </Link>
              </div>
            </div>

            <div className="group relative order-1 aspect-video w-full overflow-hidden lg:order-2 lg:col-span-7">
              <motion.div
                animate={disableFx ? undefined : { scale: [1.01, 1.045, 1.01] }}
                transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
                className="relative h-full w-full"
              >
                <Image
                  src={mediaGallery.characters_image_url}
                  alt="Free Fire Featured Squad Characters"
                  fill
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover"
                />
              </motion.div>
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-l from-transparent via-transparent to-[#090d18]/80" />
              <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-sky-400/20" />
            </div>
          </div>
        </motion.div>
      )}

      {mediaGallery.show_promo_gallery && mediaGallery.promo_banner_url && (
        <motion.div
          initial={disableFx ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.65 }}
          className="glass-panel relative overflow-hidden rounded-2xl border-sky-400/35"
        >
          <div className="relative aspect-[16/9] max-h-[460px] w-full overflow-hidden">
            <Image
              src={mediaGallery.promo_banner_url}
              alt="WINTER ARC Tournament Promotional Banner"
              fill
              sizes="100vw"
              className={`object-cover ${disableFx ? "" : "animate-ken-burns"}`}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050608] via-[#050608]/55 to-[#050608]/25" />

            <div className="absolute inset-x-0 bottom-0 z-10 p-6 sm:p-10">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/20 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-200 backdrop-blur-md">
                    <Swords className="h-3.5 w-3.5" /> Official Promotional Showcase
                  </span>
                  <h2 className="mt-3 font-display text-3xl font-bold uppercase text-white sm:text-5xl">
                    {tournament.title}
                  </h2>
                  <p className="mt-1.5 text-xs text-slate-200 sm:text-sm">
                    {formatISTDate(tournament.tournament_date)} • Prize Pool{" "}
                    {tournament.prize_pool || "To Be Announced"} •{" "}
                    {tournament.registration_limit ?? "Unlimited"} Slots
                  </p>
                </div>
                <Link
                  href="/register"
                  className="btn-frost inline-flex items-center gap-2 rounded-xl px-6 py-3 text-xs uppercase tracking-wider sm:text-sm"
                >
                  <Trophy className="h-4 w-4" />
                  <span>Claim Your Slot</span>
                </Link>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </section>
  );
}

export function WinterBattlefieldSection({
  imageUrl,
  tournament,
}: {
  imageUrl: string;
  tournament: Tournament;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { liteMode, prefersReducedMotion } = usePerformanceMode();
  const disableFx = liteMode || prefersReducedMotion;

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"],
  });
  const parallaxY = useTransform(scrollYProgress, [0, 1], ["-6%", "6%"]);

  return (
    <section ref={containerRef} className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="glass-panel relative overflow-hidden rounded-2xl border-sky-400/30">
        <div className="relative min-h-[340px] w-full overflow-hidden sm:min-h-[400px]">
          <motion.div
            style={disableFx ? undefined : { y: parallaxY }}
            className="absolute inset-0 -top-8 -bottom-8"
          >
            <Image
              src={imageUrl}
              alt="Winter Arc Snowy Battlefield Drop Zone"
              fill
              sizes="100vw"
              className="object-cover"
            />
          </motion.div>

          {/* Atmospheric dark navy & snow fog */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050608]/95 via-[#070d1d]/75 to-[#050608]/55" />
          {!disableFx && (
            <div className="animate-fog-drift pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(56,189,248,0.22),transparent_60%)]" />
          )}

          <div className="relative z-10 flex h-full flex-col justify-center p-6 sm:p-10 lg:max-w-2xl">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold uppercase tracking-widest text-sky-300">
              <Flame className="h-3.5 w-3.5" /> Winter Battlefield Environment
            </span>
            <h2 className="mt-4 font-display text-3xl font-bold uppercase text-metallic sm:text-4xl">
              DROP INTO THE FROZEN ZONE
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-200">
              Prepare for high-stakes custom lobbies on {formatISTDate(tournament.tournament_date)}.
              Room IDs and passwords unlock automatically inside your Player Dashboard once your
              UPI entry is approved.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 text-xs">
              <div className="flex items-center gap-2 rounded-xl border border-sky-400/30 bg-black/50 px-3.5 py-2 text-slate-100 backdrop-blur-md">
                <Shield className="h-4 w-4 text-sky-300" />
                <span>UID Duplicate Lock</span>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-sky-400/30 bg-black/50 px-3.5 py-2 text-slate-100 backdrop-blur-md">
                <Sparkles className="h-4 w-4 text-sky-300" />
                <span>Organizer-Verified Results</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
