import { NextRequest, NextResponse } from "next/server";
import { callGetUserTaskMetrics } from "@/lib/db/procedures";
import { requireRoles } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Невалидно ID на потребител." }, { status: 400 });
    }
    const roleParam = req.nextUrl.searchParams.get("assignmentRole");
    const metrics = await callGetUserTaskMetrics(
      id,
      roleParam && roleParam !== "all" ? roleParam : null
    );
    return NextResponse.json(metrics);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при зареждане на статистиката" },
      { status: 400 }
    );
  }
}
