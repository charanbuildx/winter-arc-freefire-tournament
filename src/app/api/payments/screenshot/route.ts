import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile } from "@/lib/auth/guards";

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const path = typeof body?.screenshot_path === "string" ? body.screenshot_path.trim() : "";

  if (!path) {
    return NextResponse.json({ error: "Missing screenshot path" }, { status: 400 });
  }

  const isAdmin = auth.profile.role === "organizer" || auth.profile.role === "super_admin";
  const ownsFolder = path.startsWith(`${auth.userId}/`);

  if (!isAdmin && !ownsFolder) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const adminDb = createAdminSupabaseClient()!;
  const { data, error } = await adminDb.storage
    .from("payment-screenshots")
    .createSignedUrl(path, 120);

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Unable to generate signed URL" }, { status: 404 });
  }

  return NextResponse.json({ signedUrl: data.signedUrl });
}
