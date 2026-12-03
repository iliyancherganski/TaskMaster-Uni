"use client";

import React from "react";
import {
  Search,
  X,
  User as UserIcon,
  Tag as TagIcon,
  LayoutGrid,
  FolderTree,
  Plus,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tag, User } from "@/types/database.types";

interface KanbanFilterBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedAssigneeId: string;
  onAssigneeChange: (id: string) => void;
  selectedTagId: string;
  onTagChange: (id: string) => void;
  includeArchived: boolean;
  onIncludeArchivedChange: (val: boolean) => void;
  tags: Tag[];
  users: User[];
  totalTasks: number;
  completedTasks: number;
  onResetFilters: () => void;
  onNewTask: () => void;
  viewMode: "kanban" | "folder";
  onViewModeChange: (mode: "kanban" | "folder") => void;
}

export function KanbanFilterBar({
  searchQuery,
  onSearchChange,
  selectedAssigneeId,
  onAssigneeChange,
  selectedTagId,
  onTagChange,
  includeArchived,
  onIncludeArchivedChange,
  tags,
  users,
  totalTasks,
  completedTasks,
  onResetFilters,
  onNewTask,
  viewMode,
  onViewModeChange,
}: KanbanFilterBarProps) {
  const hasActiveFilters =
    Boolean(searchQuery) ||
    selectedAssigneeId !== "all" ||
    selectedTagId !== "all" ||
    includeArchived;

  return (
    <div className="shrink-0 flex flex-col gap-2 py-2.5 border-b border-border bg-background/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          <div className="flex items-center rounded-lg border p-0.5 bg-muted/40 border-border">
            <button
              type="button"
              onClick={() => onViewModeChange("kanban")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-primary" />
              <span>Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("folder")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === "folder"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FolderTree className="h-3.5 w-3.5 text-amber-500" />
              <span>Йерархия</span>
            </button>
          </div>

          <div className="relative w-full max-w-[240px]">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Търси задачи..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="w-44">
            <Select value={selectedAssigneeId} onValueChange={onAssigneeChange}>
              <SelectTrigger className="h-9 text-xs">
                <div className="flex items-center gap-1.5 truncate">
                  <UserIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <SelectValue placeholder="Отговорник" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Всички потребители</SelectItem>
                {users.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select value={selectedTagId} onValueChange={onTagChange}>
              <SelectTrigger className="h-9 text-xs">
                <div className="flex items-center gap-1.5 truncate">
                  <TagIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <SelectValue placeholder="Таг" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Всички тагове</SelectItem>
                {tags.map((t) => (
                  <SelectItem key={t.id} value={String(t.id)}>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: t.color }}
                      />
                      <span>{t.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <label className="flex items-center gap-1.5 h-9 px-2.5 rounded-md border border-border bg-background text-xs font-medium text-foreground cursor-pointer select-none hover:bg-muted/40 transition-colors">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => onIncludeArchivedChange(e.target.checked)}
              className="rounded border-border accent-amber-500 cursor-pointer"
            />
            <span>Архивирани</span>
          </label>

          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5 mr-1" /> Изчисти
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2.5 text-xs text-muted-foreground">
            <div>
              <span className="font-semibold text-foreground">{totalTasks}</span> задачи
            </div>
            <span>•</span>
            <div>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                {completedTasks}
              </span>{" "}
              завършени
            </div>
          </div>

          <Button
            onClick={onNewTask}
            size="sm"
            className="shadow-sm gap-1.5 h-8 px-3 text-xs font-semibold cursor-pointer shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Нова задача</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
