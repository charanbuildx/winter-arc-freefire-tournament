import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile } from "@/lib/auth/guards";

function sanitizeObjectPath(raw: string): string | null {
  const clean = raw.trim();
  if (!clean || clean.includes("..") || clean.startsWith("/") || clean.startsWith("http")) {
    return null;
  }
  return clean;
}

export async function GET(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const path = sanitizeObjectPath(searchParams.get("path") || "");
  const mode = searchParams.get("mode") === "download" ? "download" : "url";
  const filename = (searchParams.get("name") || "payment-screenshot").replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );

  if (!path) {
    return NextResponse.json({ error: "Invalid screenshot path" }, { status: 400 });
  }

  const isAdmin = auth.profile.role === "organizer" || auth.profile.role === "super_admin";
  const ownsFolder = path.startsWith(`${auth.userId}/`);
  if (!isAdmin && !ownsFolder) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const adminDb = createAdminSupabaseClient()!;

  if (mode === "url") {
    const { data, error } = await adminDb.storage
      .from("payment-screenshots")
      .createSignedUrl(path, 180);

    if (error || !data?.signedUrl) {
      return NextResponse.json({ error: "Unable to generate signed URL" }, { status: 404 });
    }
    return NextResponse.json({ signedUrl: data.signedUrl });
  }

  const { data: blob, error: dlErr } = await adminDb.storage
    .from("payment-screenshots")
    .download(path);

  if (dlErr || !blob) {
    return NextResponse.json({ error: "Payment screenshot unavailable" }, { status: 404 });
  }

  const arrayBuffer = await blob.arrayBuffer();
  const mimeType = blob.type || "image/jpeg";
  const ext = mimeType.includes("png") ? "png" : mimeType.includes("webp") ? "webp" : "jpg";

  return new NextResponse(Buffer.from(arrayBuffer), {
    status: 200,
    headers: {
      "Content-Type": mimeType,
      "Content-Disposition": `attachment; filename="${filename}.${ext}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const path = sanitizeObjectPath(typeof body?.screenshot_path === "string" ? body.screenshot_path : "");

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
    .createSignedUrl(path, 180);

  if (error || !data?.signedUrl) {
    return NextResponse.json({ error: "Unable to generate signed URL" }, { status: 404 });
  }

  return NextResponse.json({ signedUrl: data.signedUrl });
}
