import { NextRequest, NextResponse } from "next/server";
import { fetchBoardData } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

function parseIntOrNull(val: string | null): number | null {
  if (!val || val === "all" || val.trim() === "") return null;
  const n = Number(val);
  return Number.isInteger(n) ? n : null;
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const data = await fetchBoardData({
      projectId: parseIntOrNull(sp.get("projectId")),
      userId: parseIntOrNull(sp.get("userId")),
      tagId: parseIntOrNull(sp.get("tagId")),
      search: sp.get("search")?.trim() || null,
      includeArchived: sp.get("includeArchived") === "true",
    });
    return NextResponse.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Грешка при зареждане на данните";
    return NextResponse.json({ connected: false, error: message }, { status: 500 });
  }
}
