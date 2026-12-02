-- ============================================================================
-- TaskMaster-Uni — Файл 2: Примерни данни (Seed Data)
-- Изпълнява се след 01_schema.sql
-- ============================================================================

BEGIN;

-- 1. Статуси (Kanban колони)
INSERT INTO statuses (name, description, color, position, is_done) VALUES
    ('Backlog',     'Задачи за планиране и приоритизиране',     '#64748b', 0, FALSE),
    ('To Do',       'Готови за започване от екипа',             '#3b82f6', 1, FALSE),
    ('In Progress', 'Задачи в активна разработка',              '#f59e0b', 2, FALSE),
    ('In Review',   'Преглед на кода и тестване',               '#8b5cf6', 3, FALSE),
    ('Done',        'Завършени и потвърдени задачи',            '#10b981', 4, TRUE);

-- 2. Потребители (самостоятелна таблица users, без auth.users)
INSERT INTO users (full_name, email, role, avatar_url, is_active) VALUES
    ('Илиян Чергански',  'iliyan@taskmaster.uni',   'manager',   NULL, TRUE),
    ('Мария Георгиева',  'maria@taskmaster.uni',    'developer', NULL, TRUE),
    ('Петър Димитров',   'petar@taskmaster.uni',    'developer', NULL, TRUE),
    ('Елена Николова',   'elena@taskmaster.uni',    'designer',  NULL, TRUE),
    ('Георги Стоянов',   'georgi@taskmaster.uni',   'qa',        NULL, TRUE),
    ('Стефан Колев',     'stefan@taskmaster.uni',   'admin',     NULL, FALSE);

-- 3. Проекти
INSERT INTO projects (name, description, budget, start_date, is_archived) VALUES
    ('Университетски портал 2.0',
     'Модернизация на студентската информационна система и модула за оценки.',
     18500.00, CURRENT_DATE - INTERVAL '45 days', FALSE),
    ('Мобилно приложение за библиотека',
     'Android/iOS клиент за резервация и проследяване на заемани книги.',
     12000.00, CURRENT_DATE - INTERVAL '30 days', FALSE),
    ('Аналитично табло за продажби',
     'BI модул с директни PostgreSQL справки, агрегации и експорт.',
     9500.00,  CURRENT_DATE - INTERVAL '15 days', FALSE),
    ('Наследена миграция 2024',
     'Приключен и архивиран проект за пренос на данни.',
     4200.00,  CURRENT_DATE - INTERVAL '180 days', TRUE);

-- 4. Тагове (заместват TaskTypes)
INSERT INTO tags (name, color, description) VALUES
    ('Backend',       '#3b82f6', 'Сървърна логика и API маршрути'),
    ('Database',      '#8b5cf6', 'SQL схема, индекси и съхранени процедури'),
    ('Frontend',      '#ec4899', 'Потребителски интерфейс и компоненти'),
    ('Bug',           '#ef4444', 'Дефекти и грешки за отстраняване'),
    ('Performance',   '#f59e0b', 'Оптимизация на заявки и бързодействие'),
    ('Documentation', '#10b981', 'Техническа и потребителска документация');

-- 5. Основни задачи (parent_task_id IS NULL)
-- IDs: 1..12
INSERT INTO tasks (
    title, description, project_id, status_id, parent_task_id,
    priority, estimated_hours, due_date, position, is_archived
) VALUES
    -- Проект 1: Университетски портал 2.0
    ('Проектиране на 3NF релационна схема',
     'Изготвяне на ER диаграма, нормализация до 3NF и дефиниране на ограничения.',
     1, 5, NULL, 'high', 12.00, CURRENT_DATE - INTERVAL '10 days', 0, FALSE),

    ('Реализация на API слой с чисти SQL заявки',
     'Замяна на ORM-а с node-postgres (pg) и параметризирани заявки без SELECT *.',
     1, 3, NULL, 'critical', 18.00, CURRENT_DATE + INTERVAL '3 days', 0, FALSE),

    ('Създаване на съхранени процедури и транзакции',
     'Написване на 5 съхранени процедури с валидации, soft delete и COMMIT/ROLLBACK.',
     1, 3, NULL, 'high', 14.50, CURRENT_DATE + INTERVAL '5 days', 1, FALSE),

    ('Оптимизация на бавна заявка за студентски протоколи',
     'Добавяне на композитни индекси и анализ с EXPLAIN ANALYZE.',
     1, 4, NULL, 'high', 8.00, CURRENT_DATE - INTERVAL '2 days', 0, FALSE),

    ('Ръководство за инсталация и SQL документация',
     'Описване на скриптовете за стартиране и бизнес правилата.',
     1, 1, NULL, 'low', 4.00, CURRENT_DATE + INTERVAL '14 days', 0, FALSE),

    -- Проект 2: Мобилно приложение за библиотека
    ('UI дизайн на каталога с книги',
     'Подготовка на екрани за търсене, филтриране по жанр и детайли за книга.',
     2, 5, NULL, 'medium', 10.00, CURRENT_DATE - INTERVAL '5 days', 1, FALSE),

    ('Търсачка с многокритериално филтриране',
     'Реализация на търсене по автор, ISBN, година и наличност.',
     2, 2, NULL, 'high', 16.00, CURRENT_DATE + INTERVAL '7 days', 0, FALSE),

    ('Поправка на грешка при изчисление на просрочени дни',
     'Датите в часова зона UTC+2 причиняват разминаване с 1 ден.',
     2, 3, NULL, 'critical', 6.50, CURRENT_DATE - INTERVAL '1 day', 2, FALSE),

    ('Нотификации за наближаващ срок за връщане',
     'Изпращане на напомняне 3 дни преди крайната дата.',
     2, 2, NULL, 'medium', 7.00, CURRENT_DATE + INTERVAL '11 days', 1, FALSE),

    -- Проект 3: Аналитично табло за продажби
    ('Справка за оборот и натовареност по месеци',
     'GROUP BY агрегации с SUM, AVG, COUNT и HAVING филтри.',
     3, 4, NULL, 'high', 11.00, CURRENT_DATE + INTERVAL '2 days', 1, FALSE),

    ('Филтри по ценови и времеви диапазон',
     'Динамичен BETWEEN филтър по дати и стойности в потребителския интерфейс.',
     3, 2, NULL, 'medium', 9.00, CURRENT_DATE + INTERVAL '9 days', 2, FALSE),

    -- Архивирана задача (soft deleted) за демонстрация на is_archived
    ('Стар експорт към XML (архивирана)',
     'Отпаднало изискване, архивирано чрез съхранена процедура.',
     3, 1, NULL, 'low', 3.00, CURRENT_DATE - INTERVAL '20 days', 1, TRUE);

-- 6. Подзадачи (parent_task_id сочи към родителски задачи 1, 2, 3, 7, 10)
-- IDs: 13..18
INSERT INTO tasks (
    title, description, project_id, status_id, parent_task_id,
    priority, estimated_hours, due_date, position, is_archived
) VALUES
    ('Проверка на 2NF и 3NF зависимости',
     'Ревизия на междинните таблици task_tags и task_assignments.',
     1, 5, 1, 'medium', 3.50, CURRENT_DATE - INTERVAL '12 days', 0, FALSE),

    ('Параметризирани CRUD маршрути за Tasks и Projects',
     'Всички заявки използват $1, $2 плейсхолдъри за защита от SQL Injection.',
     1, 5, 2, 'high', 6.00, CURRENT_DATE + INTERVAL '1 day', 0, FALSE),

    ('Тестване на ROLLBACK сценарий при невалиден потребител',
     'Верификация, че при грешка втората таблица отменя записа в tasks.',
     1, 3, 3, 'high', 4.50, CURRENT_DATE + INTERVAL '4 days', 0, FALSE),

    ('Индекс върху due_date и priority колоните',
     'Ускоряване на справките по диапазон от дати.',
     1, 2, 3, 'medium', 2.50, CURRENT_DATE + INTERVAL '6 days', 1, FALSE),

    ('Компонент за сортиране на резултатите в таблица',
     'Поддръжка на ASC и DESC сортиране по избрана колона.',
     2, 2, 7, 'medium', 5.00, CURRENT_DATE + INTERVAL '8 days', 0, FALSE),

    ('Визуализация на SQL заявката в интерфейса',
     'Бутон за преглед на точната изпълнена SQL заявка без SELECT *.',
     3, 4, 10, 'low', 3.00, CURRENT_DATE + INTERVAL '2 days', 0, FALSE);

-- 7. Връзки задачи <-> тагове (task_tags)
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

-- 8. Назначения на потребители към задачи (task_assignments)
-- Забележка: задачи 5 и 9 умишлено са оставени без назначен потребител,
-- за да се демонстрира справка #6 (неразпределени задачи с NOT EXISTS).
INSERT INTO task_assignments (task_id, user_id, assignment_role, allocated_hours) VALUES
    (1,  1, 'owner',    6.00),
    (1,  2, 'assignee', 6.00),
    (2,  2, 'owner',    10.00),
    (2,  3, 'assignee', 8.00),
    (3,  1, 'owner',    8.50),
    (3,  2, 'reviewer', 4.00),
    (4,  3, 'owner',    5.00),
    (4,  5, 'reviewer', 3.00),
    (6,  4, 'owner',    10.00),
    (7,  3, 'owner',    9.00),
    (7,  4, 'assignee', 5.00),
    (8,  2, 'owner',    4.50),
    (8,  5, 'reviewer', 2.00),
    (10, 1, 'owner',    6.00),
    (10, 3, 'assignee', 5.00),
    (11, 4, 'owner',    5.00),
    (11, 2, 'assignee', 4.00),
    (13, 1, 'assignee', 3.50),
    (14, 2, 'assignee', 6.00),
    (15, 5, 'reviewer', 4.50),
    (17, 4, 'assignee', 5.00),
    (18, 3, 'assignee', 3.00);

-- 9. Прикачени ресурси към задачи (resources)
INSERT INTO resources (task_id, name, resource_type, description) VALUES
    (1,  'ER диаграма на базата от данни',       'image',    'Финална схема в 3NF с всички ключове и връзки'),
    (1,  'Спецификация на ограниченията',        'document', 'Таблица с PK, FK, UNIQUE и CHECK правила'),
    (2,  'Документация на node-postgres (pg)',   'link',     'Официално ръководство за параметризирани заявки'),
    (3,  'Тестови сценарии за транзакции',       'document', 'Случаи за COMMIT и ROLLBACK при грешки'),
    (4,  'EXPLAIN ANALYZE лог преди/след',       'archive',  'Сравнение на плановете за изпълнение'),
    (6,  'Макет на библиотечния каталог',        'image',    'UI прототип за мобилен изглед'),
    (10, 'Спецификация на аналитичните справки', 'document', 'Описание на 8-те задължителни справки');

-- 10. Конкретни файлове към ресурсите (files)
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
