-- ============================================================================
-- TaskMaster-Uni — Файл 1: Релационна схема на базата от данни (PostgreSQL)
-- Курсов проект по „Бази от данни“
-- ============================================================================
-- Нормализация:
--   1NF: Всички колони съдържат атомарни стойности (няма масиви/CSV списъци);
--        всяка таблица притежава първичен ключ (PRIMARY KEY).
--   2NF: Всички неключови атрибути зависят пълно от целия първичен ключ
--        (вкл. при композитните ключове в task_tags и task_assignments).
--   3NF: Премахнати са транзитивните зависимости (напр. files сочи към
--        resources, а не дублира task_id; tasks сочи към projects и statuses).
--
-- Премахнати модули спрямо оригиналния TaskMaster:
--   - StudyGroups, StudyGroupConnections, EducationalMaterials, Tasks_EducationalMaterials
--   - IdeaBoards, IdeaNotes, IdeaStrings
--   - Skills, UsersSkills, Softwares, Tasks_Softwares
--   - Външната зависимост към auth.users, Supabase Storage и RLS политики.
--
-- Запазени и адаптирани таблици: 9 нормализирани таблици (всяка с >= 3 полета,
-- ясни PRIMARY KEY, FOREIGN KEY, NOT NULL, UNIQUE и CHECK ограничения).
-- ============================================================================

-- Изчистване при повторно изпълнение (в обратен ред на зависимостите)
DROP TABLE IF EXISTS files CASCADE;
DROP TABLE IF EXISTS resources CASCADE;
DROP TABLE IF EXISTS task_assignments CASCADE;
DROP TABLE IF EXISTS task_tags CASCADE;
DROP TABLE IF EXISTS tags CASCADE;
DROP TABLE IF EXISTS tasks CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS statuses CASCADE;
DROP TABLE IF EXISTS projects CASCADE;

-- ============================================================================
-- 1. Таблица: projects (Проекти) — 8 полета
-- ============================================================================
CREATE TABLE projects (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    budget      NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    start_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_projects_name_len CHECK (LENGTH(TRIM(name)) >= 2),
    CONSTRAINT chk_projects_budget_nonneg CHECK (budget >= 0)
);

-- ============================================================================
-- 2. Таблица: statuses (Статуси на задачите / Kanban колони) — 7 полета
-- ============================================================================
CREATE TABLE statuses (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(60) NOT NULL UNIQUE,
    description VARCHAR(255),
    color       VARCHAR(7) NOT NULL DEFAULT '#64748b',
    position    INTEGER NOT NULL DEFAULT 0,
    is_done     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_statuses_name_len CHECK (LENGTH(TRIM(name)) >= 2),
    CONSTRAINT chk_statuses_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT chk_statuses_position_nonneg CHECK (position >= 0)
);

-- ============================================================================
-- 3. Таблица: users (Потребители — самостоятелна таблица без auth.users) — 7 полета
-- ============================================================================
CREATE TABLE users (
    id          SERIAL PRIMARY KEY,
    full_name   VARCHAR(100) NOT NULL,
    email       VARCHAR(150) NOT NULL UNIQUE,
    role        VARCHAR(30) NOT NULL DEFAULT 'developer',
    avatar_url  VARCHAR(500),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_users_name_len CHECK (LENGTH(TRIM(full_name)) >= 2),
    CONSTRAINT chk_users_email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    CONSTRAINT chk_users_role_valid CHECK (role IN ('admin', 'manager', 'developer', 'designer', 'qa'))
);

-- ============================================================================
-- 4. Таблица: tasks (Задачи и йерархични подзадачи чрез parent_task_id) — 13 полета
-- ============================================================================
CREATE TABLE tasks (
    id              SERIAL PRIMARY KEY,
    title           VARCHAR(180) NOT NULL,
    description     TEXT,
    project_id      INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status_id       INTEGER NOT NULL REFERENCES statuses(id) ON DELETE RESTRICT,
    parent_task_id  INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    priority        VARCHAR(20) NOT NULL DEFAULT 'medium',
    estimated_hours NUMERIC(6, 2) NOT NULL DEFAULT 2.00,
    due_date        DATE,
    position        INTEGER NOT NULL DEFAULT 0,
    is_archived     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_tasks_title_len CHECK (LENGTH(TRIM(title)) >= 2),
    CONSTRAINT chk_tasks_priority_valid CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    CONSTRAINT chk_tasks_hours_range CHECK (estimated_hours > 0 AND estimated_hours <= 1000),
    CONSTRAINT chk_tasks_position_nonneg CHECK (position >= 0),
    CONSTRAINT chk_tasks_no_self_parent CHECK (parent_task_id IS NULL OR parent_task_id <> id)
);

-- ============================================================================
-- 5. Таблица: tags (Тагове за категоризация — заменя TaskTypes) — 5 полета
-- ============================================================================
CREATE TABLE tags (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(50) NOT NULL UNIQUE,
    color       VARCHAR(7) NOT NULL DEFAULT '#3b82f6',
    description VARCHAR(255),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_tags_name_len CHECK (LENGTH(TRIM(name)) >= 2),
    CONSTRAINT chk_tags_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

-- ============================================================================
-- 6. Таблица: task_tags (Междинна M:N таблица между tasks и tags) — 3 полета
-- ============================================================================
CREATE TABLE task_tags (
    task_id     INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (task_id, tag_id)
);

-- ============================================================================
-- 7. Таблица: task_assignments (Междинна M:N таблица между tasks и users) — 5 полета
-- ============================================================================
CREATE TABLE task_assignments (
    task_id         INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assignment_role VARCHAR(30) NOT NULL DEFAULT 'assignee',
    allocated_hours NUMERIC(6, 2) NOT NULL DEFAULT 2.00,
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (task_id, user_id),
    CONSTRAINT chk_ta_role_valid CHECK (assignment_role IN ('owner', 'assignee', 'reviewer')),
    CONSTRAINT chk_ta_hours_range CHECK (allocated_hours > 0 AND allocated_hours <= 500)
);

-- ============================================================================
-- 8. Таблица: resources (Прикачени ресурси към задачи) — 6 полета
-- ============================================================================
CREATE TABLE resources (
    id            SERIAL PRIMARY KEY,
    task_id       INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    name          VARCHAR(150) NOT NULL,
    resource_type VARCHAR(30) NOT NULL DEFAULT 'document',
    description   VARCHAR(500),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_resources_name_len CHECK (LENGTH(TRIM(name)) >= 2),
    CONSTRAINT chk_resources_type_valid CHECK (resource_type IN ('document', 'image', 'link', 'archive', 'other'))
);

-- ============================================================================
-- 9. Таблица: files (Файлове/линкове към ресурси — 1:N, чиста 3NF) — 7 полета
-- ============================================================================
CREATE TABLE files (
    id           SERIAL PRIMARY KEY,
    resource_id  INTEGER NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    file_name    VARCHAR(200) NOT NULL,
    file_url     VARCHAR(1000) NOT NULL,
    file_size_kb INTEGER NOT NULL DEFAULT 0,
    mime_type    VARCHAR(100) NOT NULL DEFAULT 'application/octet-stream',
    uploaded_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_files_name_len CHECK (LENGTH(TRIM(file_name)) >= 1),
    CONSTRAINT chk_files_url_valid CHECK (file_url ~* '^(https?://|/)'),
    CONSTRAINT chk_files_size_nonneg CHECK (file_size_kb >= 0)
);

-- ============================================================================
-- Индекси за производителност при JOIN, филтриране и сортиране
-- ============================================================================
CREATE INDEX idx_tasks_project_id     ON tasks(project_id);
CREATE INDEX idx_tasks_status_id      ON tasks(status_id);
CREATE INDEX idx_tasks_parent_task_id ON tasks(parent_task_id);
CREATE INDEX idx_tasks_due_date       ON tasks(due_date);
CREATE INDEX idx_tasks_priority       ON tasks(priority);
CREATE INDEX idx_tasks_is_archived    ON tasks(is_archived);
CREATE INDEX idx_task_tags_tag_id     ON task_tags(tag_id);
CREATE INDEX idx_task_assign_user_id  ON task_assignments(user_id);
CREATE INDEX idx_resources_task_id    ON resources(task_id);
CREATE INDEX idx_files_resource_id    ON files(resource_id);
