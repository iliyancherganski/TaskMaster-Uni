-- ============================================================================
-- TaskMaster-Uni — Файл 3: Съхранени процедури и функции (PostgreSQL PL/pgSQL)
-- Изпълнява се след 01_schema.sql (и 02_seed_data.sql)
-- ============================================================================
-- ВАЖНО: Никъде не се използва SELECT * — всички колони са изброени явно.
--
-- Съответствие с изискванията по заданието (минимум 5 различни процедури):
--   [Процедура 1] sp_upsert_task                 -> Изискване 3.1: INSERT / UPDATE с валидации на данните
--   [Процедура 2] sp_archive_or_delete_task      -> Изискване 3.2: DELETE или soft delete / архивиране
--   [Процедура 3] fn_project_workload_report     -> Изискване 3.3: Справка с JOIN + GROUP BY
--   [Процедура 4] sp_create_task_with_relations  -> Изискване 3.4: Транзакция върху 2+ таблици с COMMIT и ROLLBACK при грешка
--   [Процедура 5a] sp_get_user_task_metrics      -> Изискване 3.5: Търсене по параметри с OUT параметри
--   [Процедура 5b] fn_search_tasks_by_params     -> Изискване 3.5: Търсене по параметри с резултатен набор
-- ============================================================================

-- ============================================================================
-- ПРОЦЕДУРА 1 (Изискване 3.1): INSERT / UPDATE на задача с пълни валидации
-- ============================================================================
CREATE OR REPLACE PROCEDURE sp_upsert_task(
    INOUT p_task_id         INTEGER,
    IN    p_title           VARCHAR(180),
    IN    p_description     TEXT,
    IN    p_project_id      INTEGER,
    IN    p_status_id       INTEGER,
    IN    p_parent_task_id  INTEGER,
    IN    p_priority        VARCHAR(20),
    IN    p_estimated_hours NUMERIC(6, 2),
    IN    p_due_date        DATE,
    IN    p_position        INTEGER,
    OUT   p_action_result   TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_project_archived BOOLEAN;
    v_parent_project   INTEGER;
    v_existing_count   INTEGER;
BEGIN
    -- Валидация 1: Заглавието не може да е празно или по-късо от 2 символа
    IF p_title IS NULL OR LENGTH(TRIM(p_title)) < 2 THEN
        RAISE EXCEPTION 'Невалидно заглавие: трябва да съдържа поне 2 символа.';
    END IF;

    -- Валидация 2: Проектът трябва да съществува и да не е архивиран
    SELECT p.is_archived
      INTO v_project_archived
      FROM projects p
     WHERE p.id = p_project_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Невалиден проект: проект с ID=% не съществува.', p_project_id;
    END IF;

    IF v_project_archived = TRUE THEN
        RAISE EXCEPTION 'Проект с ID=% е архивиран и не приема промени по задачи.', p_project_id;
    END IF;

    -- Валидация 3: Статусът трябва да съществува
    SELECT COUNT(s.id)
      INTO v_existing_count
      FROM statuses s
     WHERE s.id = p_status_id;

    IF v_existing_count = 0 THEN
        RAISE EXCEPTION 'Невалиден статус: статус с ID=% не съществува.', p_status_id;
    END IF;

    -- Валидация 4: Приоритетът трябва да е допустима стойност
    IF p_priority NOT IN ('low', 'medium', 'high', 'critical') THEN
        RAISE EXCEPTION 'Невалиден приоритет "%". Допустими: low, medium, high, critical.', p_priority;
    END IF;

    -- Валидация 5: Прогнозните часове трябва да са в интервала (0, 1000]
    IF p_estimated_hours IS NULL OR p_estimated_hours <= 0 OR p_estimated_hours > 1000 THEN
        RAISE EXCEPTION 'Прогнозните часове (%) трябва да са между 0.01 и 1000.', p_estimated_hours;
    END IF;

    -- Валидация 6: Ако има родителска задача, тя трябва да съществува, да е от същия проект и да не сочи към себе си
    IF p_parent_task_id IS NOT NULL THEN
        IF p_task_id IS NOT NULL AND p_parent_task_id = p_task_id THEN
            RAISE EXCEPTION 'Задачата не може да бъде родител сама на себе си.';
        END IF;

        SELECT t.project_id
          INTO v_parent_project
          FROM tasks t
         WHERE t.id = p_parent_task_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Родителска задача с ID=% не съществува.', p_parent_task_id;
        END IF;

        IF v_parent_project <> p_project_id THEN
            RAISE EXCEPTION 'Подзадачата трябва да принадлежи на същия проект (ID=%), както родителската задача.', v_parent_project;
        END IF;
    END IF;

    -- Изпълнение на INSERT или UPDATE
    IF p_task_id IS NULL THEN
        INSERT INTO tasks (
            title, description, project_id, status_id, parent_task_id,
            priority, estimated_hours, due_date, position
        )
        VALUES (
            TRIM(p_title),
            NULLIF(TRIM(COALESCE(p_description, '')), ''),
            p_project_id,
            p_status_id,
            p_parent_task_id,
            p_priority,
            p_estimated_hours,
            p_due_date,
            GREATEST(COALESCE(p_position, 0), 0)
        )
        RETURNING id INTO p_task_id;

        p_action_result := FORMAT('INSERT: Създадена е нова задача с ID=%s.', p_task_id);
    ELSE
        UPDATE tasks
           SET title           = TRIM(p_title),
               description     = NULLIF(TRIM(COALESCE(p_description, '')), ''),
               project_id      = p_project_id,
               status_id       = p_status_id,
               parent_task_id  = p_parent_task_id,
               priority        = p_priority,
               estimated_hours = p_estimated_hours,
               due_date        = p_due_date,
               position        = GREATEST(COALESCE(p_position, 0), 0),
               updated_at      = NOW()
         WHERE id = p_task_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Не е намерена задача с ID=% за обновяване.', p_task_id;
        END IF;

        p_action_result := FORMAT('UPDATE: Задача с ID=%s е обновена успешно.', p_task_id);
    END IF;
END;
$$;

-- ============================================================================
-- ПРОЦЕДУРА 2 (Изискване 3.2): DELETE или Soft Delete / Архивиране на задача
-- ============================================================================
CREATE OR REPLACE PROCEDURE sp_archive_or_delete_task(
    IN  p_task_id        INTEGER,
    IN  p_hard_delete    BOOLEAN,
    OUT p_affected_count INTEGER,
    OUT p_message        TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_task_title VARCHAR(180);
BEGIN
    SELECT t.title
      INTO v_task_title
      FROM tasks t
     WHERE t.id = p_task_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Задача с ID=% не съществува.', p_task_id;
    END IF;

    IF COALESCE(p_hard_delete, FALSE) = TRUE THEN
        -- Твърдо изтриване (каскадно изтрива подзадачи, task_tags, task_assignments, resources, files)
        DELETE FROM tasks
         WHERE id = p_task_id;

        GET DIAGNOSTICS p_affected_count = ROW_COUNT;
        p_message := FORMAT('HARD DELETE: Задача "%s" (ID=%s) и свързаните й записи бяха изтрити окончателно.', v_task_title, p_task_id);
    ELSE
        -- Меко изтриване / архивиране на задачата и директните й подзадачи
        UPDATE tasks
           SET is_archived = TRUE,
               updated_at  = NOW()
         WHERE id = p_task_id
            OR parent_task_id = p_task_id;

        GET DIAGNOSTICS p_affected_count = ROW_COUNT;
        p_message := FORMAT('SOFT DELETE (АРХИВ): Задача "%s" (ID=%s) и подзадачите й (%s записа) са архивирани.', v_task_title, p_task_id, p_affected_count);
    END IF;
END;
$$;

-- ============================================================================
-- ПРОЦЕДУРА / ФУНКЦИЯ 3 (Изискване 3.3): Справка с JOIN + GROUP BY
-- Връща агрегирана статистика за проектите, задачите, часовете и участниците.
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_project_workload_report(
    p_include_archived BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    project_id            INTEGER,
    project_name          VARCHAR(120),
    project_budget        NUMERIC(10, 2),
    project_is_archived   BOOLEAN,
    total_tasks           BIGINT,
    completed_tasks       BIGINT,
    overdue_tasks         BIGINT,
    total_estimated_hours NUMERIC(10, 2),
    avg_estimated_hours   NUMERIC(10, 2),
    assigned_members      BIGINT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        p.id                                                            AS project_id,
        p.name                                                          AS project_name,
        p.budget                                                        AS project_budget,
        p.is_archived                                                   AS project_is_archived,
        COUNT(DISTINCT t.id)                                            AS total_tasks,
        COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN t.id END)        AS completed_tasks,
        COUNT(DISTINCT CASE
            WHEN t.due_date IS NOT NULL
             AND t.due_date < CURRENT_DATE
             AND COALESCE(s.is_done, FALSE) = FALSE
            THEN t.id
        END)                                                            AS overdue_tasks,
        COALESCE(SUM(t.estimated_hours), 0.00)::NUMERIC(10, 2)          AS total_estimated_hours,
        COALESCE(ROUND(AVG(t.estimated_hours), 2), 0.00)::NUMERIC(10,2) AS avg_estimated_hours,
        COUNT(DISTINCT ta.user_id)                                      AS assigned_members
    FROM projects p
    LEFT JOIN tasks t
           ON t.project_id = p.id
          AND (p_include_archived = TRUE OR t.is_archived = FALSE)
    LEFT JOIN statuses s
           ON s.id = t.status_id
    LEFT JOIN task_assignments ta
           ON ta.task_id = t.id
    WHERE p_include_archived = TRUE OR p.is_archived = FALSE
    GROUP BY p.id, p.name, p.budget, p.is_archived
    ORDER BY total_estimated_hours DESC, p.name ASC;
$$;

-- ============================================================================
-- ПРОЦЕДУРА 4 (Изискване 3.4): Транзакция върху 2+ таблици с COMMIT и ROLLBACK
-- Атомарно създава запис в:
--   1) tasks
--   2) task_assignments (назначен потребител)
--   3) task_tags (таг към задачата)
--   4) resources + files (ако е подаден прикачен ресурс/файл)
-- При нарушаване на бизнес правило след първия запис (напр. несъществуващ или
-- неактивен потребител, невалиден таг или превишени часове) изпълнява явен
-- ROLLBACK, отменяйки всички промени; при успех изпълнява явен COMMIT.
-- ============================================================================
CREATE OR REPLACE PROCEDURE sp_create_task_with_relations(
    IN  p_title            VARCHAR(180),
    IN  p_description      TEXT,
    IN  p_project_id       INTEGER,
    IN  p_status_id        INTEGER,
    IN  p_priority         VARCHAR(20),
    IN  p_estimated_hours  NUMERIC(6, 2),
    IN  p_due_date         DATE,
    IN  p_user_id          INTEGER,
    IN  p_assignment_role  VARCHAR(30),
    IN  p_allocated_hours  NUMERIC(6, 2),
    IN  p_tag_id           INTEGER,
    IN  p_resource_name    VARCHAR(150),
    IN  p_file_url         VARCHAR(1000),
    IN  p_file_size_kb     INTEGER,
    OUT p_created_task_id  INTEGER,
    OUT p_tx_status        VARCHAR(20),
    OUT p_status_message   TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_user_active   BOOLEAN;
    v_tag_exists    INTEGER;
    v_proj_exists   INTEGER;
    v_status_exists INTEGER;
    v_resource_id   INTEGER;
BEGIN
    p_created_task_id := NULL;

    -- Предварителна проверка за проект и статус
    SELECT COUNT(p.id) INTO v_proj_exists FROM projects p WHERE p.id = p_project_id AND p.is_archived = FALSE;
    SELECT COUNT(s.id) INTO v_status_exists FROM statuses s WHERE s.id = p_status_id;

    IF v_proj_exists = 0 OR v_status_exists = 0 OR p_title IS NULL OR LENGTH(TRIM(p_title)) < 2 THEN
        ROLLBACK;
        p_tx_status := 'ROLLBACK';
        p_status_message := 'ROLLBACK: Невалидни основни данни за задачата (заглавие, активен проект или статус).';
        RETURN;
    END IF;

    IF p_priority NOT IN ('low', 'medium', 'high', 'critical') OR p_estimated_hours <= 0 THEN
        ROLLBACK;
        p_tx_status := 'ROLLBACK';
        p_status_message := 'ROLLBACK: Невалиден приоритет или прогнозни часове.';
        RETURN;
    END IF;

    -- СТЪПКА 1 (Таблица 1: tasks) — Вмъкване на задачата
    INSERT INTO tasks (
        title, description, project_id, status_id, priority, estimated_hours, due_date
    )
    VALUES (
        TRIM(p_title),
        NULLIF(TRIM(COALESCE(p_description, '')), ''),
        p_project_id,
        p_status_id,
        p_priority,
        p_estimated_hours,
        p_due_date
    )
    RETURNING id INTO p_created_task_id;

    -- СТЪПКА 2 (Таблица 2: task_assignments) — Валидация на потребителя и часовете
    SELECT u.is_active
      INTO v_user_active
      FROM users u
     WHERE u.id = p_user_id;

    IF NOT FOUND OR v_user_active = FALSE THEN
        ROLLBACK;
        p_created_task_id := NULL;
        p_tx_status := 'ROLLBACK';
        p_status_message := FORMAT(
            'ROLLBACK: Потребител с ID=%s не съществува или е неактивен. Записът в таблица tasks беше отменен!',
            p_user_id
        );
        RETURN;
    END IF;

    IF p_allocated_hours IS NULL OR p_allocated_hours <= 0 OR p_allocated_hours > (p_estimated_hours * 2) THEN
        ROLLBACK;
        p_created_task_id := NULL;
        p_tx_status := 'ROLLBACK';
        p_status_message := FORMAT(
            'ROLLBACK: Разпределените часове (%s ч.) превишават допустимия лимит (2x прогнозните часове = %s ч.). Транзакцията е отменена!',
            p_allocated_hours, p_estimated_hours * 2
        );
        RETURN;
    END IF;

    INSERT INTO task_assignments (task_id, user_id, assignment_role, allocated_hours)
    VALUES (
        p_created_task_id,
        p_user_id,
        COALESCE(NULLIF(TRIM(p_assignment_role), ''), 'assignee'),
        p_allocated_hours
    );

    -- СТЪПКА 3 (Таблица 3: task_tags) — Валидация и свързване на таг (ако е подаден)
    IF p_tag_id IS NOT NULL THEN
        SELECT COUNT(tg.id) INTO v_tag_exists FROM tags tg WHERE tg.id = p_tag_id;
        IF v_tag_exists = 0 THEN
            ROLLBACK;
            p_created_task_id := NULL;
            p_tx_status := 'ROLLBACK';
            p_status_message := FORMAT(
                'ROLLBACK: Таг с ID=%s не съществува. Записите в tasks и task_assignments бяха отменени!',
                p_tag_id
            );
            RETURN;
        END IF;

        INSERT INTO task_tags (task_id, tag_id)
        VALUES (p_created_task_id, p_tag_id);
    END IF;

    -- СТЪПКА 4 (Таблици 4 и 5: resources + files) — Опционален прикачен ресурс и файл
    IF p_resource_name IS NOT NULL AND LENGTH(TRIM(p_resource_name)) >= 2 THEN
        IF p_file_url IS NULL OR p_file_url !~* '^(https?://|/)' THEN
            ROLLBACK;
            p_created_task_id := NULL;
            p_tx_status := 'ROLLBACK';
            p_status_message := 'ROLLBACK: Невалиден URL на прикачения файл (трябва да започва с http://, https:// или /). Цялата транзакция е отменена!';
            RETURN;
        END IF;

        INSERT INTO resources (task_id, name, resource_type, description)
        VALUES (p_created_task_id, TRIM(p_resource_name), 'link', 'Добавен транзакционно чрез sp_create_task_with_relations')
        RETURNING id INTO v_resource_id;

        INSERT INTO files (resource_id, file_name, file_url, file_size_kb, mime_type)
        VALUES (
            v_resource_id,
            TRIM(p_resource_name),
            TRIM(p_file_url),
            GREATEST(COALESCE(p_file_size_kb, 0), 0),
            'text/uri-list'
        );
    END IF;

    -- Всички таблици са записани успешно -> явен COMMIT
    COMMIT;
    p_tx_status := 'COMMIT';
    p_status_message := FORMAT(
        'COMMIT: Задача ID=%s беше създадена успешно заедно с назначението, тага и ресурса в една атомарна транзакция.',
        p_created_task_id
    );
END;
$$;

-- ============================================================================
-- ПРОЦЕДУРА 5a (Изискване 3.5): Търсене по параметри с OUT параметри
-- ============================================================================
CREATE OR REPLACE PROCEDURE sp_get_user_task_metrics(
    IN  p_user_id          INTEGER,
    IN  p_priority         VARCHAR(20),
    OUT p_user_full_name   VARCHAR(100),
    OUT p_user_role        VARCHAR(30),
    OUT p_total_tasks      INTEGER,
    OUT p_completed_tasks  INTEGER,
    OUT p_total_alloc_hrs  NUMERIC(10, 2),
    OUT p_earliest_due     DATE
)
LANGUAGE plpgsql
AS $$
BEGIN
    SELECT u.full_name, u.role
      INTO p_user_full_name, p_user_role
      FROM users u
     WHERE u.id = p_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Потребител с ID=% не съществува.', p_user_id;
    END IF;

    SELECT
        COUNT(t.id)::INTEGER,
        COUNT(CASE WHEN s.is_done = TRUE THEN t.id END)::INTEGER,
        COALESCE(SUM(ta.allocated_hours), 0.00)::NUMERIC(10, 2),
        MIN(CASE WHEN COALESCE(s.is_done, FALSE) = FALSE THEN t.due_date END)
      INTO
        p_total_tasks,
        p_completed_tasks,
        p_total_alloc_hrs,
        p_earliest_due
      FROM task_assignments ta
      INNER JOIN tasks t
              ON t.id = ta.task_id
             AND t.is_archived = FALSE
      INNER JOIN statuses s
              ON s.id = t.status_id
     WHERE ta.user_id = p_user_id
       AND (p_priority IS NULL OR p_priority = '' OR t.priority = p_priority);
END;
$$;

-- ============================================================================
-- ФУНКЦИЯ 5b (Изискване 3.5): Търсене по параметри с резултатен набор (RETURNS TABLE)
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_search_tasks_by_params(
    p_keyword    TEXT DEFAULT NULL,
    p_project_id INTEGER DEFAULT NULL,
    p_status_id  INTEGER DEFAULT NULL,
    p_priority   VARCHAR(20) DEFAULT NULL,
    p_min_hours  NUMERIC(6, 2) DEFAULT NULL,
    p_max_hours  NUMERIC(6, 2) DEFAULT NULL
)
RETURNS TABLE (
    task_id         INTEGER,
    title           VARCHAR(180),
    project_name    VARCHAR(120),
    status_name     VARCHAR(60),
    status_color    VARCHAR(7),
    priority        VARCHAR(20),
    estimated_hours NUMERIC(6, 2),
    due_date        DATE,
    assignees_list  TEXT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        t.id                                                       AS task_id,
        t.title                                                    AS title,
        p.name                                                     AS project_name,
        s.name                                                     AS status_name,
        s.color                                                    AS status_color,
        t.priority                                                 AS priority,
        t.estimated_hours                                          AS estimated_hours,
        t.due_date                                                 AS due_date,
        COALESCE(STRING_AGG(DISTINCT u.full_name, ', '), 'Неразпределена') AS assignees_list
    FROM tasks t
    INNER JOIN projects p ON p.id = t.project_id
    INNER JOIN statuses s ON s.id = t.status_id
    LEFT JOIN task_assignments ta ON ta.task_id = t.id
    LEFT JOIN users u ON u.id = ta.user_id
    WHERE t.is_archived = FALSE
      AND (p_keyword IS NULL OR p_keyword = '' OR t.title ILIKE '%' || p_keyword || '%' OR COALESCE(t.description, '') ILIKE '%' || p_keyword || '%')
      AND (p_project_id IS NULL OR t.project_id = p_project_id)
      AND (p_status_id  IS NULL OR t.status_id  = p_status_id)
      AND (p_priority   IS NULL OR p_priority = '' OR t.priority = p_priority)
      AND (p_min_hours  IS NULL OR t.estimated_hours >= p_min_hours)
      AND (p_max_hours  IS NULL OR t.estimated_hours <= p_max_hours)
    GROUP BY t.id, t.title, p.name, s.name, s.color, t.priority, t.estimated_hours, t.due_date
    ORDER BY t.due_date ASC NULLS LAST, t.estimated_hours DESC;
$$;
