# TaskMaster-Uni — Курсов проект по „Бази от данни“ (PostgreSQL + Чист SQL)

Опростена и модифицирана версия на `TaskMaster`, адаптирана специално за курсов проект по дисциплината **„Бази от данни“**. Всички ORM / Supabase абстракции и сложни странични модули са премахнати и заменени с директни параметризирани SQL заявки (`node-postgres / pg`) и съхранени процедури върху **PostgreSQL**.

---

## 1. Премахнати модули и зависимости
- Премахнати са изцяло: `StudyGroups`, `StudyGroupConnections`, `EducationalMaterials`, `Tasks_EducationalMaterials`, `IdeaBoards`, `IdeaNotes`, `IdeaStrings`, `Skills`, `UsersSkills`, `Softwares`, `Tasks_Softwares`.
- Премахната е зависимостта към външната таблица `auth.users`, тригерът `handle_new_user()`, Supabase Storage и RLS политиките.
- Премахнати са `@supabase/supabase-js` и `@supabase/ssr` — приложението не използва ORM.

---

## 2. Релационна схема (9 нормализирани таблици в 1NF, 2NF и 3NF)
Дефинирана в [`database/01_schema.sql`](database/01_schema.sql). Всяка таблица съдържа минимум 3 полета, ясни `PRIMARY KEY`, `FOREIGN KEY`, `NOT NULL`, `UNIQUE` и `CHECK` ограничения:

1. `projects` — проекти (`id`, `name`, `description`, `budget`, `start_date`, `is_archived`, `created_at`, `updated_at`)
2. `statuses` — статуси на задачите (`id`, `name`, `description`, `color`, `position`, `is_done`, `created_at`)
3. `users` — самостоятелна таблица за потребители (`id`, `full_name`, `email`, `role`, `avatar_url`, `is_active`, `created_at`)
4. `tasks` — задачи и подзадачи чрез `parent_task_id` (`id`, `title`, `description`, `project_id`, `status_id`, `parent_task_id`, `priority`, `estimated_hours`, `due_date`, `position`, `is_archived`, `created_at`, `updated_at`)
5. `tags` — тагове (`id`, `name`, `color`, `description`, `created_at`)
6. `task_tags` — междинна таблица M:N между `tasks` и `tags` (`task_id`, `tag_id`, `assigned_at`)
7. `task_assignments` — междинна таблица M:N между `tasks` и `users` (`task_id`, `user_id`, `assignment_role`, `allocated_hours`, `assigned_at`)
8. `resources` — логически прикачени ресурси към задачи (`id`, `task_id`, `name`, `resource_type`, `description`, `created_at`)
9. `files` — конкретни файлове/URL адреси към ресурс (`id`, `resource_id`, `file_name`, `file_url`, `file_size_kb`, `mime_type`, `uploaded_at`)

---

## 3. Отделни SQL файлове (`database/`)
- `database/01_schema.sql` — DDL схема с всички 9 таблици, ограничения и индекси.
- `database/02_seed_data.sql` — Примерни данни за всички 9 таблици.
- `database/03_stored_procedures.sql` — 5 съхранени процедури / функции:
  1. `sp_upsert_task` — INSERT / UPDATE с валидации на данните;
  2. `sp_archive_or_delete_task` — DELETE или soft delete / архивиране;
  3. `fn_project_workload_report` — справка с `JOIN` + `GROUP BY`;
  4. `sp_create_task_with_relations` — транзакция върху 2+ таблици (`tasks`, `task_assignments`, `task_tags`, `resources`, `files`) с явни `COMMIT` и `ROLLBACK` при грешка;
  5. `sp_get_user_task_metrics` *(OUT параметри)* и `fn_search_tasks_by_params` *(резултатен набор)* — търсене по параметри.
- `database/04_reports_and_queries.sql` — Документация на 9 логически различни SQL справки (с `JOIN`, без `SELECT *`, с филтри и сортиране), покриващи изисквания (a) многокритериално търсене, (b) вложени заявки, (c) диапазони от дати/стойности и (d) `GROUP BY` с агрегации.

---

## 4. Стартиране локално

### Стъпка 1: Създаване и инициализация на PostgreSQL базата
```bash
psql -U postgres -c "CREATE DATABASE taskmaster_uni;"
psql -U postgres -d taskmaster_uni -f database/01_schema.sql
psql -U postgres -d taskmaster_uni -f database/02_seed_data.sql
psql -U postgres -d taskmaster_uni -f database/03_stored_procedures.sql
```

### Стъпка 2: Конфигурация на `.env.local`
```bash
cp .env.example .env.local
```
Задайте вашия PostgreSQL connection string в `.env.local`:
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/taskmaster_uni
DATABASE_SSL=false
```

### Стъпка 3: Инсталация и стартиране на приложението
```bash
npm install
npm run dev
```
Отворете `http://localhost:3000`.
