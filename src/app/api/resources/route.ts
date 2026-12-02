import { NextRequest, NextResponse } from "next/server";
import { createResourceWithFile } from "@/lib/db/queries";
import { ResourceType } from "@/types/database.types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const created = await createResourceWithFile({
      task_id: Number(body.task_id),
      name: String(body.name || ""),
      resource_type: (body.resource_type || "document") as ResourceType,
      description: body.description ?? null,
      file_name: String(body.file_name || body.name || "attachment"),
      file_url: String(body.file_url || ""),
      file_size_kb: body.file_size_kb !== undefined ? Number(body.file_size_kb) : 0,
      mime_type: body.mime_type || "application/octet-stream",
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Грешка при добавяне на ресурс/файл" },
      { status: 400 }
    );
  }
}
