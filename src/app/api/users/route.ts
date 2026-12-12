import { NextRequest, NextResponse } from "next/server";
import { createUser, listUsers } from "@/lib/db/queries";
import { requireRoles } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search") || null;
    const roleIdRaw = sp.get("roleId");
    const skillIdRaw = sp.get("skillId");
    const activeOnly = sp.get("activeOnly") === "true";

    const roleId = roleIdRaw && roleIdRaw !== "all" ? Number(roleIdRaw) : null;
    const skillId = skillIdRaw && skillIdRaw !== "all" ? Number(skillIdRaw) : null;

    const rows = await listUsers({
      search,
      roleId: roleId && Number.isInteger(roleId) ? roleId : null,
      skillId: skillId && Number.isInteger(skillId) ? skillId : null,
      activeOnly,
    });
    return NextResponse.json(rows);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "DB error" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRoles(["admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const created = await createUser({
      first_name: String(body.first_name || ""),
      last_name: String(body.last_name || ""),
      email: String(body.email || ""),
      phone: String(body.phone || ""),
      password: String(body.password || ""),
      role_id: Number(body.role_id),
      avatar_url: body.avatar_url ?? null,
      is_active: body.is_active !== undefined ? Boolean(body.is_active) : true,
      skill_ids: Array.isArray(body.skill_ids) ? body.skill_ids.map(Number) : [],
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при създаване на потребител" },
      { status: 400 }
    );
  }
}
