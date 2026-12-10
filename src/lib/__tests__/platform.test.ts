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
