"use client";

import React, { useState } from "react";
import {
  Project,
  Role,
  Skill,
  Status,
  Tag,
  TaskWithDetails,
  User,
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
  Shield,
  Tag as TagIcon,
  Sparkles,
  ArchiveRestore,
  Trash2,
  Plus,
  Pencil,
  Check,
  X,
} from "lucide-react";

interface AdminCrudViewProps {
  canManageUsers: boolean;
  users: User[];
  roles: Role[];
  skills: Skill[];
  tags: Tag[];
  projects: Project[];
  statuses: Status[];
  allTasks: TaskWithDetails[];
  archivedTasks: TaskWithDetails[];
  onRefresh: () => Promise<void>;
  onSelectUser?: (userId: number) => void;
}

export function AdminCrudView({
  canManageUsers,
  users,
  roles,
  skills,
  tags,
  archivedTasks,
  onRefresh,
  onSelectUser,
}: AdminCrudViewProps) {
  const [subTab, setSubTab] = useState<"users" | "roles" | "skills" | "tags" | "archived">(
    canManageUsers ? "users" : "skills"
  );
  const [error, setError] = useState<string | null>(null);

  // Users CRUD state
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPhone, setNewUserPhone] = useState("+359 888 ");
  const [newUserPassword, setNewUserPassword] = useState("123456");
  const [newUserRoleId, setNewUserRoleId] = useState(
    String(roles.find((r) => r.code === "developer")?.id || roles[0]?.id || 3)
  );
  const [newUserSkillIds, setNewUserSkillIds] = useState<number[]>([]);

  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [editFirstName, setEditFirstName] = useState("");
  const [editLastName, setEditLastName] = useState("");
  const [editUserEmail, setEditUserEmail] = useState("");
  const [editUserPhone, setEditUserPhone] = useState("");
  const [editUserPassword, setEditUserPassword] = useState("");
  const [editUserRoleId, setEditUserRoleId] = useState("");
  const [editUserActive, setEditUserActive] = useState(true);
  const [editUserSkillIds, setEditUserSkillIds] = useState<number[]>([]);

  // Roles CRUD state (Administrator / can_manage_users)
  const [newRoleCode, setNewRoleCode] = useState("");
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [newRoleManageUsers, setNewRoleManageUsers] = useState(false);
  const [newRoleManageProjects, setNewRoleManageProjects] = useState(false);
  const [newRoleEditTasks, setNewRoleEditTasks] = useState(true);
  const [newRoleViewReports, setNewRoleViewReports] = useState(true);

  const [editingRoleId, setEditingRoleId] = useState<number | null>(null);
  const [editRoleCode, setEditRoleCode] = useState("");
  const [editRoleName, setEditRoleName] = useState("");
  const [editRoleDesc, setEditRoleDesc] = useState("");
  const [editRoleManageUsers, setEditRoleManageUsers] = useState(false);
  const [editRoleManageProjects, setEditRoleManageProjects] = useState(false);
  const [editRoleEditTasks, setEditRoleEditTasks] = useState(false);
  const [editRoleViewReports, setEditRoleViewReports] = useState(true);

  // Skills CRUD state
  const [newSkillName, setNewSkillName] = useState("");
  const [newSkillColor, setNewSkillColor] = useState("#6366f1");
  const [editingSkillId, setEditingSkillId] = useState<number | null>(null);
  const [editSkillName, setEditSkillName] = useState("");
  const [editSkillColor, setEditSkillColor] = useState("#6366f1");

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

  const toggleId = (list: number[], id: number) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const tabs: { id: "users" | "roles" | "skills" | "tags" | "archived"; label: string; icon: React.ComponentType<{ className?: string }>; visible: boolean }[] = [
    { id: "users", label: `Потребители (${users.length})`, icon: UsersIcon, visible: canManageUsers },
    { id: "roles", label: `Роли (${roles.length})`, icon: Shield, visible: canManageUsers },
    { id: "skills", label: `Умения (${skills.length})`, icon: Sparkles, visible: true },
    { id: "tags", label: `Тагове (${tags.length})`, icon: TagIcon, visible: true },
    { id: "archived", label: `Архивирани задачи (${archivedTasks.length})`, icon: ArchiveRestore, visible: true },
  ];

  return (
    <div className="space-y-4 py-4">
      <div className="flex flex-wrap items-center gap-2 border-b pb-3">
        {tabs
          .filter((t) => t.visible)
          .map((tab) => {
            const Icon = tab.icon;
            return (
              <Button
                key={tab.id}
                type="button"
                size="sm"
                variant={subTab === tab.id ? "default" : "outline"}
                className="h-8 text-xs gap-1.5"
                onClick={() => setSubTab(tab.id)}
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

      {/* TAB 1: USERS (Administrator only) */}
      {subTab === "users" && canManageUsers && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави потребител</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              <Input placeholder="Име *" value={newFirstName} onChange={(e) => setNewFirstName(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Фамилия *" value={newLastName} onChange={(e) => setNewLastName(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Имейл *" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} className="h-8 text-xs" />
              <Input placeholder="Телефон *" value={newUserPhone} onChange={(e) => setNewUserPhone(e.target.value)} className="h-8 text-xs" />
              <Input type="password" placeholder="Парола (мин. 6) *" value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} className="h-8 text-xs" />
              <Select value={newUserRoleId} onValueChange={setNewUserRoleId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Роля" /></SelectTrigger>
                <SelectContent>
                  {roles.map((r) => (
                    <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-muted-foreground mr-1">Умения:</span>
                {skills.map((sk) => {
                  const active = newUserSkillIds.includes(sk.id);
                  return (
                    <button
                      type="button"
                      key={sk.id}
                      onClick={() => setNewUserSkillIds((prev) => toggleId(prev, sk.id))}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer transition-all ${
                        active ? "ring-2 ring-primary/40" : "opacity-60 hover:opacity-100"
                      }`}
                      style={{
                        backgroundColor: active ? `${sk.color}20` : "transparent",
                        borderColor: `${sk.color}55`,
                        color: sk.color,
                      }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: sk.color }} />
                      {sk.name}
                    </button>
                  );
                })}
              </div>

              <Button
                size="sm"
                className="h-8 text-xs gap-1 shrink-0"
                onClick={() =>
                  runAction(async () => {
                    await api.createUser({
                      first_name: newFirstName,
                      last_name: newLastName,
                      email: newUserEmail,
                      phone: newUserPhone,
                      password: newUserPassword,
                      role_id: Number(newUserRoleId),
                      skill_ids: newUserSkillIds,
                    });
                    setNewFirstName("");
                    setNewLastName("");
                    setNewUserEmail("");
                    setNewUserPhone("+359 888 ");
                    setNewUserPassword("123456");
                    setNewUserSkillIds([]);
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Добави потребител
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border bg-card overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Име и фамилия</th>
                  <th className="px-3.5 py-2.5">Имейл</th>
                  <th className="px-3.5 py-2.5">Телефон</th>
                  <th className="px-3.5 py-2.5">Роля</th>
                  <th className="px-3.5 py-2.5">Умения</th>
                  <th className="px-3.5 py-2.5">Активен</th>
                  <th className="px-3.5 py-2.5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => {
                  const isEditing = editingUserId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-muted/20">
                      <td className="px-3.5 py-2">
                        {isEditing ? (
                          <div className="flex gap-1">
                            <Input value={editFirstName} onChange={(e) => setEditFirstName(e.target.value)} className="h-7 text-xs w-24" placeholder="Име" />
                            <Input value={editLastName} onChange={(e) => setEditLastName(e.target.value)} className="h-7 text-xs w-24" placeholder="Фамилия" />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectUser?.(u.id)}
                            className="font-medium text-left hover:text-primary hover:underline cursor-pointer"
                            title="Отвори профила на потребителя"
                          >
                            {u.full_name}
                          </button>
                        )}
                      </td>
                      <td className="px-3.5 py-2">
                        {isEditing ? (
                          <div className="space-y-1">
                            <Input value={editUserEmail} onChange={(e) => setEditUserEmail(e.target.value)} className="h-7 text-xs" />
                            <Input
                              type="password"
                              value={editUserPassword}
                              onChange={(e) => setEditUserPassword(e.target.value)}
                              placeholder="Нова парола (по избор)"
                              className="h-7 text-[11px]"
                            />
                          </div>
                        ) : (
                          u.email
                        )}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-[11px]">
                        {isEditing ? (
                          <Input value={editUserPhone} onChange={(e) => setEditUserPhone(e.target.value)} className="h-7 text-xs w-36" />
                        ) : (
                          u.phone
                        )}
                      </td>
                      <td className="px-3.5 py-2">
                        {isEditing ? (
                          <Select value={editUserRoleId} onValueChange={setEditUserRoleId}>
                            <SelectTrigger className="h-7 text-xs w-32"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {roles.map((r) => (
                                <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold text-[11px]">
                            {u.role_name}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2">
                        {isEditing ? (
                          <div className="flex flex-wrap gap-1 max-w-[220px]">
                            {skills.map((sk) => {
                              const active = editUserSkillIds.includes(sk.id);
                              return (
                                <button
                                  type="button"
                                  key={sk.id}
                                  onClick={() => setEditUserSkillIds((prev) => toggleId(prev, sk.id))}
                                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium border cursor-pointer ${
                                    active ? "ring-1 ring-primary" : "opacity-45"
                                  }`}
                                  style={{
                                    backgroundColor: active ? `${sk.color}20` : "transparent",
                                    borderColor: `${sk.color}55`,
                                    color: sk.color,
                                  }}
                                >
                                  {sk.name}
                                </button>
                              );
                            })}
                          </div>
                        ) : u.skills && u.skills.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {u.skills.map((sk) => (
                              <span
                                key={sk.id}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border"
                                style={{
                                  backgroundColor: `${sk.color}15`,
                                  borderColor: `${sk.color}40`,
                                  color: sk.color,
                                }}
                              >
                                {sk.name}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2">
                        {isEditing ? (
                          <input type="checkbox" checked={editUserActive} onChange={(e) => setEditUserActive(e.target.checked)} />
                        ) : u.is_active ? (
                          <span className="text-emerald-600 font-semibold">Да</span>
                        ) : (
                          <span className="text-muted-foreground">Не</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 text-right space-x-1 whitespace-nowrap">
                        {isEditing ? (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-emerald-600"
                              onClick={() =>
                                runAction(async () => {
                                  await api.updateUser(u.id, {
                                    first_name: editFirstName,
                                    last_name: editLastName,
                                    email: editUserEmail,
                                    phone: editUserPhone,
                                    password: editUserPassword || undefined,
                                    role_id: Number(editUserRoleId),
                                    is_active: editUserActive,
                                    skill_ids: editUserSkillIds,
                                  });
                                  setEditingUserId(null);
                                  setEditUserPassword("");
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
                                setEditFirstName(u.first_name);
                                setEditLastName(u.last_name);
                                setEditUserEmail(u.email);
                                setEditUserPhone(u.phone);
                                setEditUserPassword("");
                                setEditUserRoleId(String(u.role_id));
                                setEditUserActive(u.is_active);
                                setEditUserSkillIds((u.skills || []).map((s) => s.id));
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: SKILLS */}
      {subTab === "skills" && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави умение (Skill)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input placeholder="напр. Frontend, Backend, QA, DB..." value={newSkillName} onChange={(e) => setNewSkillName(e.target.value)} className="h-8 text-xs" />
              <div className="flex items-center gap-2">
                <input type="color" value={newSkillColor} onChange={(e) => setNewSkillColor(e.target.value)} className="h-8 w-12 rounded border" />
                <span className="font-mono text-xs">{newSkillColor}</span>
              </div>
              <Button
                size="sm"
                className="h-8 text-xs gap-1"
                onClick={() =>
                  runAction(async () => {
                    await api.createSkill({ name: newSkillName, color: newSkillColor });
                    setNewSkillName("");
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Добави умение
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border bg-card overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Умение</th>
                  <th className="px-3.5 py-2.5">Цвят</th>
                  <th className="px-3.5 py-2.5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {skills.map((sk) => (
                  <tr key={sk.id}>
                    <td className="px-3.5 py-2">
                      {editingSkillId === sk.id ? (
                        <Input value={editSkillName} onChange={(e) => setEditSkillName(e.target.value)} className="h-7 text-xs" />
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: sk.color }}>
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: sk.color }} />
                          {sk.name}
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2 font-mono">
                      {editingSkillId === sk.id ? (
                        <input type="color" value={editSkillColor} onChange={(e) => setEditSkillColor(e.target.value)} />
                      ) : (
                        sk.color
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-right space-x-1">
                      {editingSkillId === sk.id ? (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-emerald-600"
                            onClick={() =>
                              runAction(async () => {
                                await api.updateSkill(sk.id, { name: editSkillName, color: editSkillColor });
                                setEditingSkillId(null);
                              })
                            }
                          >
                            <Check className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditingSkillId(null)}>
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
                              setEditingSkillId(sk.id);
                              setEditSkillName(sk.name);
                              setEditSkillColor(sk.color);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            onClick={() => {
                              if (confirm(`Изтриване на умение ${sk.name}?`)) {
                                runAction(() => api.deleteSkill(sk.id).then(() => {}));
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

      {/* TAB 3: TAGS */}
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
                  <th className="px-3.5 py-2.5">Таг</th>
                  <th className="px-3.5 py-2.5">Цвят</th>
                  <th className="px-3.5 py-2.5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tags.map((tg) => (
                  <tr key={tg.id}>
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
                                await api.updateTag(tg.id, { name: editTagName, color: editTagColor });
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

      {/* TAB 1b: ROLES (Administrator / can_manage_users) */}
      {subTab === "roles" && canManageUsers && (
        <div className="space-y-4">
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <h3 className="text-sm font-bold">Добави роля</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input
                placeholder="Код (напр. designer) *"
                value={newRoleCode}
                onChange={(e) => setNewRoleCode(e.target.value)}
                className="h-8 text-xs font-mono"
              />
              <Input
                placeholder="Име (напр. UI/UX Designer) *"
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                className="h-8 text-xs"
              />
              <Input
                placeholder="Описание (по избор)..."
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                className="h-8 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="text-[11px] font-semibold text-muted-foreground">Права:</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newRoleManageUsers}
                    onChange={(e) => setNewRoleManageUsers(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  <span>Потребители и роли</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newRoleManageProjects}
                    onChange={(e) => setNewRoleManageProjects(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  <span>Проекти и колони</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newRoleEditTasks}
                    onChange={(e) => setNewRoleEditTasks(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  <span>Редакция на задачи</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={newRoleViewReports}
                    onChange={(e) => setNewRoleViewReports(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  <span>Справки</span>
                </label>
              </div>

              <Button
                size="sm"
                className="h-8 text-xs gap-1 shrink-0"
                onClick={() =>
                  runAction(async () => {
                    await api.createRole({
                      code: newRoleCode,
                      name: newRoleName,
                      description: newRoleDesc || null,
                      can_manage_users: newRoleManageUsers,
                      can_manage_projects: newRoleManageProjects,
                      can_edit_tasks: newRoleEditTasks,
                      can_view_reports: newRoleViewReports,
                    });
                    setNewRoleCode("");
                    setNewRoleName("");
                    setNewRoleDesc("");
                    setNewRoleManageUsers(false);
                    setNewRoleManageProjects(false);
                    setNewRoleEditTasks(true);
                    setNewRoleViewReports(true);
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" /> Добави роля
              </Button>
            </div>
          </div>

          <div className="rounded-2xl border bg-card overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3.5 py-2.5">Код</th>
                  <th className="px-3.5 py-2.5">Име</th>
                  <th className="px-3.5 py-2.5">Описание</th>
                  <th className="px-3.5 py-2.5">Права за достъп</th>
                  <th className="px-3.5 py-2.5 text-right">Действия</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {roles.map((r) => {
                  const isEditing = editingRoleId === r.id;
                  const isAdminRole = r.code === "admin";
                  return (
                    <tr key={r.id} className="hover:bg-muted/20">
                      <td className="px-3.5 py-2 font-mono">
                        {isEditing ? (
                          <Input
                            value={editRoleCode}
                            disabled={isAdminRole}
                            onChange={(e) => setEditRoleCode(e.target.value)}
                            className="h-7 text-xs font-mono w-28"
                          />
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-muted font-semibold text-[11px]">
                            {r.code}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 font-medium">
                        {isEditing ? (
                          <Input
                            value={editRoleName}
                            onChange={(e) => setEditRoleName(e.target.value)}
                            className="h-7 text-xs w-36"
                          />
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold text-[11px]">
                            {r.name}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 text-muted-foreground max-w-[220px]">
                        {isEditing ? (
                          <Input
                            value={editRoleDesc}
                            onChange={(e) => setEditRoleDesc(e.target.value)}
                            className="h-7 text-xs"
                          />
                        ) : (
                          <span className="line-clamp-2">{r.description || "—"}</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2">
                        {isEditing ? (
                          <div className="flex flex-wrap gap-2.5 text-[11px]">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editRoleManageUsers}
                                disabled={isAdminRole}
                                onChange={(e) => setEditRoleManageUsers(e.target.checked)}
                                className="accent-primary"
                              />
                              <span>Потребители</span>
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editRoleManageProjects}
                                onChange={(e) => setEditRoleManageProjects(e.target.checked)}
                                className="accent-primary"
                              />
                              <span>Проекти</span>
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editRoleEditTasks}
                                onChange={(e) => setEditRoleEditTasks(e.target.checked)}
                                className="accent-primary"
                              />
                              <span>Задачи</span>
                            </label>
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editRoleViewReports}
                                onChange={(e) => setEditRoleViewReports(e.target.checked)}
                                className="accent-primary"
                              />
                              <span>Справки</span>
                            </label>
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {r.can_manage_users && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/10 text-rose-700 border border-rose-500/30">
                                Потребители и роли
                              </span>
                            )}
                            {r.can_manage_projects && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/10 text-amber-700 border border-amber-500/30">
                                Проекти
                              </span>
                            )}
                            {r.can_edit_tasks && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-700 border border-blue-500/30">
                                Задачи
                              </span>
                            )}
                            {r.can_view_reports && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 border border-emerald-500/30">
                                Справки
                              </span>
                            )}
                            {!r.can_manage_users &&
                              !r.can_manage_projects &&
                              !r.can_edit_tasks &&
                              !r.can_view_reports && (
                                <span className="text-[10px] text-muted-foreground italic">
                                  Минимални (само назначени задачи)
                                </span>
                              )}
                          </div>
                        )}
                      </td>
                      <td className="px-3.5 py-2 text-right space-x-1 whitespace-nowrap">
                        {isEditing ? (
                          <>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-emerald-600"
                              onClick={() =>
                                runAction(async () => {
                                  await api.updateRole(r.id, {
                                    code: isAdminRole ? undefined : editRoleCode,
                                    name: editRoleName,
                                    description: editRoleDesc || null,
                                    can_manage_users: isAdminRole ? true : editRoleManageUsers,
                                    can_manage_projects: editRoleManageProjects,
                                    can_edit_tasks: editRoleEditTasks,
                                    can_view_reports: editRoleViewReports,
                                  });
                                  setEditingRoleId(null);
                                })
                              }
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onClick={() => setEditingRoleId(null)}
                            >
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
                                setEditingRoleId(r.id);
                                setEditRoleCode(r.code);
                                setEditRoleName(r.name);
                                setEditRoleDesc(r.description || "");
                                setEditRoleManageUsers(Boolean(r.can_manage_users));
                                setEditRoleManageProjects(Boolean(r.can_manage_projects));
                                setEditRoleEditTasks(Boolean(r.can_edit_tasks));
                                setEditRoleViewReports(Boolean(r.can_view_reports));
                              }}
                              title="Редакция"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            {!isAdminRole && (
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-7 w-7 text-destructive"
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Изтриване на роля „${r.name}“? (Невъзможно, ако има потребители с тази роля.)`
                                    )
                                  ) {
                                    runAction(() => api.deleteRole(r.id).then(() => {}));
                                  }
                                }}
                                title="Изтриване"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: ARCHIVED TASKS */}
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
