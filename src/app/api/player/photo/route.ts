import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { isServiceRoleConfigured } from "@/lib/supabase/config";
import { getCurrentProfile, logActivity } from "@/lib/auth/guards";
import {
  ALLOWED_PHOTO_MIME_EXT,
  PLAYER_PHOTOS_BUCKET,
  ensurePlayerPhotosBucket,
  resolvePhotoSignedUrl,
} from "@/lib/storage/photos";

export async function POST(request: Request) {
  if (!isServiceRoleConfigured()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const auth = await getCurrentProfile();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await request.formData().catch(() => null);
  const rawFile = formData?.get("photo");
  if (!(rawFile instanceof File) || rawFile.size <= 0) {
    return NextResponse.json({ error: "Please select an image file to upload." }, { status: 400 });
  }

  const ext = ALLOWED_PHOTO_MIME_EXT[rawFile.type];
  if (!ext) {
    return NextResponse.json(
      { error: "Only PNG, JPG, or WebP profile photos are allowed." },
      { status: 400 }
    );
  }
  if (rawFile.size > 5 * 1024 * 1024) {
    return NextResponse.json(
      { error: "Profile photo must be 5 MB or smaller." },
      { status: 400 }
    );
  }

  const adminDb = createAdminSupabaseClient()!;
  await ensurePlayerPhotosBucket(adminDb);

  const objectPath = `${auth.userId}/avatar-${Date.now()}.${ext}`;
  const bytes = new Uint8Array(await rawFile.arrayBuffer());
  const { error: uploadErr } = await adminDb.storage
    .from(PLAYER_PHOTOS_BUCKET)
    .upload(objectPath, bytes, { contentType: rawFile.type, upsert: true });

  if (uploadErr) {
    return NextResponse.json(
      { error: uploadErr.message || "Failed to upload player photo." },
      { status: 400 }
    );
  }

  const storedRef = `${PLAYER_PHOTOS_BUCKET}/${objectPath}`;

  await adminDb
    .from("profiles")
    .update({ avatar_url: storedRef })
    .eq("id", auth.userId);

  // Also link registration photo_path when migration 012 column exists
  await adminDb
    .from("registrations")
    .update({ photo_path: storedRef })
    .eq("user_id", auth.userId)
    .then(() => undefined);

  const signedUrl = await resolvePhotoSignedUrl(adminDb, storedRef, 300);

  await logActivity({
    userId: auth.userId,
    action: "player_photo_uploaded",
    entityType: "profile",
    entityId: auth.userId,
  });

  return NextResponse.json({ photoPath: storedRef, signedUrl });
}
