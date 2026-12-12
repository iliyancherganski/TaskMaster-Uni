-- ============================================================================
-- TaskMaster-Uni — Миграция за динамични права на ролите (таблица roles)
-- Изпълнете този скрипт в Supabase SQL Editor върху съществуващата база.
-- ============================================================================

BEGIN;

ALTER TABLE roles
  ADD COLUMN IF NOT EXISTS can_manage_users    BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS can_manage_projects BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS can_edit_tasks      BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS can_view_reports    BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE roles
   SET can_manage_users = TRUE,
       can_manage_projects = TRUE,
       can_edit_tasks = TRUE,
       can_view_reports = TRUE
 WHERE code = 'admin';

UPDATE roles
   SET can_manage_users = FALSE,
       can_manage_projects = TRUE,
       can_edit_tasks = TRUE,
       can_view_reports = TRUE
 WHERE code = 'team_lead';

UPDATE roles
   SET can_manage_users = FALSE,
       can_manage_projects = FALSE,
       can_edit_tasks = TRUE,
       can_view_reports = TRUE
 WHERE code IN ('developer', 'qa_engineer');

UPDATE roles
   SET can_manage_users = FALSE,
       can_manage_projects = FALSE,
       can_edit_tasks = FALSE,
       can_view_reports = TRUE
 WHERE code = 'viewer';

COMMIT;
