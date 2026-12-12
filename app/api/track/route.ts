import type { NextRequest } from "next/server";
import { ItunesUnavailable, confirmTrack } from "@/lib/server/itunes";
import { TRACKS } from "@/lib/music/tracks";

/** GET /api/track?title=…&artist=… — confirms one track from Tome's own list. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const title = q.get("title") ?? "";
  const artist = q.get("artist") ?? "";
  // Only tracks on Tome's list are looked up, so the route can't be used as an open proxy.
  if (!TRACKS.some((t) => t.title === title && t.artist === artist)) {
    return Response.json({ error: "not on the list" }, { status: 400 });
  }
  try {
    return Response.json({ track: await confirmTrack(title, artist) });
  } catch (e) {
    if (!(e instanceof ItunesUnavailable)) console.warn("Tome: track check failed:", e);
    return Response.json({ error: "unavailable" }, { status: 502 });
  }
}
