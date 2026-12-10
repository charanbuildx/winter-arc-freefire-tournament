import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const announcementSchema = z.object({
  tournament_id: z.string().uuid(),
  title: z.string().trim().min(3).max(140),
  message: z.string().trim().min(3).max(2000),
});

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = announcementSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid announcement fields" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const { data, error } = await adminDb
      .from("announcements")
      .insert({
        tournament_id: parsed.data.tournament_id,
        title: parsed.data.title,
        message: parsed.data.message,
        created_by: auth.userId,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    // Broadcast in-app notification
    await adminDb.from("notifications").insert({
      user_id: null,
      tournament_id: parsed.data.tournament_id,
      type: "announcement",
      title: `Announcement: ${parsed.data.title}`,
      message: parsed.data.message,
      link: "/dashboard",
    });

    await logActivity({
      userId: auth.userId,
      action: "announcement_published",
      entityType: "announcement",
      entityId: data.id,
    });

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to publish announcement" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Missing announcement id" }, { status: 400 });

    const adminDb = createAdminSupabaseClient()!;
    await adminDb.from("announcements").delete().eq("id", id);

    await logActivity({
      userId: auth.userId,
      action: "announcement_deleted",
      entityType: "announcement",
      entityId: id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Delete failed" }, { status: 500 });
  }
}
