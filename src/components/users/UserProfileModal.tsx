"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Role, Skill, User } from "@/types/database.types";
import { api } from "@/lib/api-client";
import { getInitials } from "@/lib/utils";
import {
  Mail,
  Phone,
  Shield,
  Sparkles,
  CheckCircle2,
  XCircle,
  Loader2,
  Save,
  User as UserIcon,
  BarChart3,
  Camera,
  Trash2,
} from "lucide-react";

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  currentUser: User;
  roles: Role[];
  skills: Skill[];
  onSaved: (updated: User) => Promise<void>;
}

export function UserProfileModal({
  isOpen,
  onClose,
  user,
  currentUser,
  roles,
  skills,
  onSaved,
}: UserProfileModalProps) {
  const isAdmin = Boolean(currentUser.can_manage_users);
  const isSelf = Boolean(user && user.id === currentUser.id);
  const canEdit = isAdmin || isSelf;

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [roleId, setRoleId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [selectedSkillIds, setSelectedSkillIds] = useState<number[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Статистика по задачи чрез съхранена процедура sp_get_user_task_metrics (OUT параметри)
  const [metricsRoleFilter, setMetricsRoleFilter] = useState("all");
  const [metricsLoading, setMetricsLoading] = useState(false);
  const [metrics, setMetrics] = useState<{
    total_tasks: number;
    completed_tasks: number;
    overdue_tasks: number;
    earliest_due: string | null;
  } | null>(null);

  useEffect(() => {
    if (!isOpen || !user) return;
    setFirstName(user.first_name || "");
    setLastName(user.last_name || "");
    setEmail(user.email || "");
    setPhone(user.phone || "");
    setRoleId(String(user.role_id));
    setIsActive(Boolean(user.is_active));
    setAvatarUrl(user.avatar_url || null);
    setSelectedSkillIds((user.skills || []).map((s) => s.id));
    setMetricsRoleFilter("all");
    setError(null);
    setSuccessMsg(null);
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen || !user) return;
    let cancelled = false;
    setMetricsLoading(true);
    api
      .getUserMetrics(user.id, metricsRoleFilter)
      .then((res) => {
        if (!cancelled) {
          setMetrics({
            total_tasks: res.total_tasks,
            completed_tasks: res.completed_tasks,
            overdue_tasks: res.overdue_tasks,
            earliest_due: res.earliest_due,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setMetrics(null);
      })
      .finally(() => {
        if (!cancelled) setMetricsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, user?.id, metricsRoleFilter]);

  if (!user) return null;

  const toggleSkill = (skillId: number) => {
    setSelectedSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

  const handleAvatarUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !canEdit) return;
    const file = fileList[0];
    setIsUploadingAvatar(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await api.uploadUserAvatar(user.id, file);
      setAvatarUrl(updated.avatar_url || null);
      await onSaved(updated);
      setSuccessMsg("Профилната снимка е обновена.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при качване на снимка");
    } finally {
      setIsUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const handleAvatarRemove = async () => {
    if (!canEdit || !avatarUrl) return;
    setIsUploadingAvatar(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await api.deleteUserAvatar(user.id);
      setAvatarUrl(null);
      await onSaved(updated);
      setSuccessMsg("Профилната снимка е премахната.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при премахване на снимка");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !phone.trim()) {
      setError("Моля, попълнете име, фамилия, имейл и телефон.");
      return;
    }

    setIsSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const payload: {
        first_name: string;
        last_name: string;
        email: string;
        phone: string;
        skill_ids: number[];
        role_id?: number;
        is_active?: boolean;
      } = {
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        skill_ids: selectedSkillIds,
      };

      if (isAdmin) {
        payload.role_id = Number(roleId);
        payload.is_active = isActive;
      }

      const updated = await api.updateUser(user.id, payload);
      await onSaved(updated);
      setSuccessMsg("Профилът е обновен успешно.");
      setTimeout(() => {
        onClose();
      }, 450);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Грешка при запис на профила");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="relative group/avatar shrink-0">
              <Avatar className="h-14 w-14 ring-2 ring-border">
                {avatarUrl && <AvatarImage src={avatarUrl} alt={user.full_name} />}
                <AvatarFallback className="text-sm font-bold bg-slate-200 text-slate-700">
                  {getInitials(user.full_name)}
                </AvatarFallback>
              </Avatar>

              {canEdit && (
                <>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleAvatarUpload(e.target.files)}
                  />
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    title="Качи нова профилна снимка"
                    className="absolute inset-0 rounded-full bg-black/50 text-white flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer disabled:opacity-100"
                  >
                    {isUploadingAvatar ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                </>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <DialogTitle className="flex items-center gap-2 text-base">
                <span className="truncate">{user.full_name}</span>
                {isSelf && (
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary shrink-0">
                    Вашият профил
                  </span>
                )}
              </DialogTitle>
              <DialogDescription className="flex flex-wrap items-center gap-2 mt-0.5 text-xs">
                <span className="inline-flex items-center gap-1 font-medium text-primary">
                  <Shield className="h-3 w-3" />
                  {user.role_name}
                </span>
                <span>•</span>
                {user.is_active ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                    <CheckCircle2 className="h-3 w-3" /> Активен
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                    <XCircle className="h-3 w-3" /> Неактивен
                  </span>
                )}
              </DialogDescription>
              {canEdit && (
                <div className="flex items-center gap-2 mt-1.5">
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <Camera className="h-3 w-3" />
                    {avatarUrl ? "Смени снимка" : "Добави снимка"}
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      disabled={isUploadingAvatar}
                      onClick={() => void handleAvatarRemove()}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-destructive cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" /> Премахни
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </DialogHeader>

        {error && (
          <div className="rounded-xl bg-destructive/10 border border-destructive/30 px-3 py-2 text-xs text-destructive">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700">
            {successMsg}
          </div>
        )}

        {/* Статистика по задачи (sp_get_user_task_metrics с OUT параметри) */}
        <div className="rounded-xl border border-border/70 bg-muted/20 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
              <BarChart3 className="h-3.5 w-3.5 text-primary" />
              Статистика по задачи
            </span>
            <Select value={metricsRoleFilter} onValueChange={setMetricsRoleFilter}>
              <SelectTrigger className="h-7 w-32 text-[11px] bg-background">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs">Всички роли</SelectItem>
                <SelectItem value="owner" className="text-xs">owner</SelectItem>
                <SelectItem value="assignee" className="text-xs">assignee</SelectItem>
                <SelectItem value="reviewer" className="text-xs">reviewer</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {metricsLoading ? (
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground py-1">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Зареждане...
            </div>
          ) : metrics ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-lg border bg-background px-2.5 py-2 text-center">
                <div className="text-[10px] text-muted-foreground">Общо</div>
                <div className="text-base font-bold text-foreground">{metrics.total_tasks}</div>
              </div>
              <div className="rounded-lg border bg-background px-2.5 py-2 text-center">
                <div className="text-[10px] text-muted-foreground">Завършени</div>
                <div className="text-base font-bold text-emerald-600">{metrics.completed_tasks}</div>
              </div>
              <div className="rounded-lg border bg-background px-2.5 py-2 text-center">
                <div className="text-[10px] text-muted-foreground">Просрочени</div>
                <div className={`text-base font-bold ${metrics.overdue_tasks > 0 ? "text-red-600" : "text-foreground"}`}>
                  {metrics.overdue_tasks}
                </div>
              </div>
              <div className="rounded-lg border bg-background px-2.5 py-2 text-center">
                <div className="text-[10px] text-muted-foreground">Следващ срок</div>
                <div className="text-xs font-mono font-semibold text-foreground mt-1">
                  {metrics.earliest_due ? metrics.earliest_due.slice(0, 10) : "—"}
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {canEdit ? (
          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prof-first-name" className="text-xs font-semibold">
                  Име *
                </Label>
                <Input
                  id="prof-first-name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-last-name" className="text-xs font-semibold">
                  Фамилия *
                </Label>
                <Input
                  id="prof-last-name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prof-email" className="text-xs font-semibold flex items-center gap-1.5">
                  <Mail className="h-3 w-3 text-muted-foreground" /> Имейл *
                </Label>
                <Input
                  id="prof-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prof-phone" className="text-xs font-semibold flex items-center gap-1.5">
                  <Phone className="h-3 w-3 text-muted-foreground" /> Телефон *
                </Label>
                <Input
                  id="prof-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-9 text-xs font-mono"
                  required
                />
              </div>
            </div>

            {isAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold flex items-center gap-1.5">
                    <Shield className="h-3 w-3 text-muted-foreground" /> Роля
                  </Label>
                  <Select value={roleId} onValueChange={setRoleId}>
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue placeholder="Изберете роля" />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={String(r.id)} className="text-xs">
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="h-4 w-4 rounded border-border accent-primary"
                    />
                    <span>Активен акаунт</span>
                  </label>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="h-3 w-3 text-muted-foreground" /> Умения
              </Label>
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-border/70 bg-muted/20 p-2.5">
                {skills.map((sk) => {
                  const active = selectedSkillIds.includes(sk.id);
                  return (
                    <button
                      type="button"
                      key={sk.id}
                      onClick={() => toggleSkill(sk.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        active ? "ring-2 ring-primary/35 shadow-2xs" : "opacity-55 hover:opacity-100"
                      }`}
                      style={{
                        backgroundColor: active ? `${sk.color}20` : "transparent",
                        borderColor: `${sk.color}55`,
                        color: sk.color,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: sk.color }}
                      />
                      {sk.name}
                    </button>
                  );
                })}
                {skills.length === 0 && (
                  <span className="text-xs text-muted-foreground">Няма добавени умения.</span>
                )}
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Отказ
              </Button>
              <Button type="submit" size="sm" disabled={isSaving} className="gap-1.5">
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                Запази промените
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4 pt-1">
            <div className="rounded-xl border border-border/70 bg-muted/20 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <UserIcon className="h-3.5 w-3.5" /> Име и фамилия
                </span>
                <span className="font-semibold text-foreground">{user.full_name}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" /> Имейл
                </span>
                <span className="font-medium text-foreground">{user.email}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" /> Телефон
                </span>
                <span className="font-mono font-medium text-foreground">{user.phone}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5" /> Роля
                </span>
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                  {user.role_name}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-semibold flex items-center gap-1.5 text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" /> Умения
              </div>
              {user.skills && user.skills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {user.skills.map((sk) => (
                    <span
                      key={sk.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border"
                      style={{
                        backgroundColor: `${sk.color}18`,
                        borderColor: `${sk.color}45`,
                        color: sk.color,
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: sk.color }}
                      />
                      {sk.name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground italic">Няма посочени умения.</p>
              )}
            </div>

            <DialogFooter className="pt-1">
              <Button type="button" variant="outline" size="sm" onClick={onClose}>
                Затвори
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
