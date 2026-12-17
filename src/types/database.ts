export type UserRole = "player" | "organizer" | "super_admin";

export type RegistrationType = "individual" | "squad";

export type RegistrationStatus =
  | "pending_payment"
  | "under_verification"
  | "approved"
  | "rejected"
  | "cancelled";

export type PaymentStatus =
  | "unpaid"
  | "submitted"
  | "under_verification"
  | "approved"
  | "rejected"
  | "refund_requested"
  | "refunded";

export type PaymentMethod =
  | "upi_qr"
  | "razorpay"
  | "manual_upi"
  | "cash"
  | "manual_transfer";

export type PaymentVerificationMode = "screenshot_upi" | "manual_confirmation";

export type TournamentStatus =
  | "draft"
  | "upcoming"
  | "registration_open"
  | "registration_closed"
  | "live"
  | "completed"
  | "cancelled";

export type MatchStatus = "scheduled" | "live" | "completed" | "cancelled";

export interface OrganizerPermissions {
  manage_tournament?: boolean;
  manage_registrations?: boolean;
  manage_payments?: boolean;
  manage_matches?: boolean;
  publish_announcements?: boolean;
  export_reports?: boolean;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  avatar_url?: string | null;
  username?: string | null;
  must_change_password?: boolean;
  role: UserRole;
  is_active: boolean;
  permissions: OrganizerPermissions;
  created_at: string;
  updated_at?: string;
}

export interface MatchInfoConfig {
  mode?: string;
  maps?: string;
  scoring_system?: string;
  check_in_window?: string;
  [key: string]: string | undefined;
}

export interface Tournament {
  id: string;
  slug: string;
  title: string;
  organizer_brand?: string;
  game_name?: string;
  description: string;
  tournament_date: string;
  registration_opens_at?: string | null;
  start_time: string | null;
  registration_deadline: string | null;
  individual_fee: number;
  squad_fee: number;
  squad_size: number;
  solo_slot_limit?: number | null;
  squad_slot_limit?: number | null;
  registration_limit: number | null;
  prize_pool: string | null;
  banner_url?: string | null;
  status: TournamentStatus;
  rules: string[];
  match_info: MatchInfoConfig;
  created_at: string;
  updated_at: string;
}

export interface Registration {
  id: string;
  registration_code: string;
  user_id: string;
  tournament_id: string;
  registration_type: RegistrationType;
  player_name: string;
  free_fire_name: string;
  player_uid: string;
  email: string;
  phone: string;
  state: string | null;
  city: string | null;
  age_confirmed: boolean;
  amount: number;
  registration_status: RegistrationStatus;
  reservation_expires_at?: string | null;
  photo_path?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Squad {
  id: string;
  registration_id: string;
  squad_name: string;
  captain_name: string;
  captain_email: string;
  captain_phone: string;
  created_at: string;
}

export interface SquadMember {
  id: string;
  squad_id: string;
  slot_number: number;
  full_name: string;
  free_fire_name: string;
  free_fire_uid: string;
  phone: string | null;
  is_captain: boolean;
}

export interface Payment {
  id: string;
  registration_id: string;
  amount: number;
  payment_method: PaymentMethod;
  utr_number: string | null;
  screenshot_path: string | null;
  payment_status: PaymentStatus;
  verification_mode?: PaymentVerificationMode;
  manual_confirmation_reason?: string | null;
  manual_confirmed_by?: string | null;
  manual_confirmed_at?: string | null;
  submitted_at?: string | null;
  verification_notes: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentEvent {
  id: string;
  payment_id: string;
  action: string;
  previous_status: string | null;
  new_status: string;
  performed_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface Announcement {
  id: string;
  tournament_id: string;
  title: string;
  message: string;
  published_at: string;
  created_by: string | null;
}

export interface Match {
  id: string;
  tournament_id: string;
  match_name: string;
  match_date: string | null;
  room_id: string | null;
  room_password: string | null;
  status: MatchStatus;
  results_published: boolean;
  round_number?: number;
  match_number?: number;
  lobby_name?: string | null;
  category?: RegistrationType;
  max_participants?: number | null;
  match_notes?: string | null;
  is_published?: boolean;
  created_at: string;
}

export interface PublicMatchParticipant {
  registration_id: string;
  registration_code: string;
  registration_type: RegistrationType;
  display_name: string;
  captain_name?: string | null;
  slot_index: number;
}

export interface PublicMatch {
  id: string;
  tournament_id: string;
  match_name: string;
  match_date: string | null;
  status: MatchStatus;
  results_published: boolean;
  round_number?: number;
  match_number?: number;
  lobby_name?: string | null;
  category?: RegistrationType;
  max_participants?: number | null;
  match_notes?: string | null;
  is_published?: boolean;
  participants?: PublicMatchParticipant[];
  created_at: string;
}

export interface MatchResult {
  id: string;
  match_id: string;
  registration_id: string;
  placement: number;
  kills: number;
  points: number;
  is_approved: boolean;
  approved_by: string | null;
}

export interface UpiConfig {
  upi_id: string;
  upi_qr_url: string;
  payee_name: string;
  instructions: string;
}

export interface ContactInfo {
  support_email: string;
  support_phone: string;
  discord_url: string;
  instagram_url: string;
  youtube_url: string;
  whatsapp_channel_url: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface ThemeConfig {
  accent_color: string;
  secondary_glow: string;
  surface_style: string;
  enable_3d_hero: boolean;
  enable_snow_particles: boolean;
  hero_banner_url: string;
}

export interface SiteContentConfig {
  hero_eyebrow: string;
  hero_title: string;
  hero_subtitle: string;
  disclaimer: string;
}

export interface RegistrationFormConfig {
  require_state_city: boolean;
  min_age_label: string;
  allow_individual: boolean;
  allow_squad: boolean;
}

export interface MaintenanceConfig {
  enabled: boolean;
  message: string;
}

export interface IntegrationsConfig {
  razorpay_v2_enabled: boolean;
  email_notifications_enabled: boolean;
  ga_measurement_id: string;
}

export interface VisualSectionsConfig {
  hero: {
    heading: string;
    subheading: string;
    description: string;
    primary_cta_label: string;
    secondary_cta_label: string;
    accent_color: string;
    banner_image_url: string;
  };
  weapons: {
    heading: string;
    description: string;
  };
  character: {
    heading: string;
    description: string;
  };
  prize: {
    heading: string;
    description: string;
  };
  categories: {
    heading: string;
    description: string;
  };
}

export interface TournamentVisualOverrides {
  overview_heading: string;
  overview_description: string;
  cta_button_label: string;
  banner_image_url: string;
}

export interface Assets3DConfig {
  hero_showcase_mode: "character_and_rifle" | "rifle_only" | "monolith";
  custom_glb_url: string;
  fog_density: number;
  red_accent_intensity: number;
  snow_count: number;
}

export interface MediaGalleryConfig {
  brand_logo_url: string;
  hero_bg_url: string;
  hero_showcase_url: string;
  characters_image_url: string;
  weapon_image_url: string;
  promo_banner_url: string;
  battlefield_image_url: string;
  show_hero_showcase: boolean;
  show_characters_section: boolean;
  show_weapon_gallery: boolean;
  show_promo_gallery: boolean;
  show_battlefield_section: boolean;
}

export interface SiteSetting<T = Record<string, unknown>> {
  id: string;
  setting_key: string;
  setting_value: T;
  is_protected: boolean;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  user_id: string | null;
  tournament_id: string | null;
  type: string;
  title: string;
  message: string;
  is_read: boolean;
  link: string | null;
  created_at: string;
}

export interface LeaderboardEntry {
  registration_id: string;
  registration_code: string;
  registration_type: RegistrationType;
  display_name: string;
  captain_name?: string | null;
  total_kills: number;
  match_points: number;
  total_points: number;
  best_placement: number;
  matches_played: number;
}
