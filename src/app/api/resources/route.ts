import { NextRequest, NextResponse } from "next/server";
import { createResourceWithFile, isUserAssignedToTask } from "@/lib/db/queries";
import { ResourceType } from "@/types/database.types";
import { requireRoles } from "@/lib/auth/session";

export async function POST(req: NextRequest) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const taskId = Number(body.task_id);
    const canEditByRole = ["admin", "team_lead", "developer", "qa_engineer"].includes(
      auth.user.role_code
    );
    if (!canEditByRole) {
      const assigned = Number.isInteger(taskId) && (await isUserAssignedToTask(taskId, auth.user.id));
      if (!assigned) {
        return NextResponse.json(
          { error: "Нямате права да добавяте ресурси към задача, към която не сте назначен." },
          { status: 403 }
        );
      }
    }

    const rawUrl = String(body.file_url || "").trim();
    let fallbackName = String(body.file_name || "").trim();
    if (!fallbackName && rawUrl) {
      try {
        fallbackName = new URL(rawUrl).hostname;
      } catch {
        fallbackName = rawUrl.slice(0, 80);
      }
    }
    const cleanName = String(body.name || "").trim() || fallbackName || "Ресурс";

    const created = await createResourceWithFile({
      task_id: taskId,
      name: cleanName,
      resource_type: (body.resource_type || "link") as ResourceType,
      description: body.description ?? null,
      display_width_pct:
        body.display_width_pct !== undefined ? Number(body.display_width_pct) : 100,
      file_name: fallbackName || cleanName,
      file_url: rawUrl,
      file_size_kb: body.file_size_kb !== undefined ? Number(body.file_size_kb) : 0,
      mime_type: body.mime_type || (body.resource_type === "link" ? "text/uri-list" : "application/octet-stream"),
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при добавяне на ресурс/файл" },
      { status: 400 }
    );
  }
}
