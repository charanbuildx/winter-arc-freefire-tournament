import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateRevenueStats } from "@/lib/revenue";
import {
  individualRegistrationSchema,
  squadRegistrationSchema,
  upiPaymentProofSchema,
  normalizePhone,
} from "@/lib/validators/registration";
import { getPaymentProvider } from "@/lib/payments/provider";
import { checkRateLimit } from "@/lib/rate-limit";
import { escapeCsvCell } from "@/lib/utils";
import {
  getSupabasePublicConfig,
  getSupabaseAdminConfig,
  getMissingEnvReport,
} from "@/lib/supabase/config";
import { computeSlotAvailability } from "@/lib/slots";
import { createCheckoutToken, verifyCheckoutToken } from "@/lib/auth/checkout-token";
import {
  isMissingTableError,
  isPermissionDeniedError,
  pickActiveTournamentRow,
} from "@/lib/data/tournaments";
import type { Tournament } from "@/types/database";

describe("Revenue Calculation", () => {
  it("counts ONLY approved payments toward collected revenue and excludes pending/rejected/cancelled", () => {
    const stats = calculateRevenueStats([
      {
        registration_type: "individual",
        registration_status: "approved",
        amount: 25,
        payment_status: "approved",
      },
      {
        registration_type: "individual",
        registration_status: "under_verification",
        amount: 25,
        payment_status: "submitted",
      },
      {
        registration_type: "squad",
        registration_status: "approved",
        amount: 100,
        payment_status: "approved",
      },
      {
        registration_type: "squad",
        registration_status: "rejected",
        amount: 100,
        payment_status: "rejected",
      },
      {
        registration_type: "individual",
        registration_status: "cancelled",
        amount: 25,
        payment_status: "unpaid",
      },
    ]);

    assert.equal(stats.totalRegistrations, 4);
    assert.equal(stats.individualRegistrations, 2);
    assert.equal(stats.squadRegistrations, 2);
    assert.equal(stats.totalRegisteredPlayers, 10);
    assert.equal(stats.approvedPayments, 2);
    assert.equal(stats.pendingPayments, 1);
    assert.equal(stats.rejectedPayments, 1);
    assert.equal(stats.individualRevenue, 25);
    assert.equal(stats.squadRevenue, 100);
    assert.equal(stats.totalCollectedRevenue, 125);
    assert.equal(stats.totalExpectedRevenue, 250);
  });
});

describe("Registration Validators", () => {
  it("validates individual registration with optional state/city and normalizes Indian phone numbers", () => {
    const res = individualRegistrationSchema.safeParse({
      full_name: "Aarav Sharma",
      free_fire_name: "FROST_AARAV",
      free_fire_uid: "1234567890",
      email: "aarav@example.com",
      phone: "9876543210",
      age_confirmed: true,
    });
    assert.equal(res.success, true);
    assert.equal(normalizePhone("9876543210"), "+919876543210");
  });

  it("validates 4-player squad with IGN and UIDs without requiring separate full names", () => {
    const res = squadRegistrationSchema.safeParse({
      squad_name: "Frost Phantoms",
      captain_name: "Rohan Verma",
      captain_email: "rohan@example.com",
      captain_phone: "9876543210",
      age_confirmed: true,
      player1: {
        free_fire_name: "FP_Rohan",
        free_fire_uid: "111222333",
      },
      player2: {
        free_fire_name: "FP_Karan",
        free_fire_uid: "222333444",
      },
      player3: {
        free_fire_name: "FP_Vikram",
        free_fire_uid: "444555666",
      },
      player4: {
        free_fire_name: "FP_Sid",
        free_fire_uid: "777888999",
      },
    });
    assert.equal(res.success, true);
  });

  it("rejects intra-squad duplicate Free Fire UIDs", () => {
    const res = squadRegistrationSchema.safeParse({
      squad_name: "Frost Phantoms",
      captain_name: "Rohan Verma",
      captain_email: "rohan@example.com",
      captain_phone: "9876543210",
      age_confirmed: true,
      player1: {
        full_name: "Rohan Verma",
        free_fire_name: "FP_Rohan",
        free_fire_uid: "111222333",
        phone: "9876543210",
      },
      player2: {
        full_name: "Karan",
        free_fire_name: "FP_Karan",
        free_fire_uid: "111222333",
      },
      player3: {
        full_name: "Vikram",
        free_fire_name: "FP_Vikram",
        free_fire_uid: "444555666",
      },
      player4: {
        full_name: "Siddharth",
        free_fire_name: "FP_Sid",
        free_fire_uid: "777888999",
      },
    });
    assert.equal(res.success, false);
  });

  it("validates UPI UTR & screenshot path", () => {
    const ok = upiPaymentProofSchema.safeParse({
      registration_code: "WA-2026-0001",
      utr_number: "435612345678",
      screenshot_path: "user-uuid/WA-2026-0001-123.png",
    });
    assert.equal(ok.success, true);
  });
});

describe("Security, Payment V1 Guard & Utilities", () => {
  it("allows UPI QR in Version 1 and blocks Razorpay", () => {
    assert.equal(getPaymentProvider("upi_qr").method, "upi_qr");
    assert.throws(() => getPaymentProvider("razorpay"));
  });

  it("escapes CSV formula injection prefixes", () => {
    assert.equal(escapeCsvCell("=CMD()"), "'=CMD()");
    assert.equal(escapeCsvCell("WA-2026-0001"), "WA-2026-0001");
  });

  it("enforces rate limiting after max requests", () => {
    const key = `test-ip-${Date.now()}`;
    assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
    assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
    assert.equal(checkRateLimit(key, 2, 10_000).allowed, false);
  });
});

describe("Supabase Env & Publishable Key Support", () => {
  it("accepts sb_publishable_ and sb_secret_ keys via primary or alias env vars", () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const prevSvc = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevSec = process.env.SUPABASE_SECRET_KEY;

    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://vfgrnmsvywqajnnaovdk.supabase.co";
      delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key_1234567890";
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      process.env.SUPABASE_SECRET_KEY = "sb_secret_test_key_1234567890";

      const pub = getSupabasePublicConfig();
      const admin = getSupabaseAdminConfig();
      assert.ok(pub);
      assert.equal(pub.url, "https://vfgrnmsvywqajnnaovdk.supabase.co");
      assert.equal(pub.anonKey, "sb_publishable_test_key_1234567890");
      assert.ok(admin);
      assert.equal(admin.serviceKey, "sb_secret_test_key_1234567890");
      assert.deepEqual(getMissingEnvReport(), []);

      // Reject swapped keys (prevents secret key exposure in browser env)
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_secret_wrong_slot_1234567890";
      assert.equal(getSupabasePublicConfig(), null);
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key_1234567890";
      process.env.SUPABASE_SECRET_KEY = "sb_publishable_wrong_slot_1234567890";
      assert.equal(getSupabaseAdminConfig(), null);
    } finally {
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      else delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (prevAnon !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
      else delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (prevPub !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
      else delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (prevSvc !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevSvc;
      else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (prevSec !== undefined) process.env.SUPABASE_SECRET_KEY = prevSec;
      else delete process.env.SUPABASE_SECRET_KEY;
    }
  });
});

describe("Independent Limited Slot Availability", () => {
  it("tracks 12 solo and 12 squad slots independently, counts unpaid/pending registrations regardless of expiry, and excludes only rejected/cancelled", () => {
    const now = 1_700_000_000_000;
    const rows = [
      // 12 active solo slots (9 approved + 1 under_verification + 1 pending + 1 older pending_payment past old 45m window)
      ...Array.from({ length: 9 }, () => ({
        registration_type: "individual" as const,
        registration_status: "approved" as const,
      })),
      {
        registration_type: "individual" as const,
        registration_status: "under_verification" as const,
      },
      {
        registration_type: "individual" as const,
        registration_status: "pending_payment" as const,
        reservation_expires_at: new Date(now + 15 * 60_000).toISOString(),
      },
      // Older unpaid pending_payment must STILL occupy its slot until explicitly cancelled/rejected
      {
        registration_type: "individual" as const,
        registration_status: "pending_payment" as const,
        reservation_expires_at: new Date(now - 5 * 60_000).toISOString(),
      },
      // Rejected solo -> released, should NOT occupy a slot
      {
        registration_type: "individual" as const,
        registration_status: "rejected" as const,
      },
      // 3 active squads (1 pending_payment, 1 under_verification, 1 approved) + 1 cancelled squad
      {
        registration_type: "squad" as const,
        registration_status: "approved" as const,
      },
      {
        registration_type: "squad" as const,
        registration_status: "under_verification" as const,
      },
      {
        registration_type: "squad" as const,
        registration_status: "pending_payment" as const,
      },
      {
        registration_type: "squad" as const,
        registration_status: "cancelled" as const,
      },
    ];

    const summary = computeSlotAvailability(rows, { soloLimit: 12, squadLimit: 12 }, now);
    assert.equal(summary.solo.limit, 12);
    assert.equal(summary.solo.occupied, 12);
    assert.equal(summary.solo.available, 0);
    assert.equal(summary.solo.soldOut, true);
    assert.equal(summary.solo.percentUsed, 100);

    // Squad must remain independent (9 available, 3 occupied; not combined with Solo)
    assert.equal(summary.squad.limit, 12);
    assert.equal(summary.squad.occupied, 3);
    assert.equal(summary.squad.available, 9);
    assert.equal(summary.squad.soldOut, false);

    assert.equal(summary.approvedCount, 10);
    assert.equal(summary.pendingCount, 5);
    assert.equal(summary.rejectedCount, 1);
    assert.equal(summary.expiredOrCancelledCount, 1);
  });

  it("decrements 12 -> 11 -> 10 immediately on registration (even while unpaid) and clamps available to 0 on over-limit", () => {
    const step0 = computeSlotAvailability([], { soloLimit: 12, squadLimit: 12 });
    assert.equal(step0.solo.available, 12);
    const step1 = computeSlotAvailability(
      [{ registration_type: "individual", registration_status: "pending_payment" }],
      { soloLimit: 12, squadLimit: 12 }
    );
    assert.equal(step1.solo.available, 11);
    assert.equal(step1.squad.available, 12);
    const step2 = computeSlotAvailability(
      [
        { registration_type: "individual", registration_status: "pending_payment" },
        { registration_type: "individual", registration_status: "under_verification" },
      ],
      { soloLimit: 12, squadLimit: 12 }
    );
    assert.equal(step2.solo.available, 10);
    const squadStep1 = computeSlotAvailability(
      [{ registration_type: "squad", registration_status: "pending_payment" }],
      { soloLimit: 12, squadLimit: 12 }
    );
    assert.equal(squadStep1.squad.occupied, 1);
    assert.equal(squadStep1.squad.available, 11);
    assert.equal(squadStep1.solo.available, 12);
    const clamped = computeSlotAvailability(
      Array.from({ length: 14 }, () => ({
        registration_type: "squad" as const,
        registration_status: "approved" as const,
      })),
      { soloLimit: 12, squadLimit: 12 }
    );
    assert.equal(clamped.squad.available, 0);
    assert.equal(clamped.squad.soldOut, true);
  });
});

describe("Checkout Token Signing", () => {
  it("signs and verifies scoped registration tokens and rejects tampering or mismatched codes", () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const prevSec = process.env.SUPABASE_SECRET_KEY;
    const prevSvc = process.env.SUPABASE_SERVICE_ROLE_KEY;
    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://vfgrnmsvywqajnnaovdk.supabase.co";
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key_1234567890";
      process.env.SUPABASE_SECRET_KEY = "sb_secret_test_key_1234567890";
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;

      const token = createCheckoutToken("user-123", "WA-2026-0001");
      assert.ok(token);

      const verified = verifyCheckoutToken(token, "wa-2026-0001");
      assert.ok(verified);
      assert.equal(verified.userId, "user-123");
      assert.equal(verified.registrationCode, "WA-2026-0001");

      // Reject different registration code
      assert.equal(verifyCheckoutToken(token, "WA-2026-0002"), null);
      // Reject tampered signature
      assert.equal(verifyCheckoutToken(`${token}x`, "WA-2026-0001"), null);
    } finally {
      if (prevUrl !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      else delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (prevPub !== undefined) process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
      else delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (prevSec !== undefined) process.env.SUPABASE_SECRET_KEY = prevSec;
      else delete process.env.SUPABASE_SECRET_KEY;
      if (prevSvc !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevSvc;
      else delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }
  });
});

describe("Active Tournament Selection", () => {
  const baseTournament: Tournament = {
    id: "00000000-0000-0000-0000-000000000001",
    slug: "winter-arc-2026",
    title: "WINTER ARC — IQOOXLUCKY ESPORTS ARENA",
    organizer_brand: "IQOOXLUCKY",
    game_name: "Garena Free Fire",
    description: "Test",
    tournament_date: "2026-12-20",
    registration_opens_at: null,
    start_time: null,
    registration_deadline: null,
    individual_fee: 25,
    squad_fee: 100,
    squad_size: 4,
    solo_slot_limit: 12,
    squad_slot_limit: 12,
    registration_limit: 12,
    prize_pool: "₹1,000",
    banner_url: null,
    status: "registration_open",
    rules: [],
    match_info: {},
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  };

  it("prioritizes registration_open over newer completed/cancelled/draft rows", () => {
    const picked = pickActiveTournamentRow([
      { ...baseTournament, id: "t-draft", status: "draft", created_at: "2026-12-05T00:00:00.000Z" },
      { ...baseTournament, id: "t-cancel", status: "cancelled", created_at: "2026-12-04T00:00:00.000Z" },
      { ...baseTournament, id: "t-done", status: "completed", created_at: "2026-12-03T00:00:00.000Z" },
      { ...baseTournament, id: "t-open", status: "registration_open", created_at: "2026-12-01T00:00:00.000Z" },
    ]);
    assert.equal(picked?.id, "t-open");
    assert.equal(pickActiveTournamentRow([{ ...baseTournament, status: "draft" }]), null);
    assert.equal(isMissingTableError({ code: "PGRST205", message: "Could not find the table" }), true);
    assert.equal(isMissingTableError({ code: "23505", message: "duplicate key" }), false);
    assert.equal(isPermissionDeniedError({ code: "42501", message: "permission denied for table tournaments" }), true);
    assert.equal(isPermissionDeniedError({ code: "23505", message: "duplicate key" }), false);
  });
});
