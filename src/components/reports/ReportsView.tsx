"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Project,
  ReportResponse,
  Status,
  Tag,
  User,
} from "@/types/database.types";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BarChart3,
  Code2,
  Loader2,
  Play,
  ArrowUpDown,
  AlertCircle,
  ExternalLink,
  Calendar,
} from "lucide-react";

const COLUMN_LABELS: Record<string, string> = {
  title: "Задача",
  task_title: "Задача",
  parent_title: "Родителска задача",
  subtask_title: "Подзадача",
  project_name: "Проект",
  status_name: "Статус",
  subtask_status: "Статус",
  tag_name: "Таг",
  full_name: "Потребител",
  email: "Имейл",
  role: "Роля",
  is_active: "Статус",
  is_archived: "Архив",
  due_date: "Краен срок",
  subtask_due_date: "Краен срок",
  next_due_date: "Следващ срок",
  created_date: "Създадена на",
  start_date: "Начална дата",
  uploaded_at: "Качен на",
  days_remaining: "Срок",
  assignees: "Отговорници",
  assignee_count: "Участници",
  avg_assignees_benchmark: "Средно участници",
  subtask_count: "Подзадачи",
  subtasks_count: "Подзадачи",
  total_tasks: "Общо задачи",
  completed_tasks: "Завършени",
  active_members: "Участници",
  resources_count: "Ресурси",
  assigned_tasks_count: "Възложени задачи",
  completed_tasks_count: "Завършени",
  owner_tasks_count: "Като собственик",
  usage_count: "Брой задачи",
  projects_count: "Проекти",
  completed_count: "Завършени",
  root_tasks_count: "Родителски задачи",
  total_budget_eur: "Общ бюджет",
  avg_budget_eur: "Среден бюджет",
  file_name: "Файл",
  file_size_kb: "Размер",
  mime_type: "MIME тип",
  resource_name: "Ресурс",
  resource_type: "Тип ресурс",
};

const HIDDEN_COLUMNS = new Set([
  "task_id",
  "project_id",
  "user_id",
  "tag_id",
  "tag_color",
  "file_id",
  "file_url",
  "parent_id",
  "subtask_id",
  "mime_type",
]);

function formatBgDate(raw: unknown): string {
  if (!raw) return "—";
  const str = String(raw).slice(0, 10);
  const parts = str.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return String(raw);
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString("bg-BG", { day: "2-digit", month: "short", year: "numeric" });
}

function formatFileSize(kb: unknown): string {
  const n = Number(kb);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1024) return `${(n / 1024).toFixed(2)} MB`;
  return `${n} KB`;
}

interface ReportsViewProps {
  projects: Project[];
  statuses: Status[];
  users: User[];
  tags: Tag[];
  onOpenTaskById?: (taskId: number) => void;
}

interface ReportDef {
  id: string;
  shortTitle: string;
  badge: string;
  sortOptions: { value: string; label: string }[];
  defaultSort: string;
  defaultDir: "ASC" | "DESC";
}

const REPORTS: ReportDef[] = [
  {
    id: "range-dates",
    shortTitle: "1. Диапазон от дати",
    badge: "Изискване (c)",
    sortOptions: [
      { value: "due_date", label: "Краен срок" },
      { value: "created_at", label: "Дата на създаване" },
      { value: "project_name", label: "Проект" },
      { value: "title", label: "Заглавие" },
    ],
    defaultSort: "due_date",
    defaultDir: "ASC",
  },
  {
    id: "above-average-subquery",
    shortTitle: "2. Участници над средното",
    badge: "Изискване (b) Subquery",
    sortOptions: [
      { value: "assignee_count", label: "Брой участници" },
      { value: "subtask_count", label: "Брой подзадачи" },
      { value: "due_date", label: "Краен срок" },
      { value: "title", label: "Заглавие" },
    ],
    defaultSort: "assignee_count",
    defaultDir: "DESC",
  },
  {
    id: "project-summary-groupby",
    shortTitle: "3. Статистика по проекти",
    badge: "Изискване (d) GROUP BY",
    sortOptions: [
      { value: "total_tasks", label: "Брой задачи" },
      { value: "completed_tasks", label: "Завършени задачи" },
      { value: "active_members", label: "Участници" },
      { value: "project_name", label: "Име на проект" },
      { value: "start_date", label: "Начална дата" },
    ],
    defaultSort: "total_tasks",
    defaultDir: "DESC",
  },
  {
    id: "user-workload-groupby",
    shortTitle: "4. Натовареност по потребители",
    badge: "Изискване (d) + (a)",
    sortOptions: [
      { value: "assigned_tasks_count", label: "Брой задачи" },
      { value: "completed_tasks_count", label: "Завършени" },
      { value: "full_name", label: "Име" },
      { value: "role", label: "Роля" },
    ],
    defaultSort: "assigned_tasks_count",
    defaultDir: "DESC",
  },
  {
    id: "deadlines-and-unassigned",
    shortTitle: "5. Срокове и неразпределени",
    badge: "Изискване (b) + (c)",
    sortOptions: [
      { value: "due_date", label: "Краен срок" },
      { value: "title", label: "Заглавие" },
      { value: "project_name", label: "Проект" },
    ],
    defaultSort: "due_date",
    defaultDir: "ASC",
  },
  {
    id: "tags-analytics",
    shortTitle: "6. Аналитика по тагове",
    badge: "Изискване (d) GROUP BY",
    sortOptions: [
      { value: "usage_count", label: "Брой задачи" },
      { value: "projects_count", label: "Брой проекти" },
      { value: "tag_name", label: "Име на таг" },
    ],
    defaultSort: "usage_count",
    defaultDir: "DESC",
  },
  {
    id: "files-resources-register",
    shortTitle: "7. Регистър ресурси и файлове",
    badge: "Изискване (a) + (c)",
    sortOptions: [
      { value: "file_size_kb", label: "Размер (KB)" },
      { value: "file_name", label: "Име на файл" },
      { value: "project_name", label: "Проект" },
      { value: "uploaded_at", label: "Дата на качване" },
    ],
    defaultSort: "file_size_kb",
    defaultDir: "DESC",
  },
  {
    id: "subtasks-hierarchy",
    shortTitle: "8. Родител → Подзадачи",
    badge: "Бонус Self-JOIN",
    sortOptions: [
      { value: "parent_title", label: "Родителска задача" },
      { value: "subtask_title", label: "Подзадача" },
      { value: "subtask_due_date", label: "Краен срок" },
    ],
    defaultSort: "parent_title",
    defaultDir: "ASC",
  },
  {
    id: "tags-budget-groupby",
    shortTitle: "9. Бюджет по тагове",
    badge: "GROUP BY + SUM",
    sortOptions: [
      { value: "total_budget_eur", label: "Общ бюджет (€)" },
      { value: "avg_budget_eur", label: "Среден бюджет (€)" },
      { value: "root_tasks_count", label: "Брой родителски задачи" },
      { value: "tag_name", label: "Име на таг" },
    ],
    defaultSort: "total_budget_eur",
    defaultDir: "DESC",
  },
];

export function ReportsView({ projects, statuses, users, tags, onOpenTaskById }: ReportsViewProps) {
  const [activeId, setActiveId] = useState<string>(REPORTS[0].id);
  const [sortBy, setSortBy] = useState<string>(REPORTS[0].defaultSort);
  const [sortDir, setSortDir] = useState<"ASC" | "DESC">(REPORTS[0].defaultDir);
  const [showSql, setShowSql] = useState<boolean>(false);

  const [keyword, setKeyword] = useState("");
  const [projectId, setProjectId] = useState("all");
  const [statusId, setStatusId] = useState("all");
  const [userId, setUserId] = useState("all");
  const [tagId, setTagId] = useState("all");
  const [includeArchived, setIncludeArchived] = useState(false);

  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [minTasks, setMinTasks] = useState("0");
  const [role, setRole] = useState("all");
  const [onlyActive, setOnlyActive] = useState(true);
  const [windowDays, setWindowDays] = useState("14");
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [resourceType, setResourceType] = useState("all");
  const [minSizeKb, setMinSizeKb] = useState("0");
  const [maxSizeKb, setMaxSizeKb] = useState("5000");
  const [minBudget, setMinBudget] = useState("0");

  const [result, setResult] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeDef = REPORTS.find((r) => r.id === activeId) || REPORTS[0];

  const handleSelectReport = (def: ReportDef) => {
    setActiveId(def.id);
    setSortBy(def.defaultSort);
    setSortDir(def.defaultDir);
  };

  const executeReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query: Record<string, string | number | boolean | undefined> = {
        sortBy,
        sortDir,
      };
      if (activeId === "multi-search") {
        query.keyword = keyword;
        query.projectId = projectId;
        query.statusId = statusId;
        query.userId = userId;
        query.tagId = tagId;
        query.includeArchived = includeArchived;
      } else if (activeId === "range-dates") {
        query.dateFrom = dateFrom;
        query.dateTo = dateTo;
        query.createdFrom = createdFrom;
        query.createdTo = createdTo;
        query.projectId = projectId;
      } else if (activeId === "above-average-subquery") {
        query.projectId = projectId;
        query.statusId = statusId;
      } else if (activeId === "project-summary-groupby") {
        query.includeArchived = includeArchived;
        query.minTasks = minTasks;
      } else if (activeId === "user-workload-groupby") {
        query.role = role;
        query.minTasks = minTasks;
        query.onlyActive = onlyActive;
      } else if (activeId === "deadlines-and-unassigned") {
        query.windowDays = windowDays;
        query.projectId = projectId;
        query.onlyUnassigned = onlyUnassigned;
      } else if (activeId === "tags-analytics") {
        query.projectId = projectId;
        query.keyword = keyword;
      } else if (activeId === "files-resources-register") {
        query.resourceType = resourceType;
        query.projectId = projectId;
        query.minSizeKb = minSizeKb;
        query.maxSizeKb = maxSizeKb;
        query.keyword = keyword;
      } else if (activeId === "subtasks-hierarchy") {
        query.projectId = projectId;
        query.statusId = statusId;
      } else if (activeId === "tags-budget-groupby") {
        query.projectId = projectId;
        query.tagId = tagId;
        query.minBudget = minBudget;
      }

      const data = await api.runReport(activeId, query);
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при изпълнение на справката");
    } finally {
      setLoading(false);
    }
  }, [
    activeId, sortBy, sortDir, keyword, projectId, statusId, userId, tagId,
    includeArchived, dateFrom, dateTo, createdFrom, createdTo, minTasks, role, onlyActive,
    windowDays, onlyUnassigned, resourceType, minSizeKb, maxSizeKb, minBudget,
  ]);

  useEffect(() => {
    executeReport();
  }, [activeId, sortBy, sortDir]);

  const visibleColumns =
    result && result.rows.length > 0
      ? Object.keys(result.rows[0]).filter((c) => !HIDDEN_COLUMNS.has(c))
      : [];

  const renderCell = (col: string, row: Record<string, unknown>) => {
    const val = row[col];

    // Кликаеми задачи / подзадачи / родители
    if (col === "title" || col === "task_title") {
      const tid = Number(row.task_id);
      if (Number.isInteger(tid) && onOpenTaskById) {
        return (
          <button
            type="button"
            onClick={() => onOpenTaskById(tid)}
            className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary transition-colors text-left cursor-pointer group"
          >
            <span className="font-mono text-[10px] text-muted-foreground">#{tid}</span>
            <span className="group-hover:underline truncate max-w-[260px]">{String(val)}</span>
            <ExternalLink className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
          </button>
        );
      }
      return <span className="font-medium text-foreground">{String(val ?? "—")}</span>;
    }

    if (col === "parent_title") {
      const pid = Number(row.parent_id);
      if (Number.isInteger(pid) && onOpenTaskById) {
        return (
          <button
            type="button"
            onClick={() => onOpenTaskById(pid)}
            className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary transition-colors text-left cursor-pointer group"
          >
            <span className="font-mono text-[10px] text-muted-foreground">#{pid}</span>
            <span className="group-hover:underline truncate max-w-[240px]">{String(val)}</span>
            <ExternalLink className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
          </button>
        );
      }
    }

    if (col === "subtask_title") {
      const sid = Number(row.subtask_id);
      if (Number.isInteger(sid) && onOpenTaskById) {
        return (
          <button
            type="button"
            onClick={() => onOpenTaskById(sid)}
            className="inline-flex items-center gap-1.5 font-medium text-foreground hover:text-primary transition-colors text-left cursor-pointer group"
          >
            <span className="font-mono text-[10px] text-muted-foreground">#{sid}</span>
            <span className="group-hover:underline truncate max-w-[240px]">{String(val)}</span>
            <ExternalLink className="h-3 w-3 text-muted-foreground opacity-0 group-hover:opacity-100 shrink-0" />
          </button>
        );
      }
    }

    // Цветен бадж за статус
    if (col === "status_name" || col === "subtask_status") {
      const name = String(val ?? "");
      const statusObj = statuses.find((s) => s.name === name);
      const color = statusObj?.color || "#64748b";
      return (
        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
          style={{
            backgroundColor: `${color}15`,
            borderColor: `${color}45`,
            color,
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: color }} />
          {name || "—"}
        </span>
      );
    }

    // Цветен бадж за таг
    if (col === "tag_name") {
      const name = String(val ?? "");
      const color =
        (row.tag_color ? String(row.tag_color) : null) ||
        tags.find((t) => t.name === name)?.color ||
        "#3b82f6";
      return (
        <span
          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
          style={{
            backgroundColor: `${color}15`,
            borderColor: `${color}45`,
            color,
          }}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
          {name || "—"}
        </span>
      );
    }

    // Дати
    if (
      col === "due_date" ||
      col === "subtask_due_date" ||
      col === "next_due_date" ||
      col === "created_date" ||
      col === "start_date" ||
      col === "uploaded_at"
    ) {
      if (!val) return <span className="text-muted-foreground/60">—</span>;
      const isOverdue =
        (col === "due_date" || col === "subtask_due_date") &&
        row.days_remaining !== undefined &&
        Number(row.days_remaining) < 0;
      return (
        <span
          className={`inline-flex items-center gap-1 text-xs ${
            isOverdue ? "text-red-600 font-semibold" : "text-foreground/90"
          }`}
        >
          <Calendar className="h-3 w-3 text-muted-foreground shrink-0" />
          {formatBgDate(val)}
        </span>
      );
    }

    // Оставащи дни
    if (col === "days_remaining") {
      const days = Number(val);
      if (!Number.isFinite(days)) return "—";
      if (days < 0) {
        return (
          <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/15 text-red-600 border border-red-500/30">
            Просрочена ({Math.abs(days)} д.)
          </span>
        );
      }
      if (days === 0) {
        return (
          <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 border border-amber-500/30">
            Днес
          </span>
        );
      }
      return (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
          След {days} д.
        </span>
      );
    }

    // Бюджети (€)
    if (col === "total_budget_eur" || col === "avg_budget_eur") {
      const num = Number(val ?? 0);
      return (
        <span className="inline-flex font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
          €{num.toLocaleString("en-US", { maximumFractionDigits: 2 })}
        </span>
      );
    }

    // Файл + линк
    if (col === "file_name") {
      const url = row.file_url ? String(row.file_url) : null;
      if (url) {
        return (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <span className="truncate max-w-[220px]">{String(val)}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        );
      }
      return <span className="font-medium">{String(val ?? "—")}</span>;
    }

    // Размер на файл
    if (col === "file_size_kb") {
      return <span className="font-mono text-[11px] text-muted-foreground">{formatFileSize(val)}</span>;
    }

    // Роля / Тип ресурс
    if (col === "role" || col === "resource_type") {
      return (
        <span className="inline-flex px-2 py-0.5 rounded-md bg-muted text-[11px] font-mono text-foreground/80">
          {String(val ?? "—")}
        </span>
      );
    }

    // Булеви стойности
    if (col === "is_active") {
      return val ? (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700">
          Активен
        </span>
      ) : (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground">
          Неактивен
        </span>
      );
    }

    if (col === "is_archived") {
      return val ? (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
          Архивиран
        </span>
      ) : (
        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-700">
          Активен
        </span>
      );
    }

    if (val === null || val === undefined || val === "") {
      return <span className="text-muted-foreground/60">—</span>;
    }

    return <span>{String(val)}</span>;
  };

  return (
    <div className="flex flex-col lg:flex-row gap-5 py-4 items-start">
      <aside className="w-full lg:w-56 shrink-0 space-y-1">
        <div className="px-2 pb-1.5">
          <h2 className="text-xs font-bold flex items-center gap-1.5">
            <BarChart3 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span>Справки</span>
          </h2>
        </div>

        {REPORTS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => handleSelectReport(r)}
            className={`w-full text-left px-2.5 py-2 rounded-lg border transition-all cursor-pointer ${
              activeId === r.id
                ? "bg-primary/10 border-primary/40 text-foreground shadow-xs"
                : "bg-card border-border/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            <div className="text-[11px] font-semibold leading-snug">{r.shortTitle}</div>
          </button>
        ))}
      </aside>

      <section className="flex-1 min-w-0 w-full space-y-4">
        <div className="rounded-2xl border bg-card p-4 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold">{result?.title || activeDef.shortTitle}</h3>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={() => setShowSql((s) => !s)}
              >
                <Code2 className="h-3.5 w-3.5" />
                {showSql ? "Скрий SQL" : "Покажи SQL"}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={executeReport}
                disabled={loading}
              >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                Изпълни заявката
              </Button>
            </div>
          </div>

          {/* Dynamic Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t">
            {(activeId === "multi-search" || activeId === "tags-analytics" || activeId === "files-resources-register") && (
              <div className="space-y-1">
                <Label className="text-[11px]">Ключова дума</Label>
                <Input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Търсене (ILIKE)..."
                  className="h-8 text-xs"
                />
              </div>
            )}

            {(activeId === "multi-search" ||
              activeId === "range-dates" ||
              activeId === "above-average-subquery" ||
              activeId === "deadlines-and-unassigned" ||
              activeId === "tags-analytics" ||
              activeId === "files-resources-register" ||
              activeId === "subtasks-hierarchy" ||
              activeId === "tags-budget-groupby") && (
              <div className="space-y-1">
                <Label className="text-[11px]">Проект</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Всички проекти</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(activeId === "multi-search" ||
              activeId === "above-average-subquery" ||
              activeId === "subtasks-hierarchy") && (
              <div className="space-y-1">
                <Label className="text-[11px]">Статус</Label>
                <Select value={statusId} onValueChange={setStatusId}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Всички статуси</SelectItem>
                    {statuses.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {activeId === "multi-search" && (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Назначен потребител</Label>
                  <Select value={userId} onValueChange={setUserId}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Всички потребители</SelectItem>
                      {users.map((u) => (
                        <SelectItem key={u.id} value={String(u.id)}>{u.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Таг</Label>
                  <Select value={tagId} onValueChange={setTagId}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Всички тагове</SelectItem>
                      {tags.map((tg) => (
                        <SelectItem key={tg.id} value={String(tg.id)}>{tg.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            {activeId === "range-dates" && (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Краен срок ОТ</Label>
                  <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Краен срок ДО</Label>
                  <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Създадена ОТ</Label>
                  <Input type="date" value={createdFrom} onChange={(e) => setCreatedFrom(e.target.value)} className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Създадена ДО</Label>
                  <Input type="date" value={createdTo} onChange={(e) => setCreatedTo(e.target.value)} className="h-8 text-xs" />
                </div>
              </>
            )}

            {(activeId === "project-summary-groupby" || activeId === "user-workload-groupby") && (
              <div className="space-y-1">
                <Label className="text-[11px]">Мин. задачи (HAVING)</Label>
                <Input type="number" min={0} value={minTasks} onChange={(e) => setMinTasks(e.target.value)} className="h-8 text-xs" />
              </div>
            )}

            {activeId === "user-workload-groupby" && (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Роля</Label>
                  <Select value={role} onValueChange={setRole}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Всички роли</SelectItem>
                      <SelectItem value="admin">admin</SelectItem>
                      <SelectItem value="manager">manager</SelectItem>
                      <SelectItem value="developer">developer</SelectItem>
                      <SelectItem value="designer">designer</SelectItem>
                      <SelectItem value="qa">qa</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex items-center gap-2 text-xs pt-5 cursor-pointer">
                  <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} />
                  <span>Само активни потребители</span>
                </label>
              </>
            )}

            {activeId === "deadlines-and-unassigned" && (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Прозорец (следващи N дни)</Label>
                  <Input type="number" min={-30} max={365} value={windowDays} onChange={(e) => setWindowDays(e.target.value)} className="h-8 text-xs" />
                </div>
                <label className="flex items-center gap-2 text-xs pt-5 cursor-pointer">
                  <input type="checkbox" checked={onlyUnassigned} onChange={(e) => setOnlyUnassigned(e.target.checked)} />
                  <span>Само неразпределени (NOT EXISTS)</span>
                </label>
              </>
            )}

            {activeId === "files-resources-register" && (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Тип ресурс</Label>
                  <Select value={resourceType} onValueChange={setResourceType}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Всички типове</SelectItem>
                      <SelectItem value="document">document</SelectItem>
                      <SelectItem value="image">image</SelectItem>
                      <SelectItem value="link">link</SelectItem>
                      <SelectItem value="archive">archive</SelectItem>
                      <SelectItem value="other">other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Мин. размер (KB)</Label>
                  <Input type="number" min={0} value={minSizeKb} onChange={(e) => setMinSizeKb(e.target.value)} className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Макс. размер (KB)</Label>
                  <Input type="number" min={0} value={maxSizeKb} onChange={(e) => setMaxSizeKb(e.target.value)} className="h-8 text-xs" />
                </div>
              </>
            )}

            {activeId === "tags-budget-groupby" && (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Таг</Label>
                  <Select value={tagId} onValueChange={setTagId}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Всички тагове</SelectItem>
                      {tags.map((tg) => (
                        <SelectItem key={tg.id} value={String(tg.id)}>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: tg.color }}
                            />
                            <span>{tg.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Мин. общ бюджет (€)</Label>
                  <Input
                    type="number"
                    min={0}
                    step="100"
                    value={minBudget}
                    onChange={(e) => setMinBudget(e.target.value)}
                    className="h-8 text-xs font-mono"
                  />
                </div>
              </>
            )}

            {(activeId === "multi-search" || activeId === "project-summary-groupby") && (
              <label className="flex items-center gap-2 text-xs pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeArchived}
                  onChange={(e) => setIncludeArchived(e.target.checked)}
                />
                <span>Включи архивирани</span>
              </label>
            )}

            {/* Sort controls */}
            <div className="space-y-1">
              <Label className="text-[11px]">Сортиране по</Label>
              <div className="flex gap-1.5">
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="h-8 text-xs flex-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {activeDef.sortOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-2 text-[11px] font-mono gap-1"
                  onClick={() => setSortDir((d) => (d === "ASC" ? "DESC" : "ASC"))}
                >
                  <ArrowUpDown className="h-3 w-3" />
                  {sortDir}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {showSql && result && (
          <div className="rounded-xl border bg-slate-950 text-slate-100 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Изпълнена SQL заявка:</span>
              <span className="font-mono">Редове: {result.rowCount}</span>
            </div>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-emerald-300">
              {result.sql}
            </pre>
            <div className="text-[11px] text-slate-400 font-mono">
              Параметри: {JSON.stringify(result.params)}
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-destructive flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="rounded-2xl border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            {result && result.rows.length > 0 ? (
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 border-b text-[11px] font-semibold text-muted-foreground">
                  <tr>
                    {visibleColumns.map((col) => (
                      <th key={col} className="px-4 py-3 whitespace-nowrap">
                        {COLUMN_LABELS[col] || col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {result.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-muted/30 transition-colors">
                      {visibleColumns.map((col) => (
                        <td key={col} className="px-4 py-3 whitespace-nowrap max-w-[280px] truncate">
                          {renderCell(col, row)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="py-12 text-center text-xs text-muted-foreground">
                {loading ? "Изпълняване на SQL заявката..." : "Няма намерени записи по зададените критерии."}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
