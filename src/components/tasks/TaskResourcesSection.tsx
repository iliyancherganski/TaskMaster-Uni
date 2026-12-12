"use client";

import React, { useRef, useState } from "react";
import {
  Paperclip,
  Plus,
  Image as ImageIcon,
  Video,
  FileText,
  Link2,
  UploadCloud,
  Trash2,
  Maximize2,
  ExternalLink,
  Loader2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResourceAlign, ResourceType, ResourceWithFiles } from "@/types/database.types";
import { api } from "@/lib/api-client";

interface TaskResourcesSectionProps {
  taskId: number;
  resources: ResourceWithFiles[];
  canEdit: boolean;
  isUploadingExternal?: boolean;
  onResourcesChange: React.Dispatch<React.SetStateAction<ResourceWithFiles[]>>;
  onUploadFiles: (
    files: File[],
    options?: { category?: ResourceType; name?: string; description?: string }
  ) => Promise<void>;
  onRefresh: () => Promise<void>;
  onError: (msg: string | null) => void;
}

const CATEGORIES: {
  id: ResourceType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accept?: string;
}[] = [
  { id: "image", label: "Снимки", icon: ImageIcon, accept: "image/*" },
  { id: "video", label: "Видеа", icon: Video, accept: "video/*" },
  { id: "file", label: "Файлове", icon: FileText },
  { id: "link", label: "Линкове", icon: Link2 },
];

const WIDTH_PRESETS = [50, 75, 100];

function formatSize(kb: number): string {
  if (!kb || kb <= 0) return "";
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${kb} KB`;
}

export function TaskResourcesSection({
  taskId,
  resources,
  canEdit,
  isUploadingExternal = false,
  onResourcesChange,
  onUploadFiles,
  onRefresh,
  onError,
}: TaskResourcesSectionProps) {
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [addCategory, setAddCategory] = useState<ResourceType>("image");
  const [filterCategory, setFilterCategory] = useState<"all" | ResourceType>("all");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [isAddingLink, setIsAddingLink] = useState(false);
  const [isLocalDragging, setIsLocalDragging] = useState(false);
  const [widthDrafts, setWidthDrafts] = useState<Record<number, string>>({});
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFilePick = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    await onUploadFiles(files, {
      category: addCategory === "link" ? undefined : addCategory,
      name: title.trim() || undefined,
      description: description.trim() || undefined,
    });
    setTitle("");
    setDescription("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleAddLink = async () => {
    if (!linkUrl.trim()) {
      onError("Въведете валиден URL (напр. https://...).");
      return;
    }
    setIsAddingLink(true);
    onError(null);
    try {
      const created = await api.createResource({
        task_id: taskId,
        name: title.trim() || undefined,
        resource_type: "link",
        description: description.trim() || null,
        file_url: linkUrl.trim(),
        mime_type: "text/uri-list",
      });
      onResourcesChange((prev) => [created, ...prev]);
      setTitle("");
      setDescription("");
      setLinkUrl("");
      setShowAddPanel(false);
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Грешка при добавяне на линк");
    } finally {
      setIsAddingLink(false);
    }
  };

  const handleDeleteResource = async (resourceId: number) => {
    onError(null);
    try {
      await api.deleteResource(resourceId);
      onResourcesChange((prev) => prev.filter((r) => r.id !== resourceId));
      await onRefresh();
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Грешка при изтриване на ресурс");
    }
  };

  const handleSaveWidth = async (resourceId: number, rawValue: number) => {
    const clamped = Math.min(100, Math.max(0, Math.round(rawValue)));
    onResourcesChange((prev) =>
      prev.map((r) => (r.id === resourceId ? { ...r, display_width_pct: clamped } : r))
    );
    setWidthDrafts((prev) => {
      const next = { ...prev };
      delete next[resourceId];
      return next;
    });

    try {
      await api.updateResource(resourceId, { display_width_pct: clamped });
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Грешка при запис на ширината");
    }
  };

  const handleCycleAlign = async (resourceId: number, currentAlign?: ResourceAlign) => {
    const order: ResourceAlign[] = ["left", "center", "right"];
    const idx = order.indexOf(currentAlign || "left");
    const nextAlign = order[(idx + 1) % order.length];

    onResourcesChange((prev) =>
      prev.map((r) => (r.id === resourceId ? { ...r, display_align: nextAlign } : r))
    );

    try {
      await api.updateResource(resourceId, { display_align: nextAlign });
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : "Грешка при запис на позицията");
    }
  };

  const getAlignClass = (align?: ResourceAlign) =>
    align === "center" ? "items-center" : align === "right" ? "items-end" : "items-start";

  const getAlignLabel = (align?: ResourceAlign) =>
    align === "center" ? "Център" : align === "right" ? "Дясно" : "Ляво";

  const renderAlignIcon = (align?: ResourceAlign) =>
    align === "center" ? (
      <AlignCenter className="h-3.5 w-3.5" />
    ) : align === "right" ? (
      <AlignRight className="h-3.5 w-3.5" />
    ) : (
      <AlignLeft className="h-3.5 w-3.5" />
    );

  const visibleResources =
    filterCategory === "all"
      ? resources
      : resources.filter((r) => r.resource_type === filterCategory);

  const activeCategoryMeta = CATEGORIES.find((c) => c.id === addCategory) || CATEGORIES[0];

  return (
    <div className="rounded-xl border p-4 space-y-3 bg-muted/20">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Label className="text-xs font-semibold flex items-center gap-1.5">
            <Paperclip className="h-3.5 w-3.5 text-primary" />
            Ресурси и файлове ({resources.length})
          </Label>

          {resources.length > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFilterCategory("all")}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors cursor-pointer ${
                  filterCategory === "all"
                    ? "bg-primary text-primary-foreground"
                    : "bg-background border text-muted-foreground hover:text-foreground"
                }`}
              >
                Всички
              </button>
              {CATEGORIES.map((cat) => {
                const count = resources.filter((r) => r.resource_type === cat.id).length;
                if (count === 0) return null;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilterCategory(cat.id)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors cursor-pointer ${
                      filterCategory === cat.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-background border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {canEdit && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2.5 text-[11px] gap-1 text-primary border-primary/40 hover:bg-primary/10"
            onClick={() => setShowAddPanel((prev) => !prev)}
          >
            <Plus className="h-3.5 w-3.5" />
            {showAddPanel ? "Скрий" : "Добави ресурс"}
          </Button>
        )}
      </div>

      {/* Add Resource Panel (Categories + Optional Title/Description + Upload / Link) */}
      {showAddPanel && canEdit && (
        <div className="rounded-xl border bg-background p-3.5 space-y-3">
          {/* Category Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = addCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setAddCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                    active
                      ? "bg-primary text-primary-foreground border-primary shadow-2xs"
                      : "bg-muted/30 text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Optional Title & Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              placeholder="Заглавие (по избор)..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-8 text-xs"
            />
            <Input
              placeholder="Описание (по избор)..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-8 text-xs"
            />
          </div>

          {addCategory === "link" ? (
            <div className="flex items-center gap-2">
              <Input
                placeholder="https://example.com/..."
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="h-8 text-xs flex-1"
              />
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs shrink-0"
                disabled={isAddingLink}
                onClick={handleAddLink}
              >
                {isAddingLink && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}
                Запази линк
              </Button>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsLocalDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsLocalDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsLocalDragging(false);
                void handleFilePick(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors cursor-pointer ${
                isLocalDragging
                  ? "border-primary bg-primary/10"
                  : "border-border hover:border-primary/50 hover:bg-muted/30"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={activeCategoryMeta.accept}
                className="hidden"
                onChange={(e) => void handleFilePick(e.target.files)}
              />
              <div className="flex flex-col items-center gap-1 text-muted-foreground">
                {isUploadingExternal ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin text-primary" />
                    <span className="text-xs font-medium text-foreground">
                      Качване в Supabase Storage...
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-5 w-5 text-primary" />
                    <span className="text-xs font-medium text-foreground">
                      Провлачете файл тук или кликнете за избор ({activeCategoryMeta.label.toLowerCase()})
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      Можете да провлачите файлове и директно върху прозореца на задачата
                    </span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {isUploadingExternal && !showAddPanel && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Качване на файла в Supabase Storage...</span>
        </div>
      )}

      {/* Resources Display */}
      {visibleResources.length > 0 ? (
        <div className="space-y-4">
          {visibleResources.map((r) => {
            const primaryFile = r.files[0];
            const widthPct = r.display_width_pct ?? 100;
            const draftVal = widthDrafts[r.id] ?? String(widthPct);

            // 1. IMAGE PREVIEW WITH FLOATING RESIZE & ALIGN TOOLBAR
            if (r.resource_type === "image" && primaryFile) {
              const align = r.display_align || "left";
              return (
                <div key={r.id} className={`flex flex-col ${getAlignClass(align)} space-y-1.5`}>
                  <div
                    style={{ width: `${Math.max(10, widthPct)}%` }}
                    className="relative group/media max-w-full transition-all duration-150"
                  >
                    <img
                      src={primaryFile.file_url}
                      alt={r.name}
                      className="w-full rounded-xl border border-border/80 bg-background object-contain shadow-xs"
                    />

                    {/* Floating top-right glass toolbar (ширина + подравняване + увеличение + изтриване) */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-md px-2 py-1 opacity-95 group-hover/media:opacity-100 transition-opacity">
                      {canEdit && (
                        <>
                          <div className="flex items-center gap-0.5">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={draftVal}
                              onChange={(e) =>
                                setWidthDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                              }
                              onBlur={() => {
                                const parsed = Number(draftVal);
                                if (Number.isFinite(parsed)) void handleSaveWidth(r.id, parsed);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  const parsed = Number(draftVal);
                                  if (Number.isFinite(parsed)) void handleSaveWidth(r.id, parsed);
                                }
                              }}
                              className="w-11 h-6 rounded border border-slate-200 bg-white px-1 text-center text-[11px] font-semibold text-slate-800 focus:outline-none focus:ring-1 focus:ring-primary"
                              title="Ширина в проценти (0-100%)"
                            />
                            <span className="text-[11px] text-slate-500 font-medium pr-1">%</span>
                          </div>

                          {WIDTH_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => void handleSaveWidth(r.id, preset)}
                              className={`h-6 px-1.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                widthPct === preset
                                  ? "bg-primary text-primary-foreground shadow-2xs"
                                  : "text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              {preset}%
                            </button>
                          ))}

                          <span className="h-4 w-px bg-slate-200 mx-0.5" />

                          <button
                            type="button"
                            onClick={() => void handleCycleAlign(r.id, align)}
                            className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-primary cursor-pointer"
                            title={`Подравняване: ${getAlignLabel(align)} (кликни за смяна)`}
                          >
                            {renderAlignIcon(align)}
                          </button>

                          <span className="h-4 w-px bg-slate-200 mx-0.5" />
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setLightboxImage({ url: primaryFile.file_url, title: r.name })
                        }
                        className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                        title="Увеличи снимката"
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                      </button>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteResource(r.id)}
                          className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-500 hover:bg-red-50 hover:text-destructive cursor-pointer"
                          title="Изтрий снимката"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Optional Title & Description */}
                  <div
                    style={{ width: `${Math.max(10, widthPct)}%` }}
                    className="flex items-center justify-between gap-2 px-1 text-xs max-w-full"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-foreground">{r.name}</span>
                      {r.description && (
                        <p className="text-[11px] text-muted-foreground">{r.description}</p>
                      )}
                    </div>
                    {primaryFile.file_size_kb > 0 && (
                      <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                        {formatSize(primaryFile.file_size_kb)}
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            // 2. VIDEO PLAYER WITH RESIZE & ALIGN TOOLBAR
            if (r.resource_type === "video" && primaryFile) {
              const align = r.display_align || "left";
              return (
                <div key={r.id} className={`flex flex-col ${getAlignClass(align)} space-y-1.5`}>
                  <div
                    style={{ width: `${Math.max(20, widthPct)}%` }}
                    className="relative group/media max-w-full transition-all duration-150"
                  >
                    <video
                      src={primaryFile.file_url}
                      controls
                      className="w-full rounded-xl border border-border/80 bg-black shadow-xs"
                    />
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-lg bg-white/90 backdrop-blur-md border border-slate-200/90 shadow-md px-2 py-1">
                      {canEdit && (
                        <>
                          {WIDTH_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => void handleSaveWidth(r.id, preset)}
                              className={`h-6 px-1.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                widthPct === preset
                                  ? "bg-primary text-primary-foreground"
                                  : "text-slate-600 hover:bg-slate-100"
                              }`}
                            >
                              {preset}%
                            </button>
                          ))}
                          <span className="h-4 w-px bg-slate-200 mx-0.5" />
                          <button
                            type="button"
                            onClick={() => void handleCycleAlign(r.id, align)}
                            className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 hover:text-primary cursor-pointer"
                            title={`Подравняване: ${getAlignLabel(align)} (кликни за смяна)`}
                          >
                            {renderAlignIcon(align)}
                          </button>
                          <span className="h-4 w-px bg-slate-200 mx-0.5" />
                        </>
                      )}
                      <a
                        href={primaryFile.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-600 hover:bg-slate-100"
                        title="Отвори в нов раздел"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteResource(r.id)}
                          className="h-6 w-6 inline-flex items-center justify-center rounded text-slate-500 hover:bg-red-50 hover:text-destructive cursor-pointer"
                          title="Изтрий видеото"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    style={{ width: `${Math.max(20, widthPct)}%` }}
                    className="px-1 text-xs max-w-full"
                  >
                    <span className="font-semibold text-foreground">{r.name}</span>
                    {r.description && (
                      <p className="text-[11px] text-muted-foreground">{r.description}</p>
                    )}
                  </div>
                </div>
              );
            }

            // 3. FILE / LINK CARDS
            const isLink = r.resource_type === "link";
            const Icon = isLink ? Link2 : FileText;
            return (
              <div
                key={r.id}
                className="p-2.5 rounded-xl bg-background border border-border/80 flex items-start justify-between gap-3 text-xs"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div
                    className={`h-8 w-8 rounded-lg shrink-0 flex items-center justify-center ${
                      isLink
                        ? "bg-blue-500/10 text-blue-600"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-semibold text-foreground truncate">{r.name}</div>
                    {r.description && (
                      <p className="text-[11px] text-muted-foreground">{r.description}</p>
                    )}
                    <div className="space-y-0.5 pt-0.5">
                      {r.files.map((f) => (
                        <a
                          key={f.id}
                          href={f.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-[11px] text-primary hover:underline max-w-full"
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span className="truncate">{isLink ? f.file_url : f.file_name}</span>
                          {f.file_size_kb > 0 && (
                            <span className="font-mono text-[10px] text-muted-foreground shrink-0">
                              ({formatSize(f.file_size_kb)})
                            </span>
                          )}
                        </a>
                      ))}
                    </div>
                  </div>
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleDeleteResource(r.id)}
                    className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer shrink-0"
                    title="Изтрий ресурс"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground py-1">
          Няма прикачени ресурси. {canEdit && "Провлачете файл директно в прозореца или натиснете „Добави ресурс“."}
        </p>
      )}

      {/* Lightbox Fullscreen Image Preview */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex items-center justify-center p-6"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-[92vw] max-h-[90vh] flex flex-col items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-3 -right-3 h-8 w-8 rounded-full bg-white text-slate-800 shadow-lg flex items-center justify-center hover:bg-slate-100 cursor-pointer"
              title="Затвори"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="max-w-full max-h-[82vh] rounded-xl shadow-2xl object-contain bg-white"
            />
            <span className="text-xs text-white/90 font-medium">{lightboxImage.title}</span>
          </div>
        </div>
      )}
    </div>
  );
}
