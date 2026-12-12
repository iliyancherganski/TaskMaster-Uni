-- ============================================================================
-- TaskMaster-Uni — Файл 2: Примерни данни (Seed Data)
-- Изпълнява се след 01_schema.sql
-- Паролата за всички примерни акаунти е: 123456 (хеширана със scrypt)
-- ============================================================================

BEGIN;

-- 1. Роли и динамични права (IDs: 1..5)
INSERT INTO roles (
    code, name, description,
    can_manage_users, can_manage_projects, can_edit_tasks, can_view_reports
) VALUES
    ('admin',       'Administrator', 'Пълни права: потребители, роли, проекти, статуси, задачи и справки', TRUE,  TRUE,  TRUE,  TRUE),
    ('team_lead',   'Team Lead',     'Управление на проекти, статуси, задачи, тагове, умения и справки',  FALSE, TRUE,  TRUE,  TRUE),
    ('developer',   'Developer',     'Създаване, редакция и местене на задачи, прикачване на файлове и справки', FALSE, FALSE, TRUE,  TRUE),
    ('qa_engineer', 'QA Engineer',   'Тестване, редакция и промяна на статуси на задачи и достъп до справки',    FALSE, FALSE, TRUE,  TRUE),
    ('viewer',      'Viewer',        'Преглед на таблото и справките; редакция само на назначени задачи',        FALSE, FALSE, FALSE, TRUE);

-- 2. Умения / Skills (IDs: 1..6)
INSERT INTO skills (name, color) VALUES
    ('Frontend', '#ec4899'),
    ('Backend',  '#3b82f6'),
    ('QA',       '#10b981'),
    ('DB',       '#8b5cf6'),
    ('Designer', '#f59e0b'),
    ('DevOps',   '#06b6d4');

-- 3. Потребители (самостоятелна таблица users, парола за всички: 123456)
-- IDs: 1..7 (ID=7 е неактивен за демонстрация на ROLLBACK в sp_create_task_with_relations)
INSERT INTO users (first_name, last_name, email, phone, password_hash, role_id, avatar_url, is_active) VALUES
    ('Илиян',   'Чергански', 'admin@taskmaster.uni',  '+359 888 100 001',
     'taskmasteruni2026salt:367c49a9d2a4faa6079f3d113e1a3f016d9c3023e25a4a60aa8887d3f9f08540be32eda8333191436d9e052638babc50853455715f798a42808a89f117f8e082',
     1, NULL, TRUE),
    ('Мария',   'Георгиева', 'lead@taskmaster.uni',   '+359 888 100 002',
     'taskmasteruni2026salt:367c49a9d2a4faa6079f3d113e1a3f016d9c3023e25a4a60aa8887d3f9f08540be32eda8333191436d9e052638babc50853455715f798a42808a89f117f8e082',
     2, NULL, TRUE),
    ('Петър',   'Димитров',  'dev@taskmaster.uni',    '+359 888 100 003',
     'taskmasteruni2026salt:367c49a9d2a4faa6079f3d113e1a3f016d9c3023e25a4a60aa8887d3f9f08540be32eda8333191436d9e052638babc50853455715f798a42808a89f117f8e082',
     3, NULL, TRUE),
    ('Елена',   'Николова',  'elena@taskmaster.uni',  '+359 888 100 004',
     'taskmasteruni2026salt:367c49a9d2a4faa6079f3d113e1a3f016d9c3023e25a4a60aa8887d3f9f08540be32eda8333191436d9e052638babc50853455715f798a42808a89f117f8e082',
     3, NULL, TRUE),
    ('Георги',  'Стоянов',   'qa@taskmaster.uni',     '+359 888 100 005',
     'taskmasteruni2026salt:367c49a9d2a4faa6079f3d113e1a3f016d9c3023e25a4a60aa8887d3f9f08540be32eda8333191436d9e052638babc50853455715f798a42808a89f117f8e082',
     4, NULL, TRUE),
    ('Анна',    'Тодорова',  'viewer@taskmaster.uni', '+359 888 100 006',
     'taskmasteruni2026salt:367c49a9d2a4faa6079f3d113e1a3f016d9c3023e25a4a60aa8887d3f9f08540be32eda8333191436d9e052638babc50853455715f798a42808a89f117f8e082',
     5, NULL, TRUE),
    ('Стефан',  'Колев',     'stefan@taskmaster.uni', '+359 888 100 007',
     'taskmasteruni2026salt:367c49a9d2a4faa6079f3d113e1a3f016d9c3023e25a4a60aa8887d3f9f08540be32eda8333191436d9e052638babc50853455715f798a42808a89f117f8e082',
     3, NULL, FALSE);

-- 4. Връзки потребители <-> умения (user_skills, M:N)
INSERT INTO user_skills (user_id, skill_id) VALUES
    (1, 2), (1, 4), (1, 6), -- Илиян: Backend, DB, DevOps
    (2, 1), (2, 2), (2, 4), -- Мария: Frontend, Backend, DB
    (3, 2), (3, 4),         -- Петър: Backend, DB
    (4, 1), (4, 5),         -- Елена: Frontend, Designer
    (5, 3), (5, 4),         -- Георги: QA, DB
    (6, 5);                 -- Анна: Designer

-- 5. Статуси (Kanban колони)
INSERT INTO statuses (name, description, color, position, is_done) VALUES
    ('Backlog',     'Задачи за планиране и приоритизиране',     '#64748b', 0, FALSE),
    ('To Do',       'Готови за започване от екипа',             '#3b82f6', 1, FALSE),
    ('In Progress', 'Задачи в активна разработка',              '#f59e0b', 2, FALSE),
    ('In Review',   'Преглед на кода и тестване',               '#8b5cf6', 3, FALSE),
    ('Done',        'Завършени и потвърдени задачи',            '#10b981', 4, TRUE);

-- 6. Проекти
INSERT INTO projects (name, description, start_date, is_archived) VALUES
    ('Университетски портал 2.0',
     'Модернизация на студентската информационна система и модула за оценки.',
     CURRENT_DATE - INTERVAL '45 days', FALSE),
    ('Мобилно приложение за библиотека',
     'Android/iOS клиент за резервация и проследяване на заемани книги.',
     CURRENT_DATE - INTERVAL '30 days', FALSE),
    ('Аналитично табло за продажби',
     'BI модул с директни PostgreSQL справки, агрегации и експорт.',
     CURRENT_DATE - INTERVAL '15 days', FALSE),
    ('Наследена миграция 2024',
     'Приключен и архивиран проект за пренос на данни.',
     CURRENT_DATE - INTERVAL '180 days', TRUE);

-- 7. Тагове
INSERT INTO tags (name, color) VALUES
    ('Backend',       '#3b82f6'),
    ('Database',      '#8b5cf6'),
    ('Frontend',      '#ec4899'),
    ('Bug',           '#ef4444'),
    ('Performance',   '#f59e0b'),
    ('Documentation', '#10b981');

-- 8. Основни задачи (parent_task_id IS NULL) — IDs: 1..12
INSERT INTO tasks (
    title, description, project_id, status_id, parent_task_id,
    budget_eur, due_date, position, is_archived
) VALUES
    ('Проектиране на 3NF релационна схема',
     'Изготвяне на ER диаграма, нормализация до 3NF и дефиниране на ограничения.',
     1, 5, NULL, 1200.00, CURRENT_DATE - INTERVAL '10 days', 0, FALSE),

    ('Реализация на API слой с чисти SQL заявки',
     'Замяна на ORM-а с node-postgres (pg) и параметризирани заявки без SELECT *.',
     1, 3, NULL, 2500.00, CURRENT_DATE + INTERVAL '3 days', 0, FALSE),

    ('Създаване на съхранени процедури и транзакции',
     'Написване на 5 съхранени процедури с валидации, soft delete и COMMIT/ROLLBACK.',
     1, 3, NULL, 1800.00, CURRENT_DATE + INTERVAL '5 days', 1, FALSE),

    ('Оптимизация на бавна заявка за студентски протоколи',
     'Добавяне на композитни индекси и анализ с EXPLAIN ANALYZE.',
     1, 4, NULL, 900.00, CURRENT_DATE - INTERVAL '2 days', 0, FALSE),

    ('Ръководство за инсталация и SQL документация',
     'Описване на скриптовете за стартиране и бизнес правилата.',
     1, 1, NULL, 450.00, CURRENT_DATE + INTERVAL '14 days', 0, FALSE),

    ('UI дизайн на каталога с книги',
     'Подготовка на екрани за търсене, филтриране по жанр и детайли за книга.',
     2, 5, NULL, 1100.00, CURRENT_DATE - INTERVAL '5 days', 1, FALSE),

    ('Търсачка с многокритериално филтриране',
     'Реализация на търсене по автор, ISBN, година и наличност.',
     2, 2, NULL, 1600.00, CURRENT_DATE + INTERVAL '7 days', 0, FALSE),

    ('Поправка на грешка при изчисление на просрочени дни',
     'Датите в часова зона UTC+2 причиняват разминаване с 1 ден.',
     2, 3, NULL, 600.00, CURRENT_DATE - INTERVAL '1 day', 2, FALSE),

    ('Нотификации за наближаващ срок за връщане',
     'Изпращане на напомняне 3 дни преди крайната дата.',
     2, 2, NULL, 750.00, CURRENT_DATE + INTERVAL '11 days', 1, FALSE),

    ('Справка за оборот и натовареност по месеци',
     'GROUP BY агрегации с COUNT и HAVING филтри.',
     3, 4, NULL, 1400.00, CURRENT_DATE + INTERVAL '2 days', 1, FALSE),

    ('Филтри по времеви диапазон и размер на файлове',
     'Динамичен BETWEEN филтър по дати и стойности в потребителския интерфейс.',
     3, 2, NULL, 850.00, CURRENT_DATE + INTERVAL '9 days', 2, FALSE),

    ('Стар експорт към XML (архивирана)',
     'Отпаднало изискване, архивирано чрез съхранена процедура.',
     3, 1, NULL, 300.00, CURRENT_DATE - INTERVAL '20 days', 1, TRUE);

-- 9. Подзадачи (parent_task_id сочи към родителски задачи 1, 2, 3, 7, 10) — IDs: 13..18
INSERT INTO tasks (
    title, description, project_id, status_id, parent_task_id,
    budget_eur, due_date, position, is_archived
) VALUES
    ('Проверка на 2NF и 3NF зависимости',
     'Ревизия на междинните таблици task_tags и task_assignments.',
     1, 5, 1, 400.00, CURRENT_DATE - INTERVAL '12 days', 0, FALSE),

    ('Параметризирани CRUD маршрути за Tasks и Projects',
     'Всички заявки използват $1, $2 плейсхолдъри за защита от SQL Injection.',
     1, 5, 2, 900.00, CURRENT_DATE + INTERVAL '1 day', 0, FALSE),

    ('Тестване на ROLLBACK сценарий при невалиден потребител',
     'Верификация, че при грешка втората таблица отменя записа в tasks.',
     1, 3, 3, 500.00, CURRENT_DATE + INTERVAL '4 days', 0, FALSE),

    ('Индекс върху due_date колоната',
     'Ускоряване на справките по диапазон от дати.',
     1, 2, 3, 450.00, CURRENT_DATE + INTERVAL '6 days', 1, FALSE),

    ('Компонент за сортиране на резултатите в таблица',
     'Поддръжка на ASC и DESC сортиране по избрана колона.',
     2, 2, 7, 600.00, CURRENT_DATE + INTERVAL '8 days', 0, FALSE),

    ('Визуализация на SQL заявката в интерфейса',
     'Бутон за преглед на точната изпълнена SQL заявка без SELECT *.',
     3, 4, 10, 500.00, CURRENT_DATE + INTERVAL '2 days', 0, FALSE);

-- 10. Връзки задачи <-> тагове (task_tags)
INSERT INTO task_tags (task_id, tag_id) VALUES
    (1, 2), (1, 6),
    (2, 1), (2, 2),
    (3, 2), (3, 1),
    (4, 2), (4, 5),
    (5, 6),
    (6, 3),
    (7, 1), (7, 3),
    (8, 4), (8, 1),
    (9, 1),
    (10, 2), (10, 5),
    (11, 3), (11, 2),
    (13, 2),
    (14, 1),
    (15, 2), (15, 4),
    (16, 5),
    (17, 3),
    (18, 3), (18, 6);

-- 11. Назначения на потребители към задачи (task_assignments)
INSERT INTO task_assignments (task_id, user_id, assignment_role) VALUES
    (1,  1, 'owner'),
    (1,  2, 'assignee'),
    (2,  2, 'owner'),
    (2,  3, 'assignee'),
    (3,  1, 'owner'),
    (3,  2, 'reviewer'),
    (4,  3, 'owner'),
    (4,  5, 'reviewer'),
    (6,  4, 'owner'),
    (7,  3, 'owner'),
    (7,  4, 'assignee'),
    (8,  2, 'owner'),
    (8,  5, 'reviewer'),
    (10, 1, 'owner'),
    (10, 3, 'assignee'),
    (11, 4, 'owner'),
    (11, 2, 'assignee'),
    (13, 1, 'assignee'),
    (14, 2, 'assignee'),
    (15, 5, 'reviewer'),
    (17, 4, 'assignee'),
    (18, 3, 'assignee');

-- 12. Прикачени ресурси към задачи (resources)
INSERT INTO resources (task_id, name, resource_type, description, display_width_pct) VALUES
    (1,  'ER диаграма на базата от данни',       'image', 'Финална схема в 3NF с всички ключове и връзки', 100),
    (1,  'Спецификация на ограниченията',        'file',  'Таблица с PK, FK, UNIQUE и CHECK правила',      100),
    (2,  'Документация на node-postgres (pg)',   'link',  'Официално ръководство за параметризирани заявки', 100),
    (3,  'Тестови сценарии за транзакции',       'file',  'Случаи за COMMIT и ROLLBACK при грешки',        100),
    (4,  'EXPLAIN ANALYZE лог преди/след',       'file',  'Сравнение на плановете за изпълнение',          100),
    (6,  'Макет на библиотечния каталог',        'image', 'UI прототип за мобилен изглед',                 75),
    (10, 'Спецификация на аналитичните справки', 'file',  'Описание на аналитичните справки',              100);

-- 13. Конкретни файлове към ресурсите (files)
INSERT INTO files (resource_id, file_name, file_url, file_size_kb, mime_type) VALUES
    (1, 'er_diagram_3nf.png',         'https://cdn.taskmaster.uni/docs/er_diagram_3nf.png',         640,  'image/png'),
    (1, 'er_diagram_vector.svg',      'https://cdn.taskmaster.uni/docs/er_diagram_vector.svg',      185,  'image/svg+xml'),
    (2, 'db_constraints_spec.pdf',    'https://cdn.taskmaster.uni/docs/db_constraints_spec.pdf',    420,  'application/pdf'),
    (3, 'node-postgres-queries.html', 'https://node-postgres.com/features/queries',                 45,   'text/html'),
    (4, 'transaction_test_cases.pdf', 'https://cdn.taskmaster.uni/docs/transaction_test_cases.pdf', 310,  'application/pdf'),
    (5, 'explain_plans_bundle.zip',   'https://cdn.taskmaster.uni/docs/explain_plans_bundle.zip',   1480, 'application/zip'),
    (6, 'library_catalog_ui.png',     'https://cdn.taskmaster.uni/docs/library_catalog_ui.png',     920,  'image/png'),
    (7, 'sql_reports_spec.pdf',       'https://cdn.taskmaster.uni/docs/sql_reports_spec.pdf',       530,  'application/pdf');

COMMIT;
