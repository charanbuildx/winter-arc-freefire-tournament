import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile } from "@/lib/auth/guards";
import { normalizePhone } from "@/lib/validators/registration";

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(10).max(20),
  avatar_url: z.string().trim().max(400).optional().nullable(),
});

export async function PATCH(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile details" },
      { status: 400 }
    );
  }

  const adminDb = createAdminSupabaseClient()!;
  const { error } = await adminDb
    .from("profiles")
    .update({
      full_name: parsed.data.full_name,
      phone: normalizePhone(parsed.data.phone),
      ...(parsed.data.avatar_url !== undefined ? { avatar_url: parsed.data.avatar_url } : {}),
    })
    .eq("id", auth.userId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true });
}
