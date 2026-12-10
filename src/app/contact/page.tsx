import { Mail, Phone, ExternalLink, MessageSquare } from "lucide-react";
import { AppShell } from "@/components/ui/AppShell";
import { getPageContext } from "@/lib/data/page-context";

export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const { bundle, userRole, userEmail } = await getPageContext();
  const { contactInfo } = bundle;

  const socials = [
    { label: "Discord Server", url: contactInfo.discord_url },
    { label: "Instagram", url: contactInfo.instagram_url },
    { label: "YouTube Channel", url: contactInfo.youtube_url },
    { label: "WhatsApp Channel", url: contactInfo.whatsapp_channel_url },
  ].filter((s) => Boolean(s.url));

  return (
    <AppShell bundle={bundle} userRole={userRole} userEmail={userEmail}>
      <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="glass-panel rounded-2xl p-6 sm:p-10">
          <div className="flex items-center gap-2 text-sky-400">
            <MessageSquare className="h-5 w-5" />
            <span className="text-xs font-semibold uppercase tracking-widest">
              Tournament Desk
            </span>
          </div>
          <h1 className="mt-3 font-display text-4xl font-bold uppercase text-metallic">
            CONTACT & SUPPORT
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Reach out to the WINTER ARC organizer team for payment verification inquiries, roster
            corrections, or match schedule clarifications.
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-5">
              <Mail className="h-5 w-5 text-sky-400" />
              <p className="mt-3 text-xs uppercase tracking-widest text-slate-400">Support Email</p>
              <p className="mt-1 break-all font-medium text-white">{contactInfo.support_email}</p>
            </div>
            <div className="rounded-xl border border-slate-200/10 bg-white/[0.03] p-5">
              <Phone className="h-5 w-5 text-sky-400" />
              <p className="mt-3 text-xs uppercase tracking-widest text-slate-400">
                Organizer Phone / Helplines
              </p>
              <p className="mt-1 font-medium text-white">{contactInfo.support_phone}</p>
            </div>
          </div>

          <div className="mt-8">
            <h2 className="font-display text-xl font-bold uppercase text-white">
              Official Community Channels
            </h2>
            {socials.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">
                Social & community links have not yet been configured by the organizer.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {socials.map((s) => (
                  <a
                    key={s.label}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-silver flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold"
                  >
                    <span>{s.label}</span>
                    <ExternalLink className="h-4 w-4 text-sky-400" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
