import { unstable_noStore as noStore } from "next/cache";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import {
  getMissingEnvReport,
  getSupabasePublicConfig,
  isServiceRoleConfigured,
  isSupabaseConfigured,
  type SupabasePublicConfig,
} from "@/lib/supabase/config";
import { computeSlotAvailability, type TournamentSlotBreakdown } from "@/lib/slots";
import { fetchLiveSlotSnapshot } from "@/lib/data/live-slots";
import { fetchActiveTournament } from "@/lib/data/tournaments";
import type {
  Announcement,
  Assets3DConfig,
  ContactInfo,
  FaqItem,
  IntegrationsConfig,
  LeaderboardEntry,
  MaintenanceConfig,
  MediaGalleryConfig,
  PublicMatch,
  PublicMatchParticipant,
  RegistrationFormConfig,
  SiteContentConfig,
  ThemeConfig,
  Tournament,
  TournamentVisualOverrides,
  UpiConfig,
  VisualSectionsConfig,
} from "@/types/database";

export interface PublicRegistrationStats {
  totalRegistrations: number;
  individualCount: number;
  squadCount: number;
  totalPlayers: number;
  slots: TournamentSlotBreakdown;
}

export interface PublicSiteBundle {
  supabaseConfigured: boolean;
  supabaseAdminConfigured: boolean;
  databaseSchemaReady: boolean;
  databasePermissionDenied: boolean;
  tournamentFoundInDb: boolean;
  supabasePublicConfig: SupabasePublicConfig | null;
  missingEnv: string[];
  tournament: Tournament;
  stats: PublicRegistrationStats;
  announcements: Announcement[];
  matches: PublicMatch[];
  leaderboardPreview: LeaderboardEntry[];
  upiConfig: UpiConfig;
  contactInfo: ContactInfo;
  faqItems: FaqItem[];
  themeConfig: ThemeConfig;
  siteContent: SiteContentConfig;
  visualSections: VisualSectionsConfig;
  tournamentVisuals: TournamentVisualOverrides;
  assets3D: Assets3DConfig;
  mediaGallery: MediaGalleryConfig;
  registrationFormConfig: RegistrationFormConfig;
  maintenance: MaintenanceConfig;
  integrations: IntegrationsConfig;
}

const DEFAULT_RULES = [
  "Players must use their registered Free Fire accounts.",
  "All participants must provide correct Free Fire UIDs.",
  "Individual registration is valid for one player.",
  "Squad registration requires exactly four players.",
  "Registration details must be accurate.",
  "Entry fees must be paid before registration approval.",
  "Uploaded payment screenshots are subject to organizer verification.",
  "Players must follow fair-play practices.",
  "Hacks, cheats and unauthorized third-party tools are prohibited.",
  "Players must follow organizer instructions.",
  "Players must join matches according to the announced schedule.",
  "Room details will be provided to eligible participants through the dashboard.",
  "Players who violate published tournament rules may be disqualified.",
  "The organizer must communicate any schedule changes through official announcements.",
];

const DEFAULT_TOURNAMENT: Tournament = {
  id: "00000000-0000-0000-0000-000000002026",
  slug: "winter-arc-2026",
  title: "WINTER ARC — IQOOXLUCKY ESPORTS ARENA",
  organizer_brand: "IQOOXLUCKY",
  game_name: "Garena Free Fire",
  description:
    "Official WINTER ARC Garena Free Fire tournament hosted by IQOOXLUCKY. Compete in Solo or 4-Player Squad divisions with verified UPI entry and live match tracking.",
  tournament_date: "2026-12-20",
  registration_opens_at: "2026-12-06T12:00:00+05:30",
  start_time: null,
  registration_deadline: "2026-12-19T23:59:59+05:30",
  individual_fee: 25,
  squad_fee: 100,
  squad_size: 4,
  solo_slot_limit: 12,
  squad_slot_limit: 12,
  registration_limit: 12,
  prize_pool: "₹1,000",
  banner_url: null,
  status: "registration_open",
  rules: DEFAULT_RULES,
  match_info: {
    mode: "Battle Royale — Solo & 4-Player Squad",
    maps: "To Be Announced",
    scoring_system: "To Be Announced",
    check_in_window: "To Be Announced",
  },
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
};

const DEFAULT_UPI: UpiConfig = {
  upi_id: "",
  upi_qr_url: "/images/organizer-upi-qr.jpg",
  payee_name: "JALA LAXMI KARTHIK",
  instructions: "Scan the QR code using your UPI application and complete your payment.",
};

const DEFAULT_CONTACT: ContactInfo = {
  support_email: "Organizer contact email not yet configured",
  support_phone: "Organizer phone not yet configured",
  discord_url: "",
  instagram_url: "",
  youtube_url: "",
  whatsapp_channel_url: "",
};

const DEFAULT_THEME: ThemeConfig = {
  accent_color: "#38bdf8",
  secondary_glow: "#ef4444",
  surface_style: "obsidian-glass",
  enable_3d_hero: true,
  enable_snow_particles: true,
  hero_banner_url: "",
};

const DEFAULT_CONTENT: SiteContentConfig = {
  hero_eyebrow: "20 DECEMBER 2026 • GARENA FREE FIRE • ASIA / KOLKATA",
  hero_title: "WINTER ARC",
  hero_subtitle: "IQOOXLUCKY ESPORTS ARENA • PROVE YOUR SKILLS. OWN THE BATTLE.",
  disclaimer:
    "WINTER ARC — IQOOXLUCKY ESPORTS ARENA is an independent community esports tournament platform and is not officially affiliated with or endorsed by Garena.",
};

const DEFAULT_VISUAL_SECTIONS: VisualSectionsConfig = {
  hero: {
    heading: "WINTER ARC",
    subheading: "IQOOXLUCKY ESPORTS ARENA • GARENA FREE FIRE",
    description:
      "Enter the frozen battleground. Compete against top squads and solo contenders for the ₹1,000 prize pool with verified UPI entry and live match tracking.",
    primary_cta_label: "Register Now",
    secondary_cta_label: "Explore Tournament",
    accent_color: "#38bdf8",
    banner_image_url: "",
  },
  weapons: {
    heading: "ARSENAL SHOWCASE",
    description:
      "Inspect tactical Frost-Series weaponry forged for the Winter Arc arena.",
  },
  character: {
    heading: "WINTER VANGUARD OPERATIVE",
    description:
      "Step into the snowy combat zone equipped with tactical frost armor and precision optics.",
  },
  prize: {
    heading: "TOURNAMENT PRIZE POOL",
    description:
      "Total prize pool configured dynamically by the organizer. Prize distribution is announced prior to lobby lock.",
  },
  categories: {
    heading: "CHOOSE YOUR ENTRY MODE",
    description:
      "Register individually or lead a 4-player squad into the arena.",
  },
};

const DEFAULT_TOURNAMENT_VISUALS: TournamentVisualOverrides = {
  overview_heading: "TOURNAMENT BRIEFING",
  overview_description: "Official IQOOXLUCKY Garena Free Fire competition.",
  cta_button_label: "Register Now",
  banner_image_url: "",
};

const DEFAULT_ASSETS_3D: Assets3DConfig = {
  hero_showcase_mode: "character_and_rifle",
  custom_glb_url: "",
  fog_density: 0.045,
  red_accent_intensity: 0.85,
  snow_count: 260,
};

const DEFAULT_MEDIA_GALLERY: MediaGalleryConfig = {
  brand_logo_url: "/images/free-fire-logo.png",
  hero_bg_url: "/images/winter-battlefield-drop.jpg",
  hero_showcase_url: "/images/electric-weapon-showcase.jpg",
  characters_image_url: "/images/squad-characters.jpg",
  weapon_image_url: "/images/electric-weapon-showcase.jpg",
  promo_banner_url: "/images/tournament-roster-banner.jpg",
  battlefield_image_url: "/images/winter-battlefield-drop.jpg",
  show_hero_showcase: true,
  show_characters_section: true,
  show_weapon_gallery: true,
  show_promo_gallery: true,
  show_battlefield_section: true,
};

const DEFAULT_REG_FORM: RegistrationFormConfig = {
  require_state_city: false,
  min_age_label:
    "I confirm I meet the tournament eligibility requirements and agree to abide by all fair-play rules.",
  allow_individual: true,
  allow_squad: true,
};

const DEFAULT_MAINTENANCE: MaintenanceConfig = {
  enabled: false,
  message: "WINTER ARC is currently undergoing scheduled maintenance. Please check back shortly.",
};

const DEFAULT_INTEGRATIONS: IntegrationsConfig = {
  razorpay_v2_enabled: false,
  email_notifications_enabled: false,
  ga_measurement_id: "",
};

export async function getPublicSiteBundle(): Promise<PublicSiteBundle> {
  noStore();
  const configured = isSupabaseConfigured();
  const adminConfigured = isServiceRoleConfigured();
  const publicConfig = getSupabasePublicConfig();
  const missingEnv = getMissingEnvReport();

  const emptySlots = computeSlotAvailability([], {
    soloLimit: DEFAULT_TOURNAMENT.solo_slot_limit,
    squadLimit: DEFAULT_TOURNAMENT.squad_slot_limit,
  });

  if (!configured) {
    return {
      supabaseConfigured: false,
      supabaseAdminConfigured: false,
      databaseSchemaReady: false,
      databasePermissionDenied: false,
      tournamentFoundInDb: false,
      supabasePublicConfig: null,
      missingEnv,
      tournament: DEFAULT_TOURNAMENT,
      stats: {
        totalRegistrations: 0,
        individualCount: 0,
        squadCount: 0,
        totalPlayers: 0,
        slots: emptySlots,
      },
      announcements: [],
      matches: [],
      leaderboardPreview: [],
      upiConfig: DEFAULT_UPI,
      contactInfo: DEFAULT_CONTACT,
      faqItems: [],
      themeConfig: DEFAULT_THEME,
      siteContent: DEFAULT_CONTENT,
      visualSections: DEFAULT_VISUAL_SECTIONS,
      tournamentVisuals: DEFAULT_TOURNAMENT_VISUALS,
      assets3D: DEFAULT_ASSETS_3D,
      mediaGallery: DEFAULT_MEDIA_GALLERY,
      registrationFormConfig: DEFAULT_REG_FORM,
      maintenance: DEFAULT_MAINTENANCE,
      integrations: DEFAULT_INTEGRATIONS,
    };
  }

  const supabase = await createServerSupabaseClient();
  const adminDb = createAdminSupabaseClient();
  const db = adminDb ?? supabase;

  if (!db) {
    return {
      supabaseConfigured: false,
      supabaseAdminConfigured: adminConfigured,
      databaseSchemaReady: false,
      databasePermissionDenied: false,
      tournamentFoundInDb: false,
      supabasePublicConfig: publicConfig,
      missingEnv,
      tournament: DEFAULT_TOURNAMENT,
      stats: {
        totalRegistrations: 0,
        individualCount: 0,
        squadCount: 0,
        totalPlayers: 0,
        slots: emptySlots,
      },
      announcements: [],
      matches: [],
      leaderboardPreview: [],
      upiConfig: DEFAULT_UPI,
      contactInfo: DEFAULT_CONTACT,
      faqItems: [],
      themeConfig: DEFAULT_THEME,
      siteContent: DEFAULT_CONTENT,
      visualSections: DEFAULT_VISUAL_SECTIONS,
      tournamentVisuals: DEFAULT_TOURNAMENT_VISUALS,
      assets3D: DEFAULT_ASSETS_3D,
      mediaGallery: DEFAULT_MEDIA_GALLERY,
      registrationFormConfig: DEFAULT_REG_FORM,
      maintenance: DEFAULT_MAINTENANCE,
      integrations: DEFAULT_INTEGRATIONS,
    };
  }

  const [tourLookup, settingsRes] = await Promise.all([
    fetchActiveTournament(db),
    db.from("site_settings").select("setting_key, setting_value"),
  ]);

  const rawTournament = tourLookup.tournament;
  const databaseSchemaReady = tourLookup.reason !== "schema_missing";
  const databasePermissionDenied = tourLookup.reason === "permission_denied";
  const tournamentFoundInDb = Boolean(rawTournament);
  const tournament: Tournament = rawTournament
    ? {
        ...DEFAULT_TOURNAMENT,
        ...rawTournament,
        rules:
          Array.isArray(rawTournament.rules) && rawTournament.rules.length > 0
            ? rawTournament.rules
            : DEFAULT_RULES,
      }
    : DEFAULT_TOURNAMENT;

  const settingsMap = new Map<string, unknown>();
  for (const row of settingsRes.data ?? []) {
    settingsMap.set(row.setting_key as string, row.setting_value);
  }

  let stats: PublicRegistrationStats = {
    totalRegistrations: 0,
    individualCount: 0,
    squadCount: 0,
    totalPlayers: 0,
    slots: computeSlotAvailability([], {
      soloLimit: tournament.solo_slot_limit,
      squadLimit: tournament.squad_slot_limit,
    }),
  };
  let announcements: Announcement[] = [];
  let matches: PublicMatch[] = [];
  let leaderboardPreview: LeaderboardEntry[] = [];

  if (rawTournament?.id) {
    const [slotSnap, annRes, matchRes, lbRes] = await Promise.all([
      fetchLiveSlotSnapshot(tournament),
      db
        .from("announcements")
        .select("*")
        .eq("tournament_id", tournament.id)
        .order("published_at", { ascending: false })
        .limit(10),
      db
        .from("public_matches")
        .select("*")
        .eq("tournament_id", tournament.id)
        .order("match_date", { ascending: true }),
      getPublicLeaderboard(tournament.id),
    ]);

    stats = {
      totalRegistrations: slotSnap.totalRegistrations,
      individualCount: slotSnap.slots.solo.occupied,
      squadCount: slotSnap.slots.squad.occupied,
      totalPlayers: slotSnap.totalPlayers,
      slots: slotSnap.slots,
    };
    announcements = (annRes.data as Announcement[]) ?? [];
    const rawMatches = (matchRes.data as PublicMatch[]) ?? [];
    const publishedSchedule = rawMatches
      .filter((m) => (m.is_published === undefined ? true : Boolean(m.is_published || m.results_published)))
      .sort((a, b) => {
        const rDiff = (a.round_number ?? 1) - (b.round_number ?? 1);
        if (rDiff !== 0) return rDiff;
        return (a.match_number ?? 1) - (b.match_number ?? 1);
      });

    if (publishedSchedule.length > 0) {
      const matchIds = publishedSchedule.map((m) => m.id);
      const { data: partRows, error: partErr } = await db
        .from("match_participants")
        .select(
          "match_id, registration_id, slot_index, registrations(registration_code, registration_type, free_fire_name, squads(squad_name, captain_name))"
        )
        .in("match_id", matchIds)
        .order("slot_index", { ascending: true });

      const byMatch = new Map<string, PublicMatchParticipant[]>();
      if (!partErr && partRows) {
        for (const row of partRows) {
          const reg = row.registrations as unknown as {
            registration_code: string;
            registration_type: "individual" | "squad";
            free_fire_name: string;
            squads:
              | { squad_name: string; captain_name?: string | null }
              | { squad_name: string; captain_name?: string | null }[]
              | null;
          } | null;
          if (!reg) continue;
          const sq = Array.isArray(reg.squads) ? reg.squads[0] : reg.squads;
          const list = byMatch.get(row.match_id as string) ?? [];
          list.push({
            registration_id: row.registration_id as string,
            registration_code: reg.registration_code,
            registration_type: reg.registration_type,
            display_name:
              reg.registration_type === "squad" && sq?.squad_name
                ? sq.squad_name
                : reg.free_fire_name,
            captain_name: reg.registration_type === "squad" ? sq?.captain_name ?? null : null,
            slot_index: Number(row.slot_index) || 1,
          });
          byMatch.set(row.match_id as string, list);
        }
      }

      matches = publishedSchedule.map((m) => ({
        ...m,
        participants: byMatch.get(m.id) ?? [],
      }));
    } else {
      matches = [];
    }
    leaderboardPreview = lbRes.entries.slice(0, 5);
  }

  const savedVisuals = (settingsMap.get("visual_sections") as Partial<VisualSectionsConfig>) ?? {};

  return {
    supabaseConfigured: true,
    supabaseAdminConfigured: adminConfigured,
    databaseSchemaReady,
    databasePermissionDenied,
    tournamentFoundInDb,
    supabasePublicConfig: publicConfig,
    missingEnv,
    tournament,
    stats,
    announcements,
    matches,
    leaderboardPreview,
    upiConfig: { ...DEFAULT_UPI, ...((settingsMap.get("upi_config") as Partial<UpiConfig>) ?? {}) },
    contactInfo: {
      ...DEFAULT_CONTACT,
      ...((settingsMap.get("contact_info") as Partial<ContactInfo>) ?? {}),
    },
    faqItems: (settingsMap.get("faq_items") as FaqItem[]) ?? [],
    themeConfig: {
      ...DEFAULT_THEME,
      ...((settingsMap.get("theme_config") as Partial<ThemeConfig>) ?? {}),
    },
    siteContent: {
      ...DEFAULT_CONTENT,
      ...((settingsMap.get("site_content") as Partial<SiteContentConfig>) ?? {}),
    },
    visualSections: {
      hero: { ...DEFAULT_VISUAL_SECTIONS.hero, ...(savedVisuals.hero ?? {}) },
      weapons: { ...DEFAULT_VISUAL_SECTIONS.weapons, ...(savedVisuals.weapons ?? {}) },
      character: { ...DEFAULT_VISUAL_SECTIONS.character, ...(savedVisuals.character ?? {}) },
      prize: { ...DEFAULT_VISUAL_SECTIONS.prize, ...(savedVisuals.prize ?? {}) },
      categories: { ...DEFAULT_VISUAL_SECTIONS.categories, ...(savedVisuals.categories ?? {}) },
    },
    tournamentVisuals: {
      ...DEFAULT_TOURNAMENT_VISUALS,
      ...((settingsMap.get("tournament_visual_overrides") as Partial<TournamentVisualOverrides>) ?? {}),
    },
    assets3D: {
      ...DEFAULT_ASSETS_3D,
      ...((settingsMap.get("assets_3d") as Partial<Assets3DConfig>) ?? {}),
    },
    mediaGallery: {
      ...DEFAULT_MEDIA_GALLERY,
      ...((settingsMap.get("media_gallery_config") as Partial<MediaGalleryConfig>) ?? {}),
    },
    registrationFormConfig: {
      ...DEFAULT_REG_FORM,
      ...((settingsMap.get("registration_form_config") as Partial<RegistrationFormConfig>) ?? {}),
    },
    maintenance: {
      ...DEFAULT_MAINTENANCE,
      ...((settingsMap.get("maintenance_mode") as Partial<MaintenanceConfig>) ?? {}),
    },
    integrations: {
      ...DEFAULT_INTEGRATIONS,
      ...((settingsMap.get("integrations") as Partial<IntegrationsConfig>) ?? {}),
    },
  };
}

export async function getPublicLeaderboard(tournamentId: string): Promise<{
  entries: LeaderboardEntry[];
  publishedMatches: PublicMatch[];
}> {
  if (!isSupabaseConfigured()) {
    return { entries: [], publishedMatches: [] };
  }

  const adminDb = createAdminSupabaseClient();
  const supabase = await createServerSupabaseClient();
  const db = adminDb ?? supabase;
  if (!db) return { entries: [], publishedMatches: [] };

  const { data: publishedMatches } = await db
    .from("public_matches")
    .select("*")
    .eq("tournament_id", tournamentId)
    .eq("results_published", true)
    .order("match_date", { ascending: true });

  const matchList = (publishedMatches as PublicMatch[]) ?? [];
  if (matchList.length === 0) {
    return { entries: [], publishedMatches: [] };
  }

  const matchIds = matchList.map((m) => m.id);
  const { data: results } = await db
    .from("match_results")
    .select(
      "match_id, registration_id, placement, kills, points, is_approved, registrations(registration_code, registration_type, player_name, free_fire_name, squads(squad_name, captain_name))"
    )
    .in("match_id", matchIds)
    .eq("is_approved", true);

  const grouped = new Map<string, LeaderboardEntry>();

  for (const row of results ?? []) {
    const reg = row.registrations as unknown as {
      registration_code: string;
      registration_type: "individual" | "squad";
      player_name: string;
      free_fire_name: string;
      squads:
        | { squad_name: string; captain_name?: string | null }
        | { squad_name: string; captain_name?: string | null }[]
        | null;
    } | null;

    if (!reg) continue;

    const squadObj = Array.isArray(reg.squads) ? reg.squads[0] : reg.squads;
    const displayName =
      reg.registration_type === "squad" && squadObj?.squad_name
        ? squadObj.squad_name
        : reg.free_fire_name;
    const captainName =
      reg.registration_type === "squad" ? squadObj?.captain_name ?? reg.player_name : null;

    const existing = grouped.get(row.registration_id);
    if (!existing) {
      grouped.set(row.registration_id, {
        registration_id: row.registration_id,
        registration_code: reg.registration_code,
        registration_type: reg.registration_type,
        display_name: displayName,
        captain_name: captainName,
        total_kills: row.kills,
        match_points: row.points,
        total_points: row.points,
        best_placement: row.placement,
        matches_played: 1,
      });
    } else {
      existing.total_kills += row.kills;
      existing.match_points += row.points;
      existing.total_points += row.points;
      existing.best_placement = Math.min(existing.best_placement, row.placement);
      existing.matches_played += 1;
    }
  }

  const entries = Array.from(grouped.values()).sort((a, b) => {
    if (b.total_points !== a.total_points) return b.total_points - a.total_points;
    if (b.total_kills !== a.total_kills) return b.total_kills - a.total_kills;
    return a.best_placement - b.best_placement;
  });

  return { entries, publishedMatches: matchList };
}
