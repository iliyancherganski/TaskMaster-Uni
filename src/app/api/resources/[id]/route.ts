import { NextRequest, NextResponse } from "next/server";
import {
  deleteResource,
  getResourceFileUrls,
  getResourceTaskId,
  isUserAssignedToTask,
  updateResource,
} from "@/lib/db/queries";
import { deleteFromSupabaseStorage } from "@/lib/storage/supabase-storage";
import { requireRoles } from "@/lib/auth/session";

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const id = Number(params.id);
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на ресурс" }, { status: 400 });
    }
    const canEditByRole = ["admin", "team_lead", "developer", "qa_engineer"].includes(
      auth.user.role_code
    );
    if (!canEditByRole) {
      const taskId = await getResourceTaskId(id);
      const assigned = taskId !== null && (await isUserAssignedToTask(taskId, auth.user.id));
      if (!assigned) {
        return NextResponse.json(
          { error: "Нямате права да редактирате ресурси на тази задача." },
          { status: 403 }
        );
      }
    }
    const body = await req.json();
    await updateResource(id, {
      name: body.name,
      description: body.description,
      display_width_pct:
        body.display_width_pct !== undefined ? Number(body.display_width_pct) : undefined,
    });
    return NextResponse.json({ updated: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при редакция на ресурс" },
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
    if (!Number.isInteger(id)) {
      return NextResponse.json({ error: "Невалидно ID на ресурс" }, { status: 400 });
    }
    const canEditByRole = ["admin", "team_lead", "developer", "qa_engineer"].includes(
      auth.user.role_code
    );
    if (!canEditByRole) {
      const taskId = await getResourceTaskId(id);
      const assigned = taskId !== null && (await isUserAssignedToTask(taskId, auth.user.id));
      if (!assigned) {
        return NextResponse.json(
          { error: "Нямате права да изтривате ресурси от тази задача." },
          { status: 403 }
        );
      }
    }
    const fileUrls = await getResourceFileUrls(id);
    await deleteResource(id);
    for (const url of fileUrls) {
      await deleteFromSupabaseStorage(url);
    }
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при изтриване на ресурс" },
      { status: 400 }
    );
  }
}
