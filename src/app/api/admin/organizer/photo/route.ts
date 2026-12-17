import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { AuthGuardError, requireRole } from "@/lib/auth/guards";
import {
  PLAYER_PHOTOS_BUCKET,
  SITE_ASSETS_BUCKET,
  parseSafePhotoRef,
  resolvePhotoSignedUrl,
} from "@/lib/storage/photos";

export async function GET(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  try {
    await requireRole(["organizer", "super_admin"]);
    const { searchParams } = new URL(request.url);
    const rawPath = searchParams.get("path") || "";
    const mode = searchParams.get("mode") || "url";
    const filename = (searchParams.get("name") || "player-photo").replace(/[^a-zA-Z0-9._-]/g, "_");

    const parsed = parseSafePhotoRef(rawPath);
    if (parsed.kind === "invalid" || !parsed.objectPath) {
      return NextResponse.json(
        { error: "Invalid or unauthorized photo path." },
        { status: 400 }
      );
    }

    const adminDb = createAdminSupabaseClient()!;

    if (mode === "url") {
      const signedUrl = await resolvePhotoSignedUrl(adminDb, rawPath, 300);
      if (!signedUrl) {
        return NextResponse.json({ error: "Photo not found." }, { status: 404 });
      }
      return NextResponse.json({ signedUrl });
    }

    const bucket =
      parsed.kind === "player_photos" ? PLAYER_PHOTOS_BUCKET : SITE_ASSETS_BUCKET;
    const { data: blob, error: dlErr } = await adminDb.storage
      .from(bucket)
      .download(parsed.objectPath);

    if (dlErr || !blob) {
      return NextResponse.json({ error: "Photo unavailable in storage." }, { status: 404 });
    }

    const arrayBuffer = await blob.arrayBuffer();
    const mimeType = blob.type || "image/jpeg";

    if (mode === "dataurl") {
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      return NextResponse.json({
        dataUrl: `data:${mimeType};base64,${base64}`,
        mimeType,
      });
    }

    const ext = mimeType.includes("png") ? "png" : mimeType.includes("webp") ? "webp" : "jpg";
    return new NextResponse(Buffer.from(arrayBuffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": `attachment; filename="${filename}.${ext}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Failed to load player photo." }, { status: 500 });
  }
}
