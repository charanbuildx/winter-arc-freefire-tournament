import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const createMatchSchema = z.object({
  tournament_id: z.string().uuid(),
  match_name: z.string().trim().min(2).max(100),
  match_date: z.string().nullable().optional(),
  room_id: z.string().trim().max(50).nullable().optional(),
  room_password: z.string().trim().max(50).nullable().optional(),
  status: z.enum(["scheduled", "live", "completed", "cancelled"]).default("scheduled"),
});

const patchMatchSchema = z.object({
  id: z.string().uuid(),
  match_name: z.string().trim().min(2).max(100).optional(),
  match_date: z.string().nullable().optional(),
  room_id: z.string().trim().max(50).nullable().optional(),
  room_password: z.string().trim().max(50).nullable().optional(),
  status: z.enum(["scheduled", "live", "completed", "cancelled"]).optional(),
  results_published: z.boolean().optional(),
});

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = createMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid match payload" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const { data, error } = await adminDb
      .from("matches")
      .insert(parsed.data)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await adminDb.from("notifications").insert({
      user_id: null,
      tournament_id: parsed.data.tournament_id,
      type: "match_scheduled",
      title: `Match Scheduled: ${parsed.data.match_name}`,
      message: "Check your Player Dashboard for updated match timings and room credentials (approved players).",
      link: "/dashboard",
    });

    await logActivity({
      userId: auth.userId,
      action: "match_created",
      entityType: "match",
      entityId: data.id,
      metadata: { match_name: parsed.data.match_name },
    });

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to create match" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = patchMatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid match update payload" }, { status: 400 });
    }

    const { id, ...updates } = parsed.data;
    const adminDb = createAdminSupabaseClient()!;
    const { data, error } = await adminDb
      .from("matches")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (updates.room_id || updates.match_date || updates.status) {
      await adminDb.from("notifications").insert({
        user_id: null,
        tournament_id: data.tournament_id,
        type: "match_updated",
        title: `Match Updated: ${data.match_name}`,
        message: "Match schedule or Room credentials were updated. Check your Player Dashboard.",
        link: "/dashboard",
      });
    }

    await logActivity({
      userId: auth.userId,
      action: "match_updated",
      entityType: "match",
      entityId: id,
      metadata: updates,
    });

    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to update match" }, { status: 500 });
  }
}
