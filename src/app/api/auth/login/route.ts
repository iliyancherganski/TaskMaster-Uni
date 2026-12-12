import { NextRequest, NextResponse } from "next/server";
import { sqlQuery } from "@/lib/db/pool";
import { verifyPassword } from "@/lib/auth/password";
import { attachSessionCookie } from "@/lib/auth/session";
import { RoleCode, Skill } from "@/types/database.types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Моля, въведете имейл и парола." },
        { status: 400 }
      );
    }

    const res = await sqlQuery<{
      id: number;
      first_name: string;
      last_name: string;
      full_name: string;
      email: string;
      phone: string;
      password_hash: string;
      role_id: number;
      role_code: RoleCode;
      role_name: string;
      can_manage_users: boolean;
      can_manage_projects: boolean;
      can_edit_tasks: boolean;
      can_view_reports: boolean;
      avatar_url: string | null;
      is_active: boolean;
      created_at: string;
    }>(
      `SELECT u.id, u.first_name, u.last_name,
              (u.first_name || ' ' || u.last_name) AS full_name,
              u.email, u.phone, u.password_hash, u.role_id,
              rl.code AS role_code, rl.name AS role_name,
              rl.can_manage_users, rl.can_manage_projects,
              rl.can_edit_tasks, rl.can_view_reports,
              u.avatar_url, u.is_active, u.created_at::TEXT AS created_at
         FROM users u
         INNER JOIN roles rl ON rl.id = u.role_id
        WHERE LOWER(u.email) = $1`,
      [email]
    );

    const userRow = res.rows[0];
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      return NextResponse.json(
        { error: "Грешен имейл или парола." },
        { status: 401 }
      );
    }

    if (!userRow.is_active) {
      return NextResponse.json(
        { error: "Този акаунт е деактивиран. Свържете се с администратор." },
        { status: 403 }
      );
    }

    const skillsRes = await sqlQuery<Skill>(
      `SELECT sk.id, sk.name, sk.color, sk.created_at::TEXT AS created_at
         FROM user_skills us
         INNER JOIN skills sk ON sk.id = us.skill_id
        WHERE us.user_id = $1
        ORDER BY sk.name ASC`,
      [userRow.id]
    );

    const { password_hash: _ignored, ...safeUser } = userRow;
    void _ignored;

    const response = NextResponse.json({
      user: { ...safeUser, skills: skillsRes.rows },
    });
    attachSessionCookie(response, userRow.id);
    return response;
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при вход" },
      { status: 500 }
    );
  }
}
