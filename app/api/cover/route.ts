import type { NextRequest } from "next/server";
import { fetchCover } from "@/lib/server/catalog";

/** Fetches a catalogue cover so the browser can keep its own copy (Google's images send no CORS headers). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url") ?? "";
  try {
    const { bytes, type } = await fetchCover(url);
    return new Response(bytes, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=86400" } });
  } catch (e) {
    return new Response(e instanceof Error ? e.message : "Cover unavailable", { status: 502 });
  }
}
