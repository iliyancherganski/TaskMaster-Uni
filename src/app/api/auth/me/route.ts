import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth/session";
import { sqlQuery } from "@/lib/db/pool";
import { Skill } from "@/types/database.types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [user, skillsRes] = await Promise.all([
      getCurrentSessionUser(),
      sqlQuery<Skill>(
        `SELECT id, name, color, created_at::TEXT AS created_at
           FROM skills
          ORDER BY name ASC`
      ),
    ]);
    return NextResponse.json({ user, skills: skillsRes.rows });
  } catch (err: unknown) {
    return NextResponse.json(
      { user: null, skills: [], error: err instanceof Error ? err.message : "DB error" },
      { status: 200 }
    );
  }
}
