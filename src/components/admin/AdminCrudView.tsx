"use client";

import React, { useState, useEffect } from "react";
import {
  AssignmentRole,
  Project,
  Status,
  Tag,
  TaskAssignment,
  TaskTagLink,
  TaskWithDetails,
  User,
  UserRole,
} from "@/types/database.types";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Users as UsersIcon,
  Tag as TagIcon,
  Link2,
  ArchiveRestore,
  Trash2,
  Plus,
  Pencil,
  Check,
  X,
} from "lucide-react";

interface AdminCrudViewProps {
  users: User[];
  tags: Tag[];
  projects: Project[];
  statuses: Status[];
  allTasks: TaskWithDetails[];
  archivedTasks: TaskWithDetails[];
  onRefresh: () => Promise<void>;
}

export function AdminCrudView({
  users,
  tags,
  allTasks,
  archivedTasks,
  onRefresh,
}: AdminCrudViewProps) {
  const [subTab, setSubTab] = useState<"users" | "tags" | "assignments" | "task_tags" | "archived">("users");
  const [error, setError] = useState<string | null>(null);

  // Users CRUD state
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("developer");
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [editUserName, setEditUserName] = useState("");
  const [editUserEmail, setEditUserEmail] = useState("");
  const [editUserRole, setEditUserRole] = useState<UserRole>("developer");
  const [editUserActive, setEditUserActive] = useState(true);

  // Tags CRUD state
  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState("#3b82f6");
  const [newTagDesc, setNewTagDesc] = useState("");
  const [editingTagId, setEditingTagId] = useState<number | null>(null);
  const [editTagName, setEditTagName] = useState("");
  const [editTagColor, setEditTagColor] = useState("#3b82f6");
  const [editTagDesc, setEditTagDesc] = useState("");

  // Junction tables state
  const [assignments, setAssignments] = useState<TaskAssignment[]>([]);
  const [taskTags, setTaskTags] = useState<TaskTagLink[]>([]);
  const [jTaskId, setJTaskId] = useState(String(allTasks[0]?.id || ""));
  const [jUserId, setJUserId] = useState(String(users[0]?.id || ""));
  const [jRole, setJRole] = useState<AssignmentRole>("assignee");
  const [jHours, setJHours] = useState("4");
  const [jTagId, setJTagId] = useState(String(tags[0]?.id || ""));

  const loadJunctions = async () => {
    try {
      const [a, tt] = await Promise.all([api.listAssignments(), api.listTaskTags()]);
      setAssignments(a);
      setTaskTags(tt);
    } catch {
      // ignore if disconnected
    }
  };

  useEffect(() => {
    if (subTab === "assignments" || subTab === "task_tags") {
      loadJunctions();
    }
  }, [subTab]);

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      await onRefresh();
      if (subTab === "assignments" || subTab === "task_tags") {
        await loadJunctions();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при SQL операцията");
    }
  };

  return (
    <div className="space-y-4 py-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        {[
          { id: "users", label: `Потребители (${users.length})`, icon: UsersIcon },
          { id: "tags", label: `Тагове (${tags.length})`, icon: TagIcon },
          { id: "assignments", label: "Междинна: task_assignments", icon: Link2 },
          { id: "task_tags", label: "Междинна: task_tags", icon: Link2 },
          { id: "archived", label: `Архивирани задачи (${archivedTasks.length})`, icon: ArchiveRestore },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <Button
              key={tab.id}
              type="button"
              size="sm"
              variant={subTab === tab.id ? "default" : "outline"}
              className="h-8 text-xs gap-1.5"
              onClick={() => setSubTab(tab.id as typeof subTab)}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </Button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl bg-destructive/10 border border-destructive/30 p-3 text-xs text-destructive">
          {error}
        </div>
      )}

      {/* TAB 1: USERS CRUD */}
      {subTab === "users" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави потребител (таблица <code>users</code> — без <code>auth.users</code>)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <Input placeholder="Име и фамилия *" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Email (уникален) *" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} className="h-8 text-xs" />
              <Select value={newUserRole} onValueChange={(v) => setNewUserRole(v as UserRole)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">admin</SelectItem>
                  <SelectItem value="manager">manager</SelectItem>
                  <SelectItem value="developer">developer</SelectItem>
                  <SelectItem value="designer">designer</SelectItem>
                  <SelectItem value="qa">qa</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() =>
                  runAction(async () => {
                    await api.createUser({ full_name: newUserName, email: newUserEmail, role: newUserRole });
                    setNewUserName("");
                    setNewUserEmail("");
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Добави потребител
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border bg-card overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">ID</th>
                  <th className="px-3.5 py-2.5">Име</th>
                  <th className="px-3.5 py-2.5">Email</th>
                  <th className="px-3.5 py-2.5">Роля</th>
                  <th className="px-3.5 py-2.5">Активен</th>
                  <th className="px-3.5 py-2.5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-muted/20">
                    <td className="px-3.5 py-2 font-mono">#{u.id}</td>
                    <td className="px-3.5 py-2">
                      {editingUserId === u.id ? (
                        <Input value={editUserName} onChange={(e) => setEditUserName(e.target.value)} className="h-7 text-xs" />
                      ) : (
                        <span className="font-medium">{u.full_name}</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2">
                      {editingUserId === u.id ? (
                        <Input value={editUserEmail} onChange={(e) => setEditUserEmail(e.target.value)} className="h-7 text-xs" />
                      ) : (
                        u.email
                      )}
                    </td>
                    <td className="px-3.5 py-2">
                      {editingUserId === u.id ? (
                        <Select value={editUserRole} onValueChange={(v) => setEditUserRole(v as UserRole)}>
                          <SelectTrigger className="h-7 text-xs w-28"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="admin">admin</SelectItem>
                            <SelectItem value="manager">manager</SelectItem>
                            <SelectItem value="developer">developer</SelectItem>
                            <SelectItem value="designer">designer</SelectItem>
                            <SelectItem value="qa">qa</SelectItem>
                          </SelectContent>
                        </Select>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-muted font-mono text-[11px]">{u.role}</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2">
                      {editingUserId === u.id ? (
                        <input type="checkbox" checked={editUserActive} onChange={(e) => setEditUserActive(e.target.checked)} />
                      ) : u.is_active ? (
                        <span className="text-emerald-600 font-semibold">Да</span>
                      ) : (
                        <span className="text-muted-foreground">Не</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-right space-x-1">
                      {editingUserId === u.id ? (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-emerald-600"
                            onClick={() =>
                              runAction(async () => {
                                await api.updateUser(u.id, {
                                  full_name: editUserName,
                                  email: editUserEmail,
                                  role: editUserRole,
                                  is_active: editUserActive,
                                });
                                setEditingUserId(null);
                              })
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingUserId(null)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => {
                              setEditingUserId(u.id);
                              setEditUserName(u.full_name);
                              setEditUserEmail(u.email);
                              setEditUserRole(u.role);
                              setEditUserActive(u.is_active);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={() => {
                              if (confirm(`Изтриване на потребител ${u.full_name}?`)) {
                                runAction(() => api.deleteUser(u.id).then(() => {}));
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: TAGS CRUD */}
      {subTab === "tags" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави таг (таблица <code>tags</code>)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <Input placeholder="Име на таг *" value={newTagName} onChange={(e) => setNewTagName(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Описание" value={newTagDesc} onChange={(e) => setNewTagDesc(e.target.value)} className="h-8 text-xs" />
              <div className="flex items-center gap-2">
                <input type="color" value={newTagColor} onChange={(e) => setNewTagColor(e.target.value)} className="h-8 w-12 rounded border" />
                <span className="font-mono text-xs">{newTagColor}</span>
              </div>
              <Button
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() =>
                  runAction(async () => {
                    await api.createTag({ name: newTagName, color: newTagColor, description: newTagDesc });
                    setNewTagName("");
                    setNewTagDesc("");
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Добави таг
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border bg-card overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">ID</th>
                  <th className="px-3.5 py-2.5">Таг</th>
                  <th className="px-3.5 py-2.5">Цвят</th>
                  <th className="px-3.5 py-2.5">Описание</th>
                  <th className="px-3.5 py-2.5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tags.map((tg) => (
                  <tr key={tg.id}>
                    <td className="px-3.5 py-2 font-mono">#{tg.id}</td>
                    <td className="px-3.5 py-2">
                      {editingTagId === tg.id ? (
                        <Input value={editTagName} onChange={(e) => setEditTagName(e.target.value)} className="h-7 text-xs" />
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: tg.color }}>
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tg.color }} />
                          {tg.name}
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 font-mono">
                      {editingTagId === tg.id ? (
                        <input type="color" value={editTagColor} onChange={(e) => setEditTagColor(e.target.value)} />
                      ) : (
                        tg.color
                      )}
                    </td>
                    <td className="px-3.5 py-2">
                      {editingTagId === tg.id ? (
                        <Input value={editTagDesc} onChange={(e) => setEditTagDesc(e.target.value)} className="h-7 text-xs" />
                      ) : (
                        tg.description || "—"
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-right space-x-1">
                      {editingTagId === tg.id ? (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-emerald-600"
                            onClick={() =>
                              runAction(async () => {
                                await api.updateTag(tg.id, {
                                  name: editTagName,
                                  color: editTagColor,
                                  description: editTagDesc,
                                });
                                setEditingTagId(null);
                              })
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingTagId(null)}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => {
                              setEditingTagId(tg.id);
                              setEditTagName(tg.name);
                              setEditTagColor(tg.color);
                              setEditTagDesc(tg.description || "");
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={() => {
                              if (confirm(`Изтриване на таг ${tg.name}?`)) {
                                runAction(() => api.deleteTag(tg.id).then(() => {}));
                              }
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: JUNCTION task_assignments */}
      {subTab === "assignments" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави запис в междинна таблица <code>task_assignments</code> (M:N)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <Select value={jTaskId} onValueChange={setJTaskId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Задача" /></SelectTrigger>
                <SelectContent>
                  {allTasks.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>#{t.id} {t.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={jUserId} onValueChange={setJUserId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Потребител" /></SelectTrigger>
                <SelectContent>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>#{u.id} {u.full_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={jRole} onValueChange={(v) => setJRole(v as AssignmentRole)}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">owner</SelectItem>
                  <SelectItem value="assignee">assignee</SelectItem>
                  <SelectItem value="reviewer">reviewer</SelectItem>
                </SelectContent>
              </Select>
              <Input type="number" min={0.5} step="0.5" value={jHours} onChange={(e) => setJHours(e.target.value)} placeholder="Часове" className="h-8 text-xs" />
              <Button
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() =>
                  runAction(() =>
                    api
                      .addAssignment({
                        task_id: Number(jTaskId),
                        user_id: Number(jUserId),
                        assignment_role: jRole,
                        allocated_hours: Number(jHours),
                      })
                      .then(() => {})
                  )
                }
              >
                <Plus className="h-3.5 w-3.5" /> Назначи
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border bg-card overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Задача</th>
                  <th className="px-3.5 py-2.5">Проект</th>
                  <th className="px-3.5 py-2.5">Потребител</th>
                  <th className="px-3.5 py-2.5">Роля</th>
                  <th className="px-3.5 py-2.5">Часове</th>
                  <th className="px-3.5 py-2.5 text-right">Премахни</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {assignments.map((a) => (
                  <tr key={`${a.task_id}-${a.user_id}`}>
                    <td className="px-3.5 py-2 font-medium">#{a.task_id} {a.task_title}</td>
                    <td className="px-3.5 py-2 text-muted-foreground">{a.project_name}</td>
                    <td className="px-3.5 py-2">{a.user_full_name}</td>
                    <td className="px-3.5 py-2 font-mono">{a.assignment_role}</td>
                    <td className="px-3.5 py-2 font-mono">{a.allocated_hours} ч.</td>
                    <td className="px-3.5 py-2 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => runAction(() => api.removeAssignment(a.task_id, a.user_id).then(() => {}))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: JUNCTION task_tags */}
      {subTab === "task_tags" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави връзка в междинна таблица <code>task_tags</code> (M:N)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Select value={jTaskId} onValueChange={setJTaskId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Задача" /></SelectTrigger>
                <SelectContent>
                  {allTasks.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>#{t.id} {t.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={jTagId} onValueChange={setJTagId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Таг" /></SelectTrigger>
                <SelectContent>
                  {tags.map((tg) => (
                    <SelectItem key={tg.id} value={String(tg.id)}>#{tg.id} {tg.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() =>
                  runAction(() => api.addTaskTag(Number(jTaskId), Number(jTagId)).then(() => {}))
                }
              >
                <Plus className="h-3.5 w-3.5" /> Свържи таг
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border bg-card overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Задача</th>
                  <th className="px-3.5 py-2.5">Проект</th>
                  <th className="px-3.5 py-2.5">Таг</th>
                  <th className="px-3.5 py-2.5 text-right">Премахни</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {taskTags.map((tt) => (
                  <tr key={`${tt.task_id}-${tt.tag_id}`}>
                    <td className="px-3.5 py-2 font-medium">#{tt.task_id} {tt.task_title}</td>
                    <td className="px-3.5 py-2 text-muted-foreground">{tt.project_name}</td>
                    <td className="px-3.5 py-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: tt.tag_color }}>
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tt.tag_color }} />
                        {tt.tag_name}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        onClick={() => runAction(() => api.removeTaskTag(tt.task_id, tt.tag_id).then(() => {}))}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ARCHIVED TASKS */}
      {subTab === "archived" && (
        <div className="rounded-2xl border bg-card overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">ID</th>
                <th className="px-3.5 py-2.5">Заглавие</th>
                <th className="px-3.5 py-2.5">Проект</th>
                <th className="px-3.5 py-2.5">Приоритет</th>
                <th className="px-3.5 py-2.5 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {archivedTasks.map((t) => (
                <tr key={t.id}>
                  <td className="px-3.5 py-2 font-mono">#{t.id}</td>
                  <td className="px-3.5 py-2 font-medium">{t.title}</td>
                  <td className="px-3.5 py-2 text-muted-foreground">{t.project?.name || "—"}</td>
                  <td className="px-3.5 py-2 font-mono">{t.priority}</td>
                  <td className="px-3.5 py-2 text-right space-x-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs gap-1"
                      onClick={() => runAction(() => api.restoreTask(t.id).then(() => {}))}
                    >
                      <ArchiveRestore className="h-3 w-3" /> Възстанови
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="h-7 text-xs gap-1"
                      onClick={() => {
                        if (confirm(`Окончателно изтриване на #${t.id}?`)) {
                          runAction(() => api.deleteOrArchiveTask(t.id, true).then(() => {}));
                        }
                      }}
                    >
                      <Trash2 className="h-3 w-3" /> Изтрий
                    </Button>
                  </td>
                </tr>
              ))}
              {archivedTasks.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3.5 py-8 text-center text-muted-foreground">
                    Няма архивирани задачи.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
