-- ============================================================================
-- TaskMaster-Uni — Файл 1: Релационна схема на базата от данни (PostgreSQL)
-- Курсов проект по „Бази от данни“
-- ============================================================================
-- Нормализация:
--   1NF: Всички колони съдържат атомарни стойности (няма масиви/CSV списъци);
--        всяка таблица притежава първичен ключ (PRIMARY KEY).
--   2NF: Всички неключови атрибути зависят пълно от целия първичен ключ
--        (вкл. при композитните ключове в task_tags, task_assignments, user_skills).
--   3NF: Премахнати са транзитивните зависимости (напр. roles и skills са
--        изнесени в отделни таблици; files сочи към resources, а не дублира task_id).
--
-- Таблици (12 нормализирани таблици, всяка с >= 3 полета, PK, FK, NOT NULL,
-- UNIQUE и CHECK ограничения):
--   roles, users, skills, user_skills, projects, statuses, tasks,
--   tags, task_tags, task_assignments, resources, files
-- ============================================================================

DROP TABLE IF EXISTS files CASCADE;
DROP TABLE IF EXISTS resources CASCADE;
DROP TABLE IF EXISTS task_assignments CASCADE;
DROP TABLE IF EXISTS task_tags CASCADE;
DROP TABLE IF EXISTS tags CASCADE;
DROP TABLE IF EXISTS tasks CASCADE;
DROP TABLE IF EXISTS user_skills CASCADE;
DROP TABLE IF EXISTS skills CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS roles CASCADE;
DROP TABLE IF EXISTS statuses CASCADE;
DROP TABLE IF EXISTS projects CASCADE;

-- ============================================================================
-- 1. Таблица: roles (Роли и права за достъп — динамичен RBAC) — 9 полета
-- ============================================================================
CREATE TABLE roles (
    id                  SERIAL PRIMARY KEY,
    code                VARCHAR(30) NOT NULL UNIQUE,
    name                VARCHAR(60) NOT NULL UNIQUE,
    description         VARCHAR(255),
    can_manage_users    BOOLEAN NOT NULL DEFAULT FALSE,
    can_manage_projects BOOLEAN NOT NULL DEFAULT FALSE,
    can_edit_tasks      BOOLEAN NOT NULL DEFAULT FALSE,
    can_view_reports    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_roles_code_len CHECK (LENGTH(TRIM(code)) >= 2),
    CONSTRAINT chk_roles_name_len CHECK (LENGTH(TRIM(name)) >= 2)
);

-- ============================================================================
-- 2. Таблица: users (Потребители със собствена автентикация, без auth.users) — 10 полета
-- ============================================================================
CREATE TABLE users (
    id            SERIAL PRIMARY KEY,
    first_name    VARCHAR(60) NOT NULL,
    last_name     VARCHAR(60) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    phone         VARCHAR(30) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role_id       INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
    avatar_url    VARCHAR(500),
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_users_first_name_len CHECK (LENGTH(TRIM(first_name)) >= 2),
    CONSTRAINT chk_users_last_name_len CHECK (LENGTH(TRIM(last_name)) >= 2),
    CONSTRAINT chk_users_email_format CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    CONSTRAINT chk_users_phone_format CHECK (phone ~ '^\+?[0-9\s\-()]{7,20}$')
);

-- ============================================================================
-- 3. Таблица: skills (Умения: Frontend, Backend, QA, DB, Designer и т.н.) — 4 полета
-- ============================================================================
CREATE TABLE skills (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50) NOT NULL UNIQUE,
    color      VARCHAR(7) NOT NULL DEFAULT '#6366f1',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_skills_name_len CHECK (LENGTH(TRIM(name)) >= 2),
    CONSTRAINT chk_skills_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

-- ============================================================================
-- 4. Таблица: user_skills (Междинна M:N таблица между users и skills) — 3 полета
-- ============================================================================
CREATE TABLE user_skills (
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_id    INTEGER NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, skill_id)
);

-- ============================================================================
-- 5. Таблица: projects (Проекти) — 7 полета
-- ============================================================================
CREATE TABLE projects (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    start_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_projects_name_len CHECK (LENGTH(TRIM(name)) >= 2)
);

-- ============================================================================
-- 6. Таблица: statuses (Статуси на задачите / Kanban колони) — 7 полета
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
-- 7. Таблица: tasks (Задачи и йерархични подзадачи чрез parent_task_id) — 12 полета
-- ============================================================================
CREATE TABLE tasks (
    id             SERIAL PRIMARY KEY,
    title          VARCHAR(180) NOT NULL,
    description    TEXT,
    project_id     INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status_id      INTEGER NOT NULL REFERENCES statuses(id) ON DELETE RESTRICT,
    parent_task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    budget_eur     NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    due_date       DATE,
    position       INTEGER NOT NULL DEFAULT 0,
    is_archived    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_tasks_title_len CHECK (LENGTH(TRIM(title)) >= 2),
    CONSTRAINT chk_tasks_budget_nonneg CHECK (budget_eur >= 0),
    CONSTRAINT chk_tasks_position_nonneg CHECK (position >= 0),
    CONSTRAINT chk_tasks_no_self_parent CHECK (parent_task_id IS NULL OR parent_task_id <> id)
);

-- ============================================================================
-- 8. Таблица: tags (Тагове за категоризация) — 4 полета
-- ============================================================================
CREATE TABLE tags (
    id         SERIAL PRIMARY KEY,
    name       VARCHAR(50) NOT NULL UNIQUE,
    color      VARCHAR(7) NOT NULL DEFAULT '#3b82f6',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_tags_name_len CHECK (LENGTH(TRIM(name)) >= 2),
    CONSTRAINT chk_tags_color_hex CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

-- ============================================================================
-- 9. Таблица: task_tags (Междинна M:N таблица между tasks и tags) — 3 полета
-- ============================================================================
CREATE TABLE task_tags (
    task_id     INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    tag_id      INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (task_id, tag_id)
);

-- ============================================================================
-- 10. Таблица: task_assignments (Междинна M:N таблица между tasks и users) — 4 полета
-- ============================================================================
CREATE TABLE task_assignments (
    task_id         INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assignment_role VARCHAR(30) NOT NULL DEFAULT 'assignee',
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (task_id, user_id),
    CONSTRAINT chk_ta_role_valid CHECK (assignment_role IN ('owner', 'assignee', 'reviewer'))
);

-- ============================================================================
-- 11. Таблица: resources (Прикачени ресурси към задачи) — 8 полета
-- ============================================================================
CREATE TABLE resources (
    id                SERIAL PRIMARY KEY,
    task_id           INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    name              VARCHAR(150) NOT NULL,
    resource_type     VARCHAR(30) NOT NULL DEFAULT 'file',
    description       VARCHAR(500),
    display_width_pct SMALLINT NOT NULL DEFAULT 100,
    display_align     VARCHAR(10) NOT NULL DEFAULT 'left',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_resources_name_len CHECK (LENGTH(TRIM(name)) >= 2),
    CONSTRAINT chk_resources_type_valid CHECK (resource_type IN ('image', 'video', 'file', 'link')),
    CONSTRAINT chk_resources_width_range CHECK (display_width_pct >= 0 AND display_width_pct <= 100),
    CONSTRAINT chk_resources_align_valid CHECK (display_align IN ('left', 'center', 'right'))
);

-- ============================================================================
-- 12. Таблица: files (Файлове/линкове към ресурси — 1:N, чиста 3NF) — 7 полета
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
CREATE INDEX idx_users_role_id        ON users(role_id);
CREATE INDEX idx_user_skills_skill_id ON user_skills(skill_id);
CREATE INDEX idx_tasks_project_id     ON tasks(project_id);
CREATE INDEX idx_tasks_status_id      ON tasks(status_id);
CREATE INDEX idx_tasks_parent_task_id ON tasks(parent_task_id);
CREATE INDEX idx_tasks_due_date       ON tasks(due_date);
CREATE INDEX idx_tasks_is_archived    ON tasks(is_archived);
CREATE INDEX idx_task_tags_tag_id     ON task_tags(tag_id);
CREATE INDEX idx_task_assign_user_id  ON task_assignments(user_id);
CREATE INDEX idx_resources_task_id    ON resources(task_id);
CREATE INDEX idx_files_resource_id    ON files(resource_id);
