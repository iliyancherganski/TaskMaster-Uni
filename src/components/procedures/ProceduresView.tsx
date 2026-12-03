"use client";

import React, { useState } from "react";
import { Project, Status, Tag, TaskWithDetails, User } from "@/types/database.types";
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
import { Cpu, Play, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";

interface ProceduresViewProps {
  projects: Project[];
  statuses: Status[];
  users: User[];
  tags: Tag[];
  allTasks: TaskWithDetails[];
  onRefresh: () => Promise<void>;
}

export function ProceduresView({
  projects,
  statuses,
  users,
  tags,
  allTasks,
  onRefresh,
}: ProceduresViewProps) {
  const [output, setOutput] = useState<{ title: string; data: unknown; isError?: boolean } | null>(
    null
  );
  const [busy, setBusy] = useState<string | null>(null);

  // Proc 1: sp_upsert_task
  const [p1TaskId, setP1TaskId] = useState("");
  const [p1Title, setP1Title] = useState("Нова задача чрез sp_upsert_task");
  const [p1ProjectId, setP1ProjectId] = useState(String(projects[0]?.id || 1));
  const [p1StatusId, setP1StatusId] = useState(String(statuses[0]?.id || 1));
  const [p1Budget, setP1Budget] = useState("500");
  const [p1DueDate, setP1DueDate] = useState("");

  // Proc 1b: sp_update_task_budget
  const [pbTaskId, setPbTaskId] = useState(String(allTasks.find((t) => t.parent_task_id)?.id || allTasks[0]?.id || ""));
  const [pbNewBudget, setPbNewBudget] = useState("500");

  // Proc 2: sp_archive_or_delete_task
  const [p2TaskId, setP2TaskId] = useState(String(allTasks[0]?.id || ""));
  const [p2HardDelete, setP2HardDelete] = useState(false);

  // Proc 3: fn_project_workload_report
  const [p3IncludeArchived, setP3IncludeArchived] = useState(false);

  // Proc 4: sp_create_task_with_relations (COMMIT / ROLLBACK)
  const [p4Title, setP4Title] = useState("Транзакционна задача (COMMIT тест)");
  const [p4ProjectId, setP4ProjectId] = useState(String(projects[0]?.id || 1));
  const [p4StatusId, setP4StatusId] = useState(String(statuses[1]?.id || statuses[0]?.id || 1));
  const [p4UserId, setP4UserId] = useState(String(users[0]?.id || 1));
  const [p4AssignRole, setP4AssignRole] = useState("owner");
  const [p4TagId, setP4TagId] = useState(String(tags[0]?.id || 1));
  const [p4ResourceName, setP4ResourceName] = useState("Спецификация");
  const [p4FileUrl, setP4FileUrl] = useState("https://cdn.taskmaster.uni/tx_spec.pdf");

  // Proc 5a & 5b: sp_get_user_task_metrics & fn_search_tasks_by_params
  const [p5UserId, setP5UserId] = useState(String(users[0]?.id || 1));
  const [p5AssignRole, setP5AssignRole] = useState("all");
  const [p5Keyword, setP5Keyword] = useState("");
  const [p5DueFrom, setP5DueFrom] = useState("");
  const [p5DueTo, setP5DueTo] = useState("");

  const exec = async (key: string, title: string, fn: () => Promise<unknown>, refreshAfter = false) => {
    setBusy(key);
    setOutput(null);
    try {
      const data = await fn();
      setOutput({ title, data, isError: false });
      if (refreshAfter) await onRefresh();
    } catch (err: unknown) {
      setOutput({
        title,
        data: { error: err instanceof Error ? err.message : "Грешка при изпълнение" },
        isError: true,
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5 py-4">
      <div className="rounded-2xl border bg-card p-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-500">
          <Cpu className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-bold">
            Съхранени процедури и функции в PostgreSQL (5 задължителни)
          </h2>
          <p className="text-xs text-muted-foreground">
            Дефинирани в <code>database/03_stored_procedures.sql</code> и извиквани директно чрез <code>CALL</code> / <code>SELECT</code> без ORM.
          </p>
        </div>
      </div>

      {output && (
        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            output.isError
              ? "bg-destructive/10 border-destructive/40"
              : "bg-slate-950 text-slate-100 border-emerald-500/40"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            {output.isError ? (
              <AlertTriangle className="h-4 w-4 text-destructive" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            )}
            <span>Резултат от: {output.title}</span>
          </div>
          <pre className="text-[11px] font-mono overflow-x-auto max-h-72 leading-relaxed">
            {JSON.stringify(output.data, null, 2)}
          </pre>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* PROCEDURE 1 */}
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-primary/10 text-primary">
              Процедура 1 • Изискване 3.1 (INSERT / UPDATE с валидации)
            </span>
            <h3 className="text-sm font-bold mt-1">
              <code>sp_upsert_task</code>
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Оставете Task ID празно за INSERT или въведете ID за UPDATE. Опитайте заглавие „а“ или архивиран проект, за да видите SQL валидацията.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-[11px]">Task ID (празно = INSERT)</Label>
              <Input value={p1TaskId} onChange={(e) => setP1TaskId(e.target.value)} placeholder="NULL" className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[11px]">Бюджет (€) / Краен срок</Label>
              <div className="grid grid-cols-2 gap-1">
                <Input type="number" min={0} value={p1Budget} onChange={(e) => setP1Budget(e.target.value)} className="h-8 text-xs font-mono" />
                <Input type="date" value={p1DueDate} onChange={(e) => setP1DueDate(e.target.value)} className="h-8 text-xs" />
              </div>
            </div>
            <div className="col-span-2">
              <Label className="text-[11px]">Заглавие</Label>
              <Input value={p1Title} onChange={(e) => setP1Title(e.target.value)} className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[11px]">Проект</Label>
              <Select value={p1ProjectId} onValueChange={setP1ProjectId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      #{p.id} {p.name} {p.is_archived ? "(архив)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Статус</Label>
              <Select value={p1StatusId} onValueChange={setP1StatusId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {statuses.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button
            size="sm"
            className="w-full text-xs gap-1.5"
            disabled={busy === "p1"}
            onClick={() =>
              exec(
                "p1",
                "sp_upsert_task",
                () =>
                  api.runProcedure("sp_upsert_task", {
                    task_id: p1TaskId ? Number(p1TaskId) : null,
                    title: p1Title,
                    project_id: Number(p1ProjectId),
                    status_id: Number(p1StatusId),
                    budget_eur: Number(p1Budget),
                    due_date: p1DueDate || null,
                  }),
                true
              )
            }
          >
            {busy === "p1" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Извикай CALL sp_upsert_task(...)
          </Button>
        </div>

        {/* PROCEDURE 1b: sp_update_task_budget */}
        <div className="lg:col-span-2 rounded-2xl border bg-card p-4 space-y-3">
          <div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              UPDATE Процедура за бюджет • Валидация: SUM(други подзадачи) + нов бюджет &lt; бюджет на родителя
            </span>
            <h3 className="text-sm font-bold mt-1">
              <code>sp_update_task_budget</code>
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Обновява бюджета (€) на задача или подзадача. Ако е подзадача, проверява дали сумата на останалите подзадачи + новият бюджет е строго по-малка от бюджета на родителската задача.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <Label className="text-[11px]">Избери задача / подзадача</Label>
              <Select value={pbTaskId} onValueChange={setPbTaskId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Изберете задача..." /></SelectTrigger>
                <SelectContent>
                  {allTasks.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      #{t.id} {t.parent_task_id ? `[Подзадача на #${t.parent_task_id}] ` : ""}{t.title} (€{t.budget_eur})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Нов бюджет (€)</Label>
              <Input type="number" min={0} step="10" value={pbNewBudget} onChange={(e) => setPbNewBudget(e.target.value)} className="h-8 text-xs font-mono" />
            </div>
          </div>
          <Button
            size="sm"
            className="w-full text-xs gap-1.5"
            disabled={busy === "pb" || !pbTaskId}
            onClick={() =>
              exec(
                "pb",
                "sp_update_task_budget",
                () =>
                  api.runProcedure("sp_update_task_budget", {
                    task_id: Number(pbTaskId),
                    new_budget_eur: Number(pbNewBudget),
                  }),
                true
              )
            }
          >
            {busy === "pb" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Извикай CALL sp_update_task_budget(...)
          </Button>
        </div>

        {/* PROCEDURE 2 */}
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
              Процедура 2 • Изискване 3.2 (Soft Delete / Hard DELETE)
            </span>
            <h3 className="text-sm font-bold mt-1">
              <code>sp_archive_or_delete_task</code>
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Архивира задачата и подзадачите ѝ (<code>is_archived = TRUE</code>) или ги изтрива окончателно при <code>p_hard_delete = TRUE</code>.
            </p>
          </div>
          <div className="space-y-2.5">
            <div>
              <Label className="text-[11px]">Избери задача</Label>
              <Select value={p2TaskId} onValueChange={setP2TaskId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Изберете задача..." />
                </SelectTrigger>
                <SelectContent>
                  {allTasks.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      #{t.id} {t.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={p2HardDelete}
                onChange={(e) => setP2HardDelete(e.target.checked)}
              />
              <span>Окончателно изтриване (<code>p_hard_delete = TRUE</code>) вместо архивиране</span>
            </label>
          </div>
          <Button
            size="sm"
            variant={p2HardDelete ? "destructive" : "default"}
            className="w-full text-xs gap-1.5"
            disabled={busy === "p2" || !p2TaskId}
            onClick={() =>
              exec(
                "p2",
                "sp_archive_or_delete_task",
                () =>
                  api.runProcedure("sp_archive_or_delete_task", {
                    task_id: Number(p2TaskId),
                    hard_delete: p2HardDelete,
                  }),
                true
              )
            }
          >
            {busy === "p2" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Извикай CALL sp_archive_or_delete_task(...)
          </Button>
        </div>

        {/* PROCEDURE 3 */}
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              Процедура 3 • Изискване 3.3 (Справка с JOIN + GROUP BY)
            </span>
            <h3 className="text-sm font-bold mt-1">
              <code>fn_project_workload_report</code>
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Съхранена функция с LEFT JOIN върху 5 таблици (<code>projects, tasks, statuses, task_assignments, resources</code>) и <code>GROUP BY</code> агрегации.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={p3IncludeArchived}
              onChange={(e) => setP3IncludeArchived(e.target.checked)}
            />
            <span>Включи архивирани проекти и задачи (<code>p_include_archived = TRUE</code>)</span>
          </label>
          <Button
            size="sm"
            className="w-full text-xs gap-1.5"
            disabled={busy === "p3"}
            onClick={() =>
              exec("p3", "fn_project_workload_report", () =>
                api.runProcedure("fn_project_workload_report", {
                  include_archived: p3IncludeArchived,
                })
              )
            }
          >
            {busy === "p3" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Извикай SELECT ... FROM fn_project_workload_report(...)
          </Button>
        </div>

        {/* PROCEDURE 5 */}
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/15 text-sky-600 dark:text-sky-400">
              Процедура 5 • Изискване 3.5 (Търсене с OUT параметри & Result Set)
            </span>
            <h3 className="text-sm font-bold mt-1">
              <code>sp_get_user_task_metrics</code> &amp; <code>fn_search_tasks_by_params</code>
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label className="text-[11px]">Потребител (OUT params)</Label>
              <Select value={p5UserId} onValueChange={setP5UserId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>#{u.id} {u.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Роля в задачата</Label>
              <Select value={p5AssignRole} onValueChange={setP5AssignRole}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Всички роли</SelectItem>
                  <SelectItem value="owner">owner</SelectItem>
                  <SelectItem value="assignee">assignee</SelectItem>
                  <SelectItem value="reviewer">reviewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Ключова дума (Result Set)</Label>
              <Input value={p5Keyword} onChange={(e) => setP5Keyword(e.target.value)} placeholder="напр. SQL" className="h-8 text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-1">
              <div>
                <Label className="text-[11px]">Срок ОТ</Label>
                <Input type="date" value={p5DueFrom} onChange={(e) => setP5DueFrom(e.target.value)} className="h-8 text-xs" />
              </div>
              <div>
                <Label className="text-[11px]">Срок ДО</Label>
                <Input type="date" value={p5DueTo} onChange={(e) => setP5DueTo(e.target.value)} className="h-8 text-xs" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              className="text-xs gap-1"
              disabled={busy === "p5a"}
              onClick={() =>
                exec("p5a", "sp_get_user_task_metrics (OUT)", () =>
                  api.runProcedure("sp_get_user_task_metrics", {
                    user_id: Number(p5UserId),
                    assignment_role: p5AssignRole,
                  })
                )
              }
            >
              OUT параметри
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="text-xs gap-1"
              disabled={busy === "p5b"}
              onClick={() =>
                exec("p5b", "fn_search_tasks_by_params (Result Set)", () =>
                  api.runProcedure("fn_search_tasks_by_params", {
                    keyword: p5Keyword,
                    due_from: p5DueFrom || null,
                    due_to: p5DueTo || null,
                  })
                )
              }
            >
              Резултатен набор
            </Button>
          </div>
        </div>

        {/* PROCEDURE 4 (Transaction COMMIT / ROLLBACK) */}
        <div className="lg:col-span-2 rounded-2xl border bg-card p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-violet-500/15 text-violet-600 dark:text-violet-400">
                Процедура 4 • Изискване 3.4 (Транзакция върху 5 таблици с COMMIT и ROLLBACK)
              </span>
              <h3 className="text-sm font-bold mt-1">
                <code>sp_create_task_with_relations</code>
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Атомарно записва в <code>tasks → task_assignments → task_tags → resources → files</code>. При неактивен потребител, невалидна роля или невалиден URL изпълнява явен <code>ROLLBACK</code> и отменя вече вмъкнатата задача!
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-[11px] border-amber-500/50 text-amber-600 dark:text-amber-400"
              onClick={() => {
                const inactive = users.find((u) => !u.is_active);
                setP4Title("Тест за ROLLBACK (невалиден URL / неактивен потребител)");
                if (inactive) setP4UserId(String(inactive.id));
                setP4FileUrl("invalid-url-without-http");
              }}
            >
              Попълни тест за ROLLBACK
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <div className="sm:col-span-2">
              <Label className="text-[11px]">Заглавие на задачата</Label>
              <Input value={p4Title} onChange={(e) => setP4Title(e.target.value)} className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[11px]">Проект</Label>
              <Select value={p4ProjectId} onValueChange={setP4ProjectId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>#{p.id} {p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Статус</Label>
              <Select value={p4StatusId} onValueChange={setP4StatusId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {statuses.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-[11px]">Потребител (неактивен = ROLLBACK)</Label>
              <Select value={p4UserId} onValueChange={setP4UserId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      #{u.id} {u.full_name} {!u.is_active ? "(НЕАКТИВЕН)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Роля в задачата</Label>
              <Select value={p4AssignRole} onValueChange={setP4AssignRole}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">owner</SelectItem>
                  <SelectItem value="assignee">assignee</SelectItem>
                  <SelectItem value="reviewer">reviewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Таг</Label>
              <Select value={p4TagId} onValueChange={setP4TagId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {tags.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>#{t.id} {t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px]">Ресурс + URL</Label>
              <div className="grid grid-cols-2 gap-1">
                <Input value={p4ResourceName} onChange={(e) => setP4ResourceName(e.target.value)} placeholder="Име" className="h-8 text-xs" />
                <Input value={p4FileUrl} onChange={(e) => setP4FileUrl(e.target.value)} placeholder="https://..." className="h-8 text-xs" />
              </div>
            </div>
          </div>

          <Button
            size="sm"
            className="w-full text-xs gap-1.5"
            disabled={busy === "p4"}
            onClick={() =>
              exec(
                "p4",
                "sp_create_task_with_relations (COMMIT / ROLLBACK)",
                () =>
                  api.runProcedure("sp_create_task_with_relations", {
                    title: p4Title,
                    project_id: Number(p4ProjectId),
                    status_id: Number(p4StatusId),
                    user_id: Number(p4UserId),
                    assignment_role: p4AssignRole,
                    tag_id: p4TagId ? Number(p4TagId) : null,
                    resource_name: p4ResourceName,
                    file_url: p4FileUrl,
                    file_size_kb: 250,
                  }),
                true
              )
            }
          >
            {busy === "p4" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Изпълни транзакционна процедура CALL sp_create_task_with_relations(...)
          </Button>
        </div>
      </div>
    </div>
  );
}
