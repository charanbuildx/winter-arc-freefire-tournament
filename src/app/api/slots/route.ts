import { NextResponse } from "next/server";
import { fetchLiveSlotSnapshot } from "@/lib/data/live-slots";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  const snapshot = await fetchLiveSlotSnapshot();

  if (!snapshot.ok) {
    return NextResponse.json(
      { error: snapshot.error || "Unable to fetch live slot availability." },
      { status: 503, headers: NO_CACHE_HEADERS }
    );
  }

  return NextResponse.json(snapshot, { status: 200, headers: NO_CACHE_HEADERS });
}
