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
} from "lucide-react";

interface ReportsViewProps {
  projects: Project[];
  statuses: Status[];
  users: User[];
  tags: Tag[];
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
    id: "multi-search",
    shortTitle: "1. Многокритериално търсене",
    badge: "Изискване (a)",
    sortOptions: [
      { value: "due_date", label: "Краен срок" },
      { value: "priority", label: "Приоритет" },
      { value: "estimated_hours", label: "Прогнозни часове" },
      { value: "title", label: "Заглавие" },
      { value: "project_name", label: "Проект" },
    ],
    defaultSort: "due_date",
    defaultDir: "ASC",
  },
  {
    id: "range-dates-hours",
    shortTitle: "2. Диапазон дати и часове",
    badge: "Изискване (c)",
    sortOptions: [
      { value: "due_date", label: "Краен срок" },
      { value: "estimated_hours", label: "Часове" },
      { value: "project_name", label: "Проект" },
      { value: "title", label: "Заглавие" },
    ],
    defaultSort: "due_date",
    defaultDir: "ASC",
  },
  {
    id: "above-average-subquery",
    shortTitle: "3. Над средната трудоемкост",
    badge: "Изискване (b) Subquery",
    sortOptions: [
      { value: "estimated_hours", label: "Прогнозни часове" },
      { value: "subtask_count", label: "Брой подзадачи" },
      { value: "due_date", label: "Краен срок" },
      { value: "title", label: "Заглавие" },
    ],
    defaultSort: "estimated_hours",
    defaultDir: "DESC",
  },
  {
    id: "project-summary-groupby",
    shortTitle: "4. Статистика по проекти",
    badge: "Изискване (d) GROUP BY",
    sortOptions: [
      { value: "total_estimated_hours", label: "Общо часове" },
      { value: "total_tasks", label: "Брой задачи" },
      { value: "budget", label: "Бюджет" },
      { value: "project_name", label: "Име на проект" },
    ],
    defaultSort: "total_estimated_hours",
    defaultDir: "DESC",
  },
  {
    id: "user-workload-groupby",
    shortTitle: "5. Натовареност по потребители",
    badge: "Изискване (d) + (a)",
    sortOptions: [
      { value: "total_allocated_hours", label: "Разпределени часове" },
      { value: "assigned_tasks_count", label: "Брой задачи" },
      { value: "full_name", label: "Име" },
      { value: "role", label: "Роля" },
    ],
    defaultSort: "total_allocated_hours",
    defaultDir: "DESC",
  },
  {
    id: "deadlines-and-unassigned",
    shortTitle: "6. Срокове и неразпределени",
    badge: "Изискване (b) + (c)",
    sortOptions: [
      { value: "due_date", label: "Краен срок" },
      { value: "estimated_hours", label: "Часове" },
      { value: "title", label: "Заглавие" },
    ],
    defaultSort: "due_date",
    defaultDir: "ASC",
  },
  {
    id: "tags-analytics",
    shortTitle: "7. Аналитика по тагове",
    badge: "Изискване (d) GROUP BY",
    sortOptions: [
      { value: "usage_count", label: "Брой задачи" },
      { value: "total_hours", label: "Общо часове" },
      { value: "tag_name", label: "Име на таг" },
    ],
    defaultSort: "usage_count",
    defaultDir: "DESC",
  },
  {
    id: "files-resources-register",
    shortTitle: "8. Регистър ресурси и файлове",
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
    shortTitle: "9. Родител → Подзадачи",
    badge: "Бонус Self-JOIN",
    sortOptions: [
      { value: "parent_title", label: "Родителска задача" },
      { value: "subtask_hours", label: "Часове на подзадача" },
      { value: "subtask_due_date", label: "Краен срок" },
    ],
    defaultSort: "parent_title",
    defaultDir: "ASC",
  },
];

export function ReportsView({ projects, statuses, users, tags }: ReportsViewProps) {
  const [activeId, setActiveId] = useState<string>(REPORTS[0].id);
  const [sortBy, setSortBy] = useState<string>(REPORTS[0].defaultSort);
  const [sortDir, setSortDir] = useState<"ASC" | "DESC">(REPORTS[0].defaultDir);
  const [showSql, setShowSql] = useState<boolean>(true);

  // Common filter states
  const [keyword, setKeyword] = useState("");
  const [projectId, setProjectId] = useState("all");
  const [statusId, setStatusId] = useState("all");
  const [priority, setPriority] = useState("all");
  const [userId, setUserId] = useState("all");
  const [tagId, setTagId] = useState("all");
  const [includeArchived, setIncludeArchived] = useState(false);

  // Range & specific filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minHours, setMinHours] = useState("");
  const [maxHours, setMaxHours] = useState("");
  const [minTasks, setMinTasks] = useState("0");
  const [role, setRole] = useState("all");
  const [onlyActive, setOnlyActive] = useState(true);
  const [windowDays, setWindowDays] = useState("14");
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [resourceType, setResourceType] = useState("all");
  const [minSizeKb, setMinSizeKb] = useState("0");
  const [maxSizeKb, setMaxSizeKb] = useState("5000");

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
        query.priority = priority;
        query.userId = userId;
        query.tagId = tagId;
        query.includeArchived = includeArchived;
      } else if (activeId === "range-dates-hours") {
        query.dateFrom = dateFrom;
        query.dateTo = dateTo;
        query.minHours = minHours;
        query.maxHours = maxHours;
        query.projectId = projectId;
      } else if (activeId === "above-average-subquery") {
        query.projectId = projectId;
        query.priority = priority;
      } else if (activeId === "project-summary-groupby") {
        query.includeArchived = includeArchived;
        query.minTasks = minTasks;
      } else if (activeId === "user-workload-groupby") {
        query.role = role;
        query.minHours = minHours;
        query.onlyActive = onlyActive;
      } else if (activeId === "deadlines-and-unassigned") {
        query.windowDays = windowDays;
        query.priority = priority;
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
      }

      const data = await api.runReport(activeId, query);
      setResult(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при изпълнение на справката");
    } finally {
      setLoading(false);
    }
  }, [
    activeId, sortBy, sortDir, keyword, projectId, statusId, priority, userId, tagId,
    includeArchived, dateFrom, dateTo, minHours, maxHours, minTasks, role, onlyActive,
    windowDays, onlyUnassigned, resourceType, minSizeKb, maxSizeKb,
  ]);

  useEffect(() => {
    executeReport();
  }, [activeId, sortBy, sortDir]);

  const columns = result && result.rows.length > 0 ? Object.keys(result.rows[0]) : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 py-4">
      {/* Left Report Menu */}
      <aside className="lg:col-span-3 space-y-1.5">
        <div className="px-2 pb-2">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-500" />
            SQL Справки и Търсения (9)
          </h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Явни JOIN заявки без <code>SELECT *</code>, с филтри и сортиране.
          </p>
        </div>

        {REPORTS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => handleSelectReport(r)}
            className={`w-full text-left px-3 py-2.5 rounded-xl border transition-all cursor-pointer ${
              activeId === r.id
                ? "bg-primary/10 border-primary/40 text-foreground shadow-xs"
                : "bg-card border-border/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            <div className="text-xs font-semibold">{r.shortTitle}</div>
            <div className="text-[10px] font-mono text-primary mt-0.5">{r.badge}</div>
          </button>
        ))}
      </aside>

      {/* Right Content: Filters, Results & Live SQL */}
      <section className="lg:col-span-9 space-y-4">
        <div className="rounded-2xl border bg-card p-4 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold">{result?.title || activeDef.shortTitle}</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {result?.requirement || activeDef.badge}
              </p>
            </div>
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
              activeId === "range-dates-hours" ||
              activeId === "above-average-subquery" ||
              activeId === "tags-analytics" ||
              activeId === "files-resources-register" ||
              activeId === "subtasks-hierarchy") && (
              <div className="space-y-1">
                <Label className="text-[11px]">Проект</Label>
                <Select value={projectId} onValueChange={setProjectId}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Всички проекти</SelectItem>
                    {projects.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(activeId === "multi-search" || activeId === "subtasks-hierarchy") && (
              <div className="space-y-1">
                <Label className="text-[11px]">Статус</Label>
                <Select value={statusId} onValueChange={setStatusId}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Всички статуси</SelectItem>
                    {statuses.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {(activeId === "multi-search" ||
              activeId === "above-average-subquery" ||
              activeId === "deadlines-and-unassigned") && (
              <div className="space-y-1">
                <Label className="text-[11px]">Приоритет</Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Всички</SelectItem>
                    <SelectItem value="critical">critical</SelectItem>
                    <SelectItem value="high">high</SelectItem>
                    <SelectItem value="medium">medium</SelectItem>
                    <SelectItem value="low">low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {activeId === "multi-search" && (
              <>
                <div className="space-y-1">
                  <Label className="text-[11px]">Назначен потребител</Label>
                  <Select value={userId} onValueChange={setUserId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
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
                <div className="space-y-1">
                  <Label className="text-[11px]">Таг</Label>
                  <Select value={tagId} onValueChange={setTagId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Всички тагове</SelectItem>
                      {tags.map((tg) => (
                        <SelectItem key={tg.id} value={String(tg.id)}>
                          {tg.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            {activeId === "range-dates-hours" && (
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
                  <Label className="text-[11px]">Мин. часове</Label>
                  <Input type="number" min={0} step="0.5" value={minHours} onChange={(e) => setMinHours(e.target.value)} placeholder="0" className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label className="text-[11px]">Макс. часове</Label>
                  <Input type="number" min={0} step="0.5" value={maxHours} onChange={(e) => setMaxHours(e.target.value)} placeholder="1000" className="h-8 text-xs" />
                </div>
              </>
            )}

            {activeId === "project-summary-groupby" && (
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
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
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
                <div className="space-y-1">
                  <Label className="text-[11px]">Мин. разпределени ч. (HAVING)</Label>
                  <Input type="number" min={0} value={minHours} onChange={(e) => setMinHours(e.target.value)} placeholder="0" className="h-8 text-xs" />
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
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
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

            {/* Sort controls (for EVERY report) */}
            <div className="space-y-1">
              <Label className="text-[11px]">Сортиране по</Label>
              <div className="flex gap-1.5">
                <Select value={sortBy} onValueChange={setSortBy}>
                  <SelectTrigger className="h-8 text-xs flex-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {activeDef.sortOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 px-2 text-[11px] font-mono gap-1"
                  onClick={() => setSortDir((d) => (d === "ASC" ? "DESC" : "ASC"))}
                  title="Посока на сортиране"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  {sortDir}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Live SQL Preview */}
        {showSql && result && (
          <div className="rounded-xl border bg-slate-950 text-slate-100 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Изпълнена параметризирана SQL заявка (без SELECT *):</span>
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

        {/* Results Table */}
        <div className="rounded-2xl border bg-card overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            {result && result.rows.length > 0 ? (
              <table className="w-full text-xs text-left">
                <thead className="bg-muted/60 border-b text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {columns.map((col) => (
                      <th key={col} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {result.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-muted/30 transition-colors">
                      {columns.map((col) => {
                        const val = row[col];
                        return (
                          <td key={col} className="px-3.5 py-2.5 whitespace-nowrap max-w-[260px] truncate">
                            {val === null || val === undefined
                              ? "—"
                              : typeof val === "boolean"
                              ? val
                                ? "Да"
                                : "Не"
                              : String(val)}
                          </td>
                        );
                      })}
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
