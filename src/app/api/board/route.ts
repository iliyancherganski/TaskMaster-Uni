import { NextResponse } from "next/server";
import { fetchBoardData } from "@/lib/db/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await fetchBoardData();
    return NextResponse.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Грешка при зареждане на данните";
    return NextResponse.json({ connected: false, error: message }, { status: 500 });
  }
}
