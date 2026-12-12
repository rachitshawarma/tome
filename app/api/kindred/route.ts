import type { NextRequest } from "next/server";
import { findKindred } from "@/lib/server/kindred";

/** GET /api/kindred?title=…&author=…&subject=…&subject=… — catalogue details only, never notes. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const title = (q.get("title") ?? "").slice(0, 200).trim();
  const author = (q.get("author") ?? "").slice(0, 120).trim();
  const subjects = q.getAll("subject").map((s) => s.slice(0, 60).trim()).filter(Boolean).slice(0, 10);
  if (!title) return Response.json({ candidates: [], status: "ok" });
  try {
    return Response.json(await findKindred(title, author, subjects));
  } catch (e) {
    console.warn("Tome: kindred lookup failed:", e);
    return Response.json({ candidates: [], status: "failed" }, { status: 502 });
  }
}
