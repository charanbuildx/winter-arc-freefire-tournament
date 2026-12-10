import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const resultSchema = z.object({
  match_id: z.string().uuid(),
  registration_id: z.string().uuid(),
  placement: z.number().int().min(1).max(200),
  kills: z.number().int().min(0).max(200),
  points: z.number().int().min(0).max(500),
  is_approved: z.boolean().default(true),
});

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = resultSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid match result data" }, { status: 400 });
    }

    const adminDb = createAdminSupabaseClient()!;
    const { data, error } = await adminDb
      .from("match_results")
      .upsert(
        {
          match_id: parsed.data.match_id,
          registration_id: parsed.data.registration_id,
          placement: parsed.data.placement,
          kills: parsed.data.kills,
          points: parsed.data.points,
          is_approved: parsed.data.is_approved,
          approved_by: parsed.data.is_approved ? auth.userId : null,
        },
        { onConflict: "match_id,registration_id" }
      )
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    await logActivity({
      userId: auth.userId,
      action: "match_result_saved",
      entityType: "match_result",
      entityId: data.id,
      metadata: parsed.data,
    });

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to save match result" }, { status: 500 });
  }
}
