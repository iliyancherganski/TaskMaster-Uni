import { NextRequest, NextResponse } from "next/server";
import { sqlQuery } from "@/lib/db/pool";
import { hashPassword } from "@/lib/auth/password";
import { attachSessionCookie } from "@/lib/auth/session";
import { RoleCode, Skill } from "@/types/database.types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const first_name = String(body.first_name || "").trim();
    const last_name = String(body.last_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const password = String(body.password || "");
    const skill_ids: number[] = Array.isArray(body.skill_ids)
      ? body.skill_ids.map(Number).filter(Number.isInteger)
      : [];

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Паролата трябва да съдържа поне 6 символа." },
        { status: 400 }
      );
    }

    // Новорегистрираните акаунти получават роля 'developer' по подразбиране
    const roleRes = await sqlQuery<{
      id: number;
      code: RoleCode;
      name: string;
      can_manage_users: boolean;
      can_manage_projects: boolean;
      can_edit_tasks: boolean;
      can_view_reports: boolean;
    }>(
      `SELECT id, code, name, can_manage_users, can_manage_projects, can_edit_tasks, can_view_reports
         FROM roles
        WHERE code = 'developer'
        LIMIT 1`
    );
    const defaultRole = roleRes.rows[0];
    if (!defaultRole) {
      return NextResponse.json(
        { error: "Липсва базова роля 'developer' в таблицата roles." },
        { status: 500 }
      );
    }

    const passwordHash = hashPassword(password);
    const inserted = await sqlQuery<{
      id: number;
      first_name: string;
      last_name: string;
      email: string;
      phone: string;
      role_id: number;
      avatar_url: string | null;
      is_active: boolean;
      created_at: string;
    }>(
      `INSERT INTO users (first_name, last_name, email, phone, password_hash, role_id, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE)
       RETURNING id, first_name, last_name, email, phone, role_id,
                 avatar_url, is_active, created_at::TEXT AS created_at`,
      [first_name, last_name, email, phone, passwordHash, defaultRole.id]
    );

    const newUser = inserted.rows[0];

    for (const skillId of skill_ids) {
      await sqlQuery(
        `INSERT INTO user_skills (user_id, skill_id) VALUES ($1, $2) ON CONFLICT (user_id, skill_id) DO NOTHING`,
        [newUser.id, skillId]
      );
    }

    const skillsRes = await sqlQuery<Skill>(
      `SELECT sk.id, sk.name, sk.color, sk.created_at::TEXT AS created_at
         FROM user_skills us
         INNER JOIN skills sk ON sk.id = us.skill_id
        WHERE us.user_id = $1
        ORDER BY sk.name ASC`,
      [newUser.id]
    );

    const response = NextResponse.json(
      {
        user: {
          ...newUser,
          full_name: `${newUser.first_name} ${newUser.last_name}`,
          role_code: defaultRole.code,
          role_name: defaultRole.name,
          can_manage_users: defaultRole.can_manage_users,
          can_manage_projects: defaultRole.can_manage_projects,
          can_edit_tasks: defaultRole.can_edit_tasks,
          can_view_reports: defaultRole.can_view_reports,
          skills: skillsRes.rows,
        },
      },
      { status: 201 }
    );
    attachSessionCookie(response, newUser.id);
    return response;
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при регистрация" },
      { status: 400 }
    );
  }
}
