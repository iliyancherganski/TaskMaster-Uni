"use client";

import React, { useState } from "react";
import {
  Folder,
  FolderOpen,
  ChevronRight,
  ChevronDown,
  Plus,
  ExternalLink,
  Trash2,
} from "lucide-react";
import { TaskWithDetails, Status } from "@/types/database.types";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials } from "@/lib/utils";
import { formatDeadlineDate } from "@/lib/date-utils";

interface FolderExplorerViewProps {
  tasks: TaskWithDetails[];
  statuses: Status[];
  onOpenTask: (task: TaskWithDetails) => void;
  onAddTask: (statusId?: number, parentTaskId?: number) => void;
  onDeleteTask: (taskId: number) => void;
}

function TreeNode({
  task,
  depth = 0,
  statuses,
  onOpenTask,
  onAddSubtask,
  onDeleteTask,
}: {
  task: TaskWithDetails;
  depth?: number;
  statuses: Status[];
  onOpenTask: (task: TaskWithDetails) => void;
  onAddSubtask: (parentTaskId: number) => void;
  onDeleteTask: (taskId: number) => void;
}) {
  const [isOpen, setIsOpen] = useState(true);
  const hasSubtasks = task.subtasks && task.subtasks.length > 0;
  const currentStatus = statuses.find((s) => s.id === task.status_id);
  const pathString = task.breadcrumbs
    ? task.breadcrumbs.map((b) => b.title).join(" / ")
    : task.title;

  return (
    <div className="select-none">
      <div
        className={`group flex items-center justify-between py-2.5 px-3 rounded-xl transition-all border ${
          task.is_archived
            ? "bg-amber-50 hover:bg-amber-100/70 border-amber-300/90"
            : "bg-card hover:bg-muted/60 border-border/80"
        } ${depth > 0 ? "ml-6" : ""}`}
        style={{ paddingLeft: `${depth * 1.25 + 0.75}rem` }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {hasSubtasks ? (
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              className="p-0.5 rounded text-muted-foreground hover:text-foreground shrink-0"
            >
              {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
          ) : (
            <div className="w-5 shrink-0" />
          )}

          <div className="min-w-0 cursor-pointer flex-1" onClick={() => onOpenTask(task)}>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-muted-foreground">#{task.id}</span>
              <span className="font-semibold text-sm text-foreground hover:text-primary truncate">
                {task.title}
              </span>
              {hasSubtasks && (
                <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded text-muted-foreground">
                  {task.subtasks.length} подзадачи
                </span>
              )}
            </div>
            <div className="text-[11px] text-muted-foreground/70 font-mono truncate max-w-lg">
              {pathString}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 ml-4">
          {currentStatus && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold border"
              style={{
                backgroundColor: `${currentStatus.color}15`,
                borderColor: `${currentStatus.color}40`,
                color: currentStatus.color,
              }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: currentStatus.color }} />
              {currentStatus.name}
            </span>
          )}

          <span className="hidden md:inline-flex items-center text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            €{Number(task.budget_eur ?? 0).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}
          </span>

          {task.due_date && (
            <span className="hidden sm:inline-flex text-[10px] px-1.5 py-0.5 rounded border bg-muted text-muted-foreground">
              {formatDeadlineDate(task.due_date)}
            </span>
          )}

          {task.assignments && task.assignments.length > 0 && (
            <div className="hidden sm:flex items-center -space-x-1.5">
              {task.assignments.map((a) => (
                <Avatar key={a.user_id} className="h-6 w-6 ring-1 ring-background" title={a.user_full_name}>
                  {a.user_avatar_url && <AvatarImage src={a.user_avatar_url} />}
                  <AvatarFallback className="text-[8px] font-semibold bg-slate-200 text-slate-700">{getInitials(a.user_full_name || "U")}</AvatarFallback>
                </Avatar>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" className="h-7 text-xs px-2 gap-1 text-primary" onClick={() => onOpenTask(task)}>
              <ExternalLink className="h-3 w-3" />
              <span>Отвори</span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={() => onAddSubtask(task.id)}
              title="Добави подзадача"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={() => onDeleteTask(task.id)}
              title="Изтрий задача"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {hasSubtasks && isOpen && (
        <div className="relative border-l border-border/50 ml-4 pl-1 space-y-1 mt-1">
          {task.subtasks.map((child) => (
            <TreeNode
              key={child.id}
              task={child}
              depth={depth + 1}
              statuses={statuses}
              onOpenTask={onOpenTask}
              onAddSubtask={onAddSubtask}
              onDeleteTask={onDeleteTask}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FolderExplorerView({
  tasks,
  statuses,
  onOpenTask,
  onAddTask,
  onDeleteTask,
}: FolderExplorerViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
            <FolderOpen className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Йерархия на задачите и подзадачите
            </h3>
            <p className="text-xs text-muted-foreground">
              Дървовиден преглед на задачите и техните подзадачи.
            </p>
          </div>
        </div>

        <Button onClick={() => onAddTask()} size="sm" className="gap-1.5 h-8 text-xs">
          <Plus className="h-3.5 w-3.5" />
          <span>Нова основна задача</span>
        </Button>
      </div>

      <div className="rounded-2xl border border-border bg-muted/30 p-4 space-y-2 min-h-[420px]">
        {tasks.map((task) => (
          <TreeNode
            key={task.id}
            task={task}
            depth={0}
            statuses={statuses}
            onOpenTask={onOpenTask}
            onAddSubtask={(parentId) => onAddTask(undefined, parentId)}
            onDeleteTask={onDeleteTask}
          />
        ))}

        {tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
            <Folder className="h-10 w-10 text-muted-foreground/30 mb-2" />
            <p className="text-sm font-medium">Няма намерени задачи</p>
          </div>
        )}
      </div>
    </div>
  );
}
