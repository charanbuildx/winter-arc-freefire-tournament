import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "@/lib/supabase/config";

export const PLAYER_PHOTOS_BUCKET = "player-photos";
export const SITE_ASSETS_BUCKET = "site-assets";
export const ALLOWED_PHOTO_MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

export interface ParsedPhotoRef {
  kind: "player_photos" | "site_assets_path" | "public_supabase_url" | "invalid";
  objectPath: string | null;
}

/**
 * Validates and classifies a stored player/organizer photo reference.
 * Strictly blocks `payment-screenshots` and untrusted external origins.
 */
export function parseSafePhotoRef(raw: string | null | undefined): ParsedPhotoRef {
  const value = (raw || "").trim();
  if (!value || value.includes("..") || value.toLowerCase().includes("payment-screenshots")) {
    return { kind: "invalid", objectPath: null };
  }

  if (value.startsWith(`${PLAYER_PHOTOS_BUCKET}/`)) {
    const objectPath = value.slice(PLAYER_PHOTOS_BUCKET.length + 1);
    return objectPath
      ? { kind: "player_photos", objectPath }
      : { kind: "invalid", objectPath: null };
  }

  if (value.startsWith(`${SITE_ASSETS_BUCKET}/`)) {
    const objectPath = value.slice(SITE_ASSETS_BUCKET.length + 1);
    return objectPath
      ? { kind: "site_assets_path", objectPath }
      : { kind: "invalid", objectPath: null };
  }

  const pubCfg = getSupabasePublicConfig();
  if (pubCfg && value.startsWith(`${pubCfg.url}/storage/v1/object/public/${SITE_ASSETS_BUCKET}/`)) {
    const prefix = `${pubCfg.url}/storage/v1/object/public/${SITE_ASSETS_BUCKET}/`;
    const objectPath = value.slice(prefix.length);
    return objectPath
      ? { kind: "public_supabase_url", objectPath }
      : { kind: "invalid", objectPath: null };
  }

  return { kind: "invalid", objectPath: null };
}

export async function ensurePlayerPhotosBucket(adminDb: SupabaseClient): Promise<void> {
  const { data } = await adminDb.storage.getBucket(PLAYER_PHOTOS_BUCKET);
  if (data) return;

  await adminDb.storage.createBucket(PLAYER_PHOTOS_BUCKET, {
    public: false,
    fileSizeLimit: 5 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp"],
  });
}

export async function resolvePhotoSignedUrl(
  adminDb: SupabaseClient,
  rawPath: string | null | undefined,
  expiresSeconds = 300
): Promise<string | null> {
  const parsed = parseSafePhotoRef(rawPath);
  if (parsed.kind === "invalid" || !parsed.objectPath) {
    return null;
  }

  if (parsed.kind === "player_photos") {
    const { data, error } = await adminDb.storage
      .from(PLAYER_PHOTOS_BUCKET)
      .createSignedUrl(parsed.objectPath, expiresSeconds);
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  }

  const { data } = adminDb.storage
    .from(SITE_ASSETS_BUCKET)
    .getPublicUrl(parsed.objectPath);
  return data.publicUrl ?? null;
}
