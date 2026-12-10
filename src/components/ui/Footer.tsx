import Link from "next/link";
import type { ContactInfo, SiteContentConfig } from "@/types/database";

interface FooterProps {
  contactInfo: ContactInfo;
  siteContent: SiteContentConfig;
}

export function Footer({ contactInfo, siteContent }: FooterProps) {
  return (
    <footer className="border-t border-slate-200/10 bg-[#040507] py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <h3 className="font-display text-2xl font-bold tracking-widest text-metallic">
              {siteContent.hero_title} — IQOOXLUCKY ESPORTS ARENA
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-400">
              {siteContent.hero_subtitle} — Managed tournament platform with UPI QR payment
              verification, live squad tracking, and organizer-verified leaderboards.
            </p>
            <p className="mt-4 rounded-lg border border-slate-300/10 bg-white/[0.02] p-3 text-xs leading-relaxed text-slate-400">
              {siteContent.disclaimer}
            </p>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-widest text-slate-200">
              Tournament Links
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>
                <Link href="/tournament" className="hover:text-sky-300">
                  Tournament Details
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-sky-300">
                  Register Individual / Squad
                </Link>
              </li>
              <li>
                <Link href="/track" className="hover:text-sky-300">
                  Track Registration
                </Link>
              </li>
              <li>
                <Link href="/leaderboard" className="hover:text-sky-300">
                  Leaderboard
                </Link>
              </li>
              <li>
                <Link href="/rules" className="hover:text-sky-300">
                  Official Rules
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-display text-sm font-bold uppercase tracking-widest text-slate-200">
              Support & Community
            </h4>
            <ul className="mt-3 space-y-2 text-sm text-slate-400">
              <li>Email: {contactInfo.support_email}</li>
              <li>Phone: {contactInfo.support_phone}</li>
              {contactInfo.discord_url && (
                <li>
                  <a
                    href={contactInfo.discord_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    Discord Server
                  </a>
                </li>
              )}
              {contactInfo.instagram_url && (
                <li>
                  <a
                    href={contactInfo.instagram_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    Instagram
                  </a>
                </li>
              )}
              {contactInfo.youtube_url && (
                <li>
                  <a
                    href={contactInfo.youtube_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    YouTube Live
                  </a>
                </li>
              )}
              {contactInfo.whatsapp_channel_url && (
                <li>
                  <a
                    href={contactInfo.whatsapp_channel_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-400 hover:underline"
                  >
                    WhatsApp Channel
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-slate-200/10 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© 2026 WINTER ARC Esports Platform. All times in Asia/Kolkata (IST).</p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-slate-300">
              Player & Admin Portal
            </Link>
            <Link href="/contact" className="hover:text-slate-300">
              Contact Organizer
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
