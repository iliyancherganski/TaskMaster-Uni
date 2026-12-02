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
  Flag,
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
  selectedPriority: string;
  onPriorityChange: (p: string) => void;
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
  selectedPriority,
  onPriorityChange,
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
    selectedPriority !== "all";

  return (
    <div className="shrink-0 flex flex-col gap-2 py-2.5 border-b border-border bg-background/50">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
          {/* View Toggle: Kanban vs Folder Tree */}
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

          {/* Search */}
          <div className="relative w-full max-w-[220px]">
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

          {/* Assignee */}
          <div className="w-40">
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

          {/* Tag */}
          <div className="w-36">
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

          {/* Priority */}
          <div className="w-36">
            <Select value={selectedPriority} onValueChange={onPriorityChange}>
              <SelectTrigger className="h-9 text-xs">
                <div className="flex items-center gap-1.5 truncate">
                  <Flag className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  <SelectValue placeholder="Приоритет" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Всички приоритети</SelectItem>
                <SelectItem value="critical">Критичен</SelectItem>
                <SelectItem value="high">Висок</SelectItem>
                <SelectItem value="medium">Среден</SelectItem>
                <SelectItem value="low">Нисък</SelectItem>
              </SelectContent>
            </Select>
          </div>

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

        {/* Right: Metrics & New Task */}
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
