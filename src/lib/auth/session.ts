// ============================================================================
// TaskMaster-Uni — Подписана HttpOnly Cookie сесия + RBAC проверки по роли
// ============================================================================

import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { sqlQuery } from "@/lib/db/pool";
import { RoleCode, RolePermission, Skill, User } from "@/types/database.types";

export const SESSION_COOKIE_NAME = "tm_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 дни

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || process.env.DATABASE_URL || "taskmaster-uni-dev-secret-2026";
}

interface SessionPayload {
  userId: number;
  exp: number;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSessionToken(userId: number): string {
  const payload: SessionPayload = {
    userId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expected = signPayload(payloadB64);

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as SessionPayload;
    if (!Number.isInteger(parsed.userId) || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function attachSessionCookie(res: NextResponse, userId: number): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: createSessionToken(userId),
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

/**
 * Зарежда текущо влезлия потребител директно от PostgreSQL (users + roles + user_skills + skills).
 */
export async function getCurrentSessionUser(): Promise<User | null> {
  const token = cookies().get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const userRes = await sqlQuery<{
    id: number;
    first_name: string;
    last_name: string;
    full_name: string;
    email: string;
    phone: string;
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
            u.email, u.phone, u.role_id,
            rl.code AS role_code, rl.name AS role_name,
            rl.can_manage_users, rl.can_manage_projects,
            rl.can_edit_tasks, rl.can_view_reports,
            u.avatar_url, u.is_active, u.created_at::TEXT AS created_at
       FROM users u
       INNER JOIN roles rl ON rl.id = u.role_id
      WHERE u.id = $1
        AND u.is_active = TRUE`,
    [payload.userId]
  );

  const row = userRes.rows[0];
  if (!row) return null;

  const skillsRes = await sqlQuery<Skill>(
    `SELECT sk.id, sk.name, sk.color, sk.created_at::TEXT AS created_at
       FROM user_skills us
       INNER JOIN skills sk ON sk.id = us.skill_id
      WHERE us.user_id = $1
      ORDER BY sk.name ASC`,
    [row.id]
  );

  return {
    ...row,
    skills: skillsRes.rows,
  };
}

/**
 * Динамична RBAC проверка по право от таблицата roles в PostgreSQL.
 */
export async function requirePermission(
  permission?: RolePermission
): Promise<{ user: User; errorResponse?: undefined } | { user?: undefined; errorResponse: NextResponse }> {
  const user = await getCurrentSessionUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Не сте влезли в системата. Моля, влезте с вашия акаунт." },
        { status: 401 }
      ),
    };
  }

  if (permission && !user[permission]) {
    return {
      errorResponse: NextResponse.json(
        { error: `Нямате права за тази операция (текуща роля: ${user.role_name}).` },
        { status: 403 }
      ),
    };
  }

  return { user };
}

/**
 * Сървърна RBAC проверка за API маршрути (съвместима с динамичните права от таблица roles).
 */
export async function requireRoles(
  allowedRoles?: RoleCode[]
): Promise<{ user: User; errorResponse?: undefined } | { user?: undefined; errorResponse: NextResponse }> {
  if (!allowedRoles || allowedRoles.length === 0) {
    return requirePermission();
  }
  if (allowedRoles.length === 1 && allowedRoles[0] === "admin") {
    return requirePermission("can_manage_users");
  }
  if (allowedRoles.includes("team_lead") && !allowedRoles.includes("developer")) {
    return requirePermission("can_manage_projects");
  }
  if (allowedRoles.includes("developer")) {
    return requirePermission("can_edit_tasks");
  }
  return requirePermission();
}
