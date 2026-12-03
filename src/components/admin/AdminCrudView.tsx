"use client";

import React, { useState } from "react";
import {
  Project,
  Status,
  Tag,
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
  archivedTasks,
  onRefresh,
}: AdminCrudViewProps) {
  const [subTab, setSubTab] = useState<"users" | "tags" | "archived">("users");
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
  const [editingTagId, setEditingTagId] = useState<number | null>(null);
  const [editTagName, setEditTagName] = useState("");
  const [editTagColor, setEditTagColor] = useState("#3b82f6");

  const runAction = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      await onRefresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при изпълнение на операцията");
    }
  };

  return (
    <div className="space-y-4 py-4">
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        {[
          { id: "users", label: `Потребители (${users.length})`, icon: UsersIcon },
          { id: "tags", label: `Тагове (${tags.length})`, icon: TagIcon },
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

      {/* TAB 1: USERS */}
      {subTab === "users" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави потребител</h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <Input placeholder="Име и фамилия *" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Email *" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} className="h-8 text-xs" />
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

      {/* TAB 2: TAGS */}
      {subTab === "tags" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави таг</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input placeholder="Име на таг *" value={newTagName} onChange={(e) => setNewTagName(e.target.value)} className="h-8 text-xs" />
              <div className="flex items-center gap-2">
                <input type="color" value={newTagColor} onChange={(e) => setNewTagColor(e.target.value)} className="h-8 w-12 rounded border" />
                <span className="font-mono text-xs">{newTagColor}</span>
              </div>
              <Button
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() =>
                  runAction(async () => {
                    await api.createTag({ name: newTagName, color: newTagColor });
                    setNewTagName("");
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

      {/* TAB 3: ARCHIVED TASKS */}
      {subTab === "archived" && (
        <div className="rounded-2xl border bg-card overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2.5">ID</th>
                <th className="px-3.5 py-2.5">Заглавие</th>
                <th className="px-3.5 py-2.5">Проект</th>
                <th className="px-3.5 py-2.5">Краен срок</th>
                <th className="px-3.5 py-2.5 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {archivedTasks.map((t) => (
                <tr key={t.id}>
                  <td className="px-3.5 py-2 font-mono">#{t.id}</td>
                  <td className="px-3.5 py-2 font-medium">{t.title}</td>
                  <td className="px-3.5 py-2 text-muted-foreground">{t.project?.name || "—"}</td>
                  <td className="px-3.5 py-2 font-mono">{t.due_date || "—"}</td>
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
