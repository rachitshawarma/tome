import type { NextRequest } from "next/server";
import { searchCatalog } from "@/lib/server/catalog";

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim().slice(0, 200) ?? "";
  if (q.length < 2) return Response.json({ results: [], sources: { openLibrary: "ok", googleBooks: "off" } });
  const data = await searchCatalog(q);
  return Response.json(data, { status: data.sources.openLibrary === "failed" && data.results.length === 0 ? 502 : 200 });
}
