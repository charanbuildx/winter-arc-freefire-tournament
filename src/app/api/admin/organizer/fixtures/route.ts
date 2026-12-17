import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, logActivity, requireRole } from "@/lib/auth/guards";

const fixtureItemSchema = z.object({
  round_number: z.number().int().min(1).max(20),
  match_number: z.number().int().min(1).max(200),
  lobby_name: z.string().trim().min(1).max(60),
  match_name: z.string().trim().min(2).max(120),
  match_date_iso: z.string().min(10),
  category: z.enum(["individual", "squad"]),
  max_participants: z.number().int().min(2).max(100),
  match_notes: z.string().max(400).optional().default(""),
  participant_ids: z.array(z.string().uuid()),
});

const saveFixturesSchema = z.object({
  tournament_id: z.string().uuid(),
  mode: z.enum(["append", "replace_drafts"]),
  publish: z.boolean().default(false),
  fixtures: z.array(fixtureItemSchema).min(1).max(40),
});

const patchFixtureSchema = z.object({
  match_id: z.string().uuid(),
  is_published: z.boolean().optional(),
  match_name: z.string().trim().min(2).max(120).optional(),
  lobby_name: z.string().trim().min(1).max(60).optional(),
  match_date: z.string().optional(),
  match_notes: z.string().max(400).nullable().optional(),
  status: z.enum(["scheduled", "live", "completed", "cancelled"]).optional(),
});

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = saveFixturesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid fixture schedule payload" },
        { status: 400 }
      );
    }

    const adminDb = createAdminSupabaseClient()!;
    const { tournament_id, mode, publish, fixtures } = parsed.data;

    // Protect existing published matches & recorded match_results
    if (mode === "replace_drafts") {
      const { data: draftMatches, error: draftFetchErr } = await adminDb
        .from("matches")
        .select("id, is_published, results_published")
        .eq("tournament_id", tournament_id);

      if (draftFetchErr) {
        const msg = draftFetchErr.message.includes("is_published") || draftFetchErr.code === "42703"
          ? "Database migration 013 must be applied in Supabase SQL Editor before saving match fixtures."
          : draftFetchErr.message;
        return NextResponse.json({ error: msg }, { status: 400 });
      }

      const { data: existingResults } = await adminDb.from("match_results").select("match_id");
      const matchesWithResults = new Set(
        (existingResults ?? []).map((r) => r.match_id as string)
      );

      const safeDraftIdsToDelete = (draftMatches ?? [])
        .filter((m) => !m.is_published && !m.results_published && !matchesWithResults.has(m.id as string))
        .map((m) => m.id as string);

      if (safeDraftIdsToDelete.length > 0) {
        await adminDb.from("matches").delete().in("id", safeDraftIdsToDelete);
      }
    }

    const createdMatchIds: string[] = [];

    for (const fx of fixtures) {
      // Ensure no duplicate registration_id in the same lobby
      const uniqueParticipantIds = Array.from(new Set(fx.participant_ids));

      const { data: insertedMatch, error: insErr } = await adminDb
        .from("matches")
        .insert({
          tournament_id,
          match_name: fx.match_name,
          match_date: fx.match_date_iso,
          round_number: fx.round_number,
          match_number: fx.match_number,
          lobby_name: fx.lobby_name,
          category: fx.category,
          max_participants: fx.max_participants,
          match_notes: fx.match_notes || null,
          is_published: publish,
          status: "scheduled",
        })
        .select("id")
        .single();

      if (insErr || !insertedMatch) {
        const msg =
          insErr?.code === "42703" || insErr?.code === "PGRST204"
            ? "Database migration 013 must be applied in Supabase SQL Editor before saving match fixtures."
            : insErr?.message || "Failed to save match fixture.";
        return NextResponse.json({ error: msg }, { status: 400 });
      }

      createdMatchIds.push(insertedMatch.id as string);

      if (uniqueParticipantIds.length > 0) {
        const participantRows = uniqueParticipantIds.map((regId, idx) => ({
          match_id: insertedMatch.id,
          registration_id: regId,
          slot_index: idx + 1,
        }));
        const { error: mpErr } = await adminDb
          .from("match_participants")
          .insert(participantRows);

        if (mpErr) {
          return NextResponse.json({ error: mpErr.message }, { status: 400 });
        }
      }
    }

    if (publish) {
      await adminDb.from("notifications").insert({
        user_id: null,
        tournament_id,
        type: "fixtures_published",
        title: "Match Schedule & Fixtures Published",
        message: `${fixtures.length} match lobby fixture(s) are now live on the Match Schedule. Room details unlock for approved entries.`,
        link: "/tournament",
      });
    }

    await logActivity({
      userId: auth.userId,
      action: publish ? "fixtures_published" : "fixtures_draft_saved",
      entityType: "match",
      entityId: tournament_id,
      metadata: {
        count: fixtures.length,
        mode,
        publish,
        match_ids: createdMatchIds,
      },
    });

    return NextResponse.json(
      {
        success: true,
        published: publish,
        count: createdMatchIds.length,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to save fixture schedule" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    const auth = await requireRole(["organizer", "super_admin"]);
    const body = await request.json().catch(() => null);
    const parsed = patchFixtureSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid fixture update payload" }, { status: 400 });
    }

    const { match_id, ...updates } = parsed.data;
    const adminDb = createAdminSupabaseClient()!;
    const { data, error } = await adminDb
      .from("matches")
      .update(updates)
      .eq("id", match_id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    if (updates.is_published === true) {
      await adminDb.from("notifications").insert({
        user_id: null,
        tournament_id: data.tournament_id,
        type: "fixture_published",
        title: `Match Published: ${data.match_name}`,
        message: "Match fixture is now visible on the public Match Schedule.",
        link: "/tournament",
      });
    }

    await logActivity({
      userId: auth.userId,
      action:
        updates.is_published !== undefined
          ? updates.is_published
            ? "fixture_published"
            : "fixture_unpublished"
          : "fixture_updated",
      entityType: "match",
      entityId: match_id,
      metadata: updates,
    });

    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to update fixture" }, { status: 500 });
  }
}
