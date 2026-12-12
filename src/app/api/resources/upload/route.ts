import { NextRequest, NextResponse } from "next/server";
import { createResourceWithFile, isUserAssignedToTask } from "@/lib/db/queries";
import {
  detectResourceCategory,
  uploadToSupabaseStorage,
} from "@/lib/storage/supabase-storage";
import { requireRoles } from "@/lib/auth/session";
import { ResourceType } from "@/types/database.types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireRoles();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const taskId = Number(formData.get("task_id"));

    if (!Number.isInteger(taskId) || taskId <= 0) {
      return NextResponse.json({ error: "Невалидно ID на задача." }, { status: 400 });
    }
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Не е избран файл за качване." }, { status: 400 });
    }

    const canEditByRole = ["admin", "team_lead", "developer", "qa_engineer"].includes(
      auth.user.role_code
    );
    if (!canEditByRole) {
      const assigned = await isUserAssignedToTask(taskId, auth.user.id);
      if (!assigned) {
        return NextResponse.json(
          { error: "Нямате права да качвате ресурси към задача, към която не сте назначен." },
          { status: 403 }
        );
      }
    }

    const rawCategory = String(formData.get("resource_type") || "").trim();
    const category: ResourceType =
      rawCategory === "image" || rawCategory === "video" || rawCategory === "file"
        ? rawCategory
        : detectResourceCategory(file.type, file.name);

    const rawName = String(formData.get("name") || "").trim();
    const fallbackName = file.name.replace(/\.[^.]+$/, "").trim() || file.name || "Ресурс";
    const name = rawName.length >= 2 ? rawName : fallbackName.length >= 2 ? fallbackName : "Ресурс";

    const rawDesc = String(formData.get("description") || "").trim();
    const rawWidth = formData.get("display_width_pct");
    const displayWidthPct =
      rawWidth !== null && rawWidth !== "" ? Number(rawWidth) : 100;

    const uploaded = await uploadToSupabaseStorage({
      file,
      category,
      taskId,
    });

    const created = await createResourceWithFile({
      task_id: taskId,
      name,
      resource_type: category,
      description: rawDesc || null,
      display_width_pct: Number.isFinite(displayWidthPct) ? displayWidthPct : 100,
      file_name: uploaded.fileName,
      file_url: uploaded.publicUrl,
      file_size_kb: uploaded.fileSizeKb,
      mime_type: uploaded.mimeType,
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при качване на файла" },
      { status: 400 }
    );
  }
}
