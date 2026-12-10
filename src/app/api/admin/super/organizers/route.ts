import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const createOrganizerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  full_name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(20).optional(),
});

const updateOrganizerSchema = z.object({
  user_id: z.string().uuid(),
  is_active: z.boolean().optional(),
  permissions: z.record(z.boolean()).optional(),
});

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = createOrganizerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid organizer details" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const { data: created, error: createErr } = await adminDb.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.full_name,
        phone: parsed.data.phone ?? "",
      },
    });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || "Failed to create organizer account" },
        { status: 400 }
      );
    }

    const defaultPermissions = {
      manage_tournament: true,
      manage_registrations: true,
      manage_payments: true,
      manage_matches: true,
      publish_announcements: true,
      export_reports: true,
    };

    await adminDb
      .from("profiles")
      .update({
        role: "organizer",
        full_name: parsed.data.full_name,
        phone: parsed.data.phone ?? null,
        is_active: true,
        permissions: defaultPermissions,
      })
      .eq("id", created.user.id);

    await logActivity({
      userId: auth.userId,
      action: "organizer_account_created",
      entityType: "profile",
      entityId: created.user.id,
      metadata: { email: parsed.data.email },
    });

    return NextResponse.json({ id: created.user.id, email: parsed.data.email }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to create organizer" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = updateOrganizerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid organizer update payload" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const { data: target } = await adminDb
      .from("profiles")
      .select("id, role")
      .eq("id", parsed.data.user_id)
      .single();

    if (!target) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }
    if (target.role === "super_admin") {
      return NextResponse.json(
        { error: "Protected: super_admin accounts cannot be modified here." },
        { status: 403 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (typeof parsed.data.is_active === "boolean") updates.is_active = parsed.data.is_active;
    if (parsed.data.permissions) updates.permissions = parsed.data.permissions;

    await adminDb.from("profiles").update(updates).eq("id", parsed.data.user_id);

    await logActivity({
      userId: auth.userId,
      action: "organizer_account_updated",
      entityType: "profile",
      entityId: parsed.data.user_id,
      metadata: updates,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to update organizer" }, { status: 500 });
  }
}
