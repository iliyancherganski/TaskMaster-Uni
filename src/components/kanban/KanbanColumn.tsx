"use client";

import React from "react";
import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Status, TaskWithDetails } from "@/types/database.types";
import { KanbanCard } from "./KanbanCard";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface KanbanColumnProps {
  status: Status;
  tasks: TaskWithDetails[];
  allStatuses: Status[];
  onAddTask: (statusId: number) => void;
  onAddSubtask: (parentTask: TaskWithDetails) => void;
  onEditTask: (task: TaskWithDetails) => void;
  onArchiveTask: (taskId: number) => void;
  onDeleteTask: (taskId: number) => void;
  onEditColumn: (status: Status) => void;
  onDeleteColumn: (statusId: number) => void;
  onOpenSubtask: (subtask: TaskWithDetails) => void;
  onSelectUser?: (userId: number) => void;
}

export function KanbanColumn({
  status,
  tasks,
  allStatuses,
  onAddTask,
  onAddSubtask,
  onEditTask,
  onArchiveTask,
  onDeleteTask,
  onEditColumn,
  onDeleteColumn,
  onOpenSubtask,
  onSelectUser,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col-${status.id}`,
    data: { type: "Column", status },
  });

  const taskIds = tasks.map((t) => `task-${t.id}`);

  return (
    <div
      ref={setNodeRef}
      style={{
        backgroundColor: isOver ? `${status.color}25` : `${status.color}14`,
        borderColor: isOver ? `${status.color}70` : `${status.color}35`,
      }}
      className={`flex flex-col w-80 shrink-0 rounded-2xl border transition-all duration-200 ${
        isOver ? "ring-2 shadow-md" : "shadow-xs"
      }`}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between p-3.5 border-b"
        style={{ borderBottomColor: `${status.color}25` }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="h-3 w-3 rounded-full shadow-sm shrink-0"
            style={{ backgroundColor: status.color }}
          />
          <h3 className="font-semibold text-sm tracking-tight text-foreground truncate">
            {status.name}
          </h3>
          <span
            className="flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-xs font-bold shrink-0 border"
            style={{
              backgroundColor: `${status.color}18`,
              borderColor: `${status.color}40`,
              color: status.color,
            }}
          >
            {tasks.length}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground"
            onClick={() => onAddTask(status.id)}
            title={`Добави задача в ${status.name}`}
          >
            <Plus className="h-4 w-4" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44 text-xs">
              <DropdownMenuItem onClick={() => onEditColumn(status)} className="cursor-pointer gap-2">
                <Pencil className="h-3.5 w-3.5" />
                <span>Редакция на статус</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onDeleteColumn(status.id)}
                className="cursor-pointer text-destructive focus:text-destructive gap-2"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Изтрий статус</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {status.description && (
        <div className="px-3.5 pt-2 text-[11px] text-muted-foreground truncate">
          {status.description}
        </div>
      )}

      {/* Cards */}
      <div className="flex-1 p-2.5 space-y-2.5 overflow-y-auto min-h-[420px]">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <KanbanCard
              key={task.id}
              task={task}
              status={status}
              allStatuses={allStatuses}
              onEdit={onEditTask}
              onAddSubtask={onAddSubtask}
              onArchive={onArchiveTask}
              onDelete={onDeleteTask}
              onOpenSubtask={onOpenSubtask}
              onSelectUser={onSelectUser}
            />
          ))}
        </SortableContext>

        {tasks.length === 0 && (
          <div className="flex h-32 flex-col items-center justify-center rounded-xl border border-dashed border-border/80 p-4 text-center">
            <p className="text-xs text-muted-foreground">Няма задачи в тази колона</p>
            <Button
              variant="ghost"
              size="sm"
              className="mt-2 text-xs text-primary"
              onClick={() => onAddTask(status.id)}
            >
              <Plus className="h-3.5 w-3.5 mr-1" /> Добави задача
            </Button>
          </div>
        )}
      </div>

      <div className="p-2 border-t border-border/40">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-xs font-medium text-muted-foreground hover:text-foreground"
          onClick={() => onAddTask(status.id)}
        >
          <Plus className="h-3.5 w-3.5 mr-1.5" />
          Нова задача
        </Button>
      </div>
    </div>
  );
}
