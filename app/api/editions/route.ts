import type { NextRequest } from "next/server";
import { openLibraryEditions } from "@/lib/server/catalog";

export async function GET(request: NextRequest) {
  const work = request.nextUrl.searchParams.get("work") ?? "";
  try {
    return Response.json({ editions: await openLibraryEditions(work) });
  } catch (e) {
    console.warn("Tome: editions lookup failed:", e);
    return Response.json({ editions: [], error: "unavailable" }, { status: 502 });
  }
}
