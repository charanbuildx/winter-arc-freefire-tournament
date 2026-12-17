import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";
import { ALLOWED_PHOTO_MIME_EXT, SITE_ASSETS_BUCKET } from "@/lib/storage/photos";
import { normalizePhone } from "@/lib/validators/registration";

const profilePatchSchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(20).optional().nullable(),
});

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = profilePatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid organizer profile details" },
        { status: 400 }
      );
    }

    const adminDb = createAdminSupabaseClient()!;
    const cleanPhone = parsed.data.phone?.trim()
      ? normalizePhone(parsed.data.phone.trim())
      : null;

    const { error } = await adminDb
      .from("profiles")
      .update({
        full_name: parsed.data.full_name,
        phone: cleanPhone,
      })
      .eq("id", auth.userId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logActivity({
      userId: auth.userId,
      action: "organizer_profile_updated",
      entityType: "profile",
      entityId: auth.userId,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to update organizer profile" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const formData = await request.formData().catch(() => null);
    const file = formData?.get("avatar");
    if (!(file instanceof File) || file.size <= 0) {
      return NextResponse.json({ error: "Choose an image file to upload." }, { status: 400 });
    }

    const ext = ALLOWED_PHOTO_MIME_EXT[file.type];
    if (!ext) {
      return NextResponse.json(
        { error: "Only PNG, JPG, or WebP avatars are supported." },
        { status: 400 }
      );
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Avatar image must be under 5 MB." }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const objectPath = `organizer-avatars/${auth.userId}-${Date.now()}.${ext}`;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { error: uploadErr } = await adminDb.storage
      .from(SITE_ASSETS_BUCKET)
      .upload(objectPath, bytes, { contentType: file.type, upsert: true });

    if (uploadErr) {
      return NextResponse.json({ error: uploadErr.message }, { status: 400 });
    }

    const { data: pubData } = adminDb.storage
      .from(SITE_ASSETS_BUCKET)
      .getPublicUrl(objectPath);
    const avatarUrl = pubData.publicUrl;

    await adminDb
      .from("profiles")
      .update({ avatar_url: avatarUrl })
      .eq("id", auth.userId);

    await logActivity({
      userId: auth.userId,
      action: "organizer_avatar_updated",
      entityType: "profile",
      entityId: auth.userId,
    });

    return NextResponse.json({ avatarUrl });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Avatar upload failed" }, { status: 500 });
  }
}
