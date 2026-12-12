import { NextRequest, NextResponse } from "next/server";
import { sqlQuery } from "@/lib/db/pool";
import { updateUser } from "@/lib/db/queries";
import {
  deleteFromSupabaseStorage,
  uploadAvatarToSupabaseStorage,
} from "@/lib/storage/supabase-storage";
import { requireRoles } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export async function POST(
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

    const isAdmin = auth.user.can_manage_users;
    const isSelf = auth.user.id === id;
    if (!isAdmin && !isSelf) {
      return NextResponse.json(
        { error: "Нямате права да променяте снимката на този потребител." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Не е избрана снимка." }, { status: 400 });
    }

    const prevRes = await sqlQuery<{ avatar_url: string | null }>(
      `SELECT avatar_url FROM users WHERE id = $1`,
      [id]
    );
    const oldAvatarUrl = prevRes.rows[0]?.avatar_url || null;

    const uploaded = await uploadAvatarToSupabaseStorage({ file, userId: id });
    const updated = await updateUser(id, { avatar_url: uploaded.publicUrl });

    if (oldAvatarUrl && oldAvatarUrl !== uploaded.publicUrl) {
      await deleteFromSupabaseStorage(oldAvatarUrl);
    }

    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при качване на снимка" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Невалидно ID на потребител." }, { status: 400 });
    }

    const isAdmin = auth.user.can_manage_users;
    const isSelf = auth.user.id === id;
    if (!isAdmin && !isSelf) {
      return NextResponse.json(
        { error: "Нямате права да премахвате снимката на този потребител." },
        { status: 403 }
      );
    }

    const prevRes = await sqlQuery<{ avatar_url: string | null }>(
      `SELECT avatar_url FROM users WHERE id = $1`,
      [id]
    );
    const oldAvatarUrl = prevRes.rows[0]?.avatar_url || null;

    const updated = await updateUser(id, { avatar_url: null });
    if (oldAvatarUrl) {
      await deleteFromSupabaseStorage(oldAvatarUrl);
    }

    return NextResponse.json(updated);
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при премахване на снимка" },
      { status: 400 }
    );
  }
}
