// ============================================================================
// TaskMaster-Uni — Директен REST клиент за Supabase Storage (без SDK/ORM)
// Качва файлове по категории (images/, videos/, files/) в публичен bucket.
// ============================================================================

import { ResourceType } from "@/types/database.types";

const FOLDER_BY_CATEGORY: Record<ResourceType, string> = {
  image: "images",
  video: "videos",
  file: "files",
  link: "links",
};

function getStorageConfig() {
  const rawUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  let supabaseUrl = rawUrl.replace(/\/+$/, "");
  if (rawUrl) {
    try {
      supabaseUrl = new URL(rawUrl).origin;
    } catch {
      supabaseUrl = rawUrl.replace(/\/+$/, "");
    }
  }
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const bucket = (process.env.SUPABASE_STORAGE_BUCKET || "task-resources")
    .trim()
    .replace(/^\/+|\/+$/g, "");

  return { supabaseUrl, serviceKey, bucket };
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.length > 0 ? cleaned.slice(0, 120) : "attachment";
}

export function detectResourceCategory(mimeType: string, fileName: string): ResourceType {
  const mime = (mimeType || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";

  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif"].includes(ext)) return "image";
  if (["mp4", "webm", "mov", "ogg", "mkv", "avi"].includes(ext)) return "video";
  return "file";
}

export async function uploadToSupabaseStorage(params: {
  file: File;
  category: ResourceType;
  taskId: number;
}): Promise<{
  publicUrl: string;
  objectPath: string;
  fileName: string;
  fileSizeKb: number;
  mimeType: string;
}> {
  const { supabaseUrl, serviceKey, bucket } = getStorageConfig();

  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "Supabase Storage не е конфигуриран. Добавете SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env.local и рестартирайте сървъра."
    );
  }

  const folder = FOLDER_BY_CATEGORY[params.category] || "files";
  const safeName = sanitizeFileName(params.file.name);
  const uniquePrefix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const objectPath = `${folder}/task-${params.taskId}/${uniquePrefix}-${safeName}`;

  const buffer = Buffer.from(await params.file.arrayBuffer());
  const mimeType = params.file.type || "application/octet-stream";

  const uploadUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      "Content-Type": mimeType,
      "x-upsert": "true",
    },
    body: buffer,
  });

  if (!res.ok) {
    let details = "";
    try {
      const errJson = await res.json();
      details = errJson?.message || errJson?.error || "";
    } catch {
      details = await res.text();
    }
    throw new Error(
      `Грешка при качване в Supabase Storage (${res.status}): ${
        details || `проверете дали bucket "${bucket}" съществува и е Public.`
      }`
    );
  }

  const publicUrl = `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(
    bucket
  )}/${objectPath.split("/").map(encodeURIComponent).join("/")}`;

  return {
    publicUrl,
    objectPath,
    fileName: params.file.name || safeName,
    fileSizeKb: Math.max(1, Math.round(params.file.size / 1024)),
    mimeType,
  };
}

export async function uploadAvatarToSupabaseStorage(params: {
  file: File;
  userId: number;
}): Promise<{ publicUrl: string }> {
  const { supabaseUrl, serviceKey, bucket } = getStorageConfig();

  if (!supabaseUrl || !serviceKey) {
    throw new Error(
      "Supabase Storage не е конфигуриран. Добавете SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env.local и рестартирайте сървъра."
    );
  }

  const mimeType = (params.file.type || "").toLowerCase();
  if (!mimeType.startsWith("image/")) {
    throw new Error("Профилната снимка трябва да е изображение (PNG, JPG, WebP, GIF).");
  }
  if (params.file.size > 5 * 1024 * 1024) {
    throw new Error("Максималният размер на профилната снимка е 5 MB.");
  }

  const safeName = sanitizeFileName(params.file.name);
  const uniquePrefix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const objectPath = `avatars/user-${params.userId}/${uniquePrefix}-${safeName}`;
  const buffer = Buffer.from(await params.file.arrayBuffer());

  const uploadUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${objectPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serviceKey}`,
      apikey: serviceKey,
      "Content-Type": mimeType,
      "x-upsert": "true",
    },
    body: buffer,
  });

  if (!res.ok) {
    let details = "";
    try {
      const errJson = await res.json();
      details = errJson?.message || errJson?.error || "";
    } catch {
      details = await res.text();
    }
    throw new Error(
      `Грешка при качване на профилна снимка (${res.status}): ${details || bucket}`
    );
  }

  const publicUrl = `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(
    bucket
  )}/${objectPath.split("/").map(encodeURIComponent).join("/")}`;

  return { publicUrl };
}

export async function deleteFromSupabaseStorage(fileUrl: string): Promise<void> {
  const { supabaseUrl, serviceKey, bucket } = getStorageConfig();
  if (!supabaseUrl || !serviceKey) return;

  const publicPrefix = `${supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/`;
  if (!fileUrl.startsWith(publicPrefix)) return;

  const encodedPath = fileUrl.slice(publicPrefix.length);
  const deleteUrl = `${supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;

  try {
    await fetch(deleteUrl, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
      },
    });
  } catch {
    // Best-effort cleanup in storage
  }
}
