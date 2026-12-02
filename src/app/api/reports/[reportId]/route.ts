import { NextRequest, NextResponse } from "next/server";
import { runSqlReport } from "@/lib/db/reports";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { reportId: string } }
) {
  try {
    const result = await runSqlReport(params.reportId, req.nextUrl.searchParams);
    return NextResponse.json(result);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изпълнение на справката" },
      { status: 400 }
    );
  }
}
