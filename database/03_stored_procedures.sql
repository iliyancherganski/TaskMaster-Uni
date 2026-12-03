-- ============================================================================
-- TaskMaster-Uni — Файл 3: Съхранени процедури и функции (PostgreSQL PL/pgSQL)
-- Изпълнява се след 01_schema.sql (и 02_seed_data.sql)
-- ============================================================================
-- ВАЖНО: Никъде не се използва SELECT * — всички колони са изброени явно.
--
-- Съответствие с изискванията по заданието (минимум 5 различни процедури):
--   [Процедура 1]  sp_upsert_task                 -> Изискване 3.1: INSERT / UPDATE с валидации на данните
--   [Процедура 2]  sp_archive_or_delete_task      -> Изискване 3.2: DELETE или soft delete / архивиране
--   [Процедура 3]  fn_project_workload_report     -> Изискване 3.3: Справка с JOIN + GROUP BY
--   [Процедура 4]  sp_create_task_with_relations  -> Изискване 3.4: Транзакция върху 2+ таблици с COMMIT и ROLLBACK при грешка
--   [Процедура 5a] sp_get_user_task_metrics       -> Изискване 3.5: Търсене по параметри с OUT параметри
--   [Процедура 5b] fn_search_tasks_by_params      -> Изискване 3.5: Търсене по параметри с резултатен набор
-- ============================================================================

-- Безопасно изчистване на предишни версии/претоварени сигнатури при повторно пускане
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT p.oid::regprocedure AS sig, p.prokind
          FROM pg_proc p
          JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = current_schema()
           AND p.proname IN (
               'sp_upsert_task',
               'sp_update_task_budget',
               'sp_archive_or_delete_task',
               'fn_project_workload_report',
               'sp_create_task_with_relations',
               'sp_get_user_task_metrics',
               'fn_search_tasks_by_params'
           )
    LOOP
        IF r.prokind = 'p' THEN
            EXECUTE 'DROP PROCEDURE IF EXISTS ' || r.sig || ' CASCADE';
        ELSE
            EXECUTE 'DROP FUNCTION IF EXISTS ' || r.sig || ' CASCADE';
        END IF;
    END LOOP;
END;
$$;

-- ============================================================================
-- ПРОЦЕДУРА 1 (Изискване 3.1): INSERT / UPDATE на задача с пълни валидации
-- ============================================================================
CREATE OR REPLACE PROCEDURE sp_upsert_task(
    INOUT p_task_id        INTEGER,
    IN    p_title          VARCHAR(180),
    IN    p_description    TEXT,
    IN    p_project_id     INTEGER,
    IN    p_status_id      INTEGER,
    IN    p_parent_task_id INTEGER,
    IN    p_budget_eur     NUMERIC(10, 2),
    IN    p_due_date       DATE,
    IN    p_position       INTEGER,
    OUT   p_action_result  TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_project_archived    BOOLEAN;
    v_parent_project      INTEGER;
    v_parent_budget       NUMERIC(10, 2);
    v_other_subtasks_sum  NUMERIC(10, 2);
    v_own_subtasks_sum    NUMERIC(10, 2);
    v_own_subtasks_count  INTEGER;
    v_existing_count      INTEGER;
    v_budget              NUMERIC(10, 2);
BEGIN
    v_budget := COALESCE(p_budget_eur, 0.00);

    -- Валидация 1: Заглавието не може да е празно или по-късо от 2 символа
    IF p_title IS NULL OR LENGTH(TRIM(p_title)) < 2 THEN
        RAISE EXCEPTION 'Невалидно заглавие: трябва да съдържа поне 2 символа.';
    END IF;

    -- Валидация 2: Бюджетът не може да е отрицателен
    IF v_budget < 0 THEN
        RAISE EXCEPTION 'Невалиден бюджет (€%): бюджетът не може да е отрицателно число.', v_budget;
    END IF;

    -- Валидация 3: Проектът трябва да съществува и да не е архивиран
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

    -- Валидация 4: Статусът трябва да съществува
    SELECT COUNT(s.id)
      INTO v_existing_count
      FROM statuses s
     WHERE s.id = p_status_id;

    IF v_existing_count = 0 THEN
        RAISE EXCEPTION 'Невалиден статус: статус с ID=% не съществува.', p_status_id;
    END IF;

    -- Валидация 5: Позицията не може да е отрицателна
    IF p_position IS NOT NULL AND p_position < 0 THEN
        RAISE EXCEPTION 'Позицията (%) не може да бъде отрицателно число.', p_position;
    END IF;

    -- Валидация 6: Ако има родителска задача -> проверка за проект, цикъл и бюджет
    -- Сумата на бюджетите на всички подзадачи (останалите + текущата) трябва да е СТРОГО < бюджета на родителя!
    IF p_parent_task_id IS NOT NULL THEN
        IF p_task_id IS NOT NULL AND p_parent_task_id = p_task_id THEN
            RAISE EXCEPTION 'Задачата не може да бъде родител сама на себе си.';
        END IF;

        SELECT t.project_id, t.budget_eur
          INTO v_parent_project, v_parent_budget
          FROM tasks t
         WHERE t.id = p_parent_task_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Родителска задача с ID=% не съществува.', p_parent_task_id;
        END IF;

        IF v_parent_project <> p_project_id THEN
            RAISE EXCEPTION 'Подзадачата трябва да принадлежи на същия проект (ID=%), както родителската задача.', v_parent_project;
        END IF;

        SELECT COALESCE(SUM(st.budget_eur), 0.00)
          INTO v_other_subtasks_sum
          FROM tasks st
         WHERE st.parent_task_id = p_parent_task_id
           AND st.is_archived = FALSE
           AND (p_task_id IS NULL OR st.id <> p_task_id);

        IF (v_other_subtasks_sum + v_budget) > v_parent_budget THEN
            RAISE EXCEPTION 'Надвишен бюджет! Сумата на подзадачите (€% други + €% текуща = €%) трябва да е по-малка или равна от бюджета на родителската задача (€%).',
                v_other_subtasks_sum, v_budget, (v_other_subtasks_sum + v_budget), v_parent_budget;
        END IF;
    END IF;

    -- Валидация 7: При редакция на родителска задача -> новият й бюджет трябва да е > сумата на подзадачите й
    IF p_task_id IS NOT NULL THEN
        SELECT COUNT(st.id), COALESCE(SUM(st.budget_eur), 0.00)
          INTO v_own_subtasks_count, v_own_subtasks_sum
          FROM tasks st
         WHERE st.parent_task_id = p_task_id
           AND st.is_archived = FALSE;

        IF v_own_subtasks_count > 0 AND v_budget <= v_own_subtasks_sum THEN
            RAISE EXCEPTION 'Бюджетът на родителската задача (€%) трябва да е строго по-голям от сумата на подзадачите й (€%).',
                v_budget, v_own_subtasks_sum;
        END IF;
    END IF;

    -- Изпълнение на INSERT или UPDATE
    IF p_task_id IS NULL THEN
        INSERT INTO tasks (
            title, description, project_id, status_id, parent_task_id, budget_eur, due_date, position
        )
        VALUES (
            TRIM(p_title),
            NULLIF(TRIM(COALESCE(p_description, '')), ''),
            p_project_id,
            p_status_id,
            p_parent_task_id,
            v_budget,
            p_due_date,
            COALESCE(p_position, 0)
        )
        RETURNING id INTO p_task_id;

        p_action_result := FORMAT('INSERT: Създадена е нова задача с ID=%s (бюджет €%s).', p_task_id, v_budget);
    ELSE
        UPDATE tasks
           SET title          = TRIM(p_title),
               description    = NULLIF(TRIM(COALESCE(p_description, '')), ''),
               project_id     = p_project_id,
               status_id      = p_status_id,
               parent_task_id = p_parent_task_id,
               budget_eur     = v_budget,
               due_date       = p_due_date,
               position       = COALESCE(p_position, 0),
               updated_at     = NOW()
         WHERE id = p_task_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Не е намерена задача с ID=% за обновяване.', p_task_id;
        END IF;

        p_action_result := FORMAT('UPDATE: Задача с ID=%s е обновена успешно (бюджет €%s).', p_task_id, v_budget);
    END IF;
END;
$$;

-- ============================================================================
-- ПРОЦЕДУРА 1b: Специализирана UPDATE процедура за бюджет на задача/подзадача
-- Валидира, че сумата на останалите подзадачи + новият бюджет на текущата
-- подзадача е СТРОГО по-малка от бюджета на родителската задача.
-- ============================================================================
CREATE OR REPLACE PROCEDURE sp_update_task_budget(
    IN  p_task_id         INTEGER,
    IN  p_new_budget_eur  NUMERIC(10, 2),
    OUT p_result_message  TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_parent_id          INTEGER;
    v_parent_budget      NUMERIC(10, 2);
    v_other_subtasks_sum NUMERIC(10, 2);
    v_own_subtasks_count INTEGER;
    v_own_subtasks_sum   NUMERIC(10, 2);
BEGIN
    IF p_new_budget_eur IS NULL OR p_new_budget_eur < 0 THEN
        RAISE EXCEPTION 'Невалиден бюджет (€%): стойността трябва да е >= 0.', p_new_budget_eur;
    END IF;

    SELECT t.parent_task_id
      INTO v_parent_id
      FROM tasks t
     WHERE t.id = p_task_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Задача с ID=% не съществува.', p_task_id;
    END IF;

    -- Ако е подзадача: (сума на останалите подзадачи + новият бюджет) < бюджет на родителя
    IF v_parent_id IS NOT NULL THEN
        SELECT t.budget_eur
          INTO v_parent_budget
          FROM tasks t
         WHERE t.id = v_parent_id;

        SELECT COALESCE(SUM(st.budget_eur), 0.00)
          INTO v_other_subtasks_sum
          FROM tasks st
         WHERE st.parent_task_id = v_parent_id
           AND st.is_archived = FALSE
           AND st.id <> p_task_id;

        IF (v_other_subtasks_sum + p_new_budget_eur) >= v_parent_budget THEN
            RAISE EXCEPTION 'Невалиден бюджет на подзадачата! Други подзадачи (€%) + нов бюджет (€%) = €%, което не е по-малко от бюджета на родителската задача (€%).',
                v_other_subtasks_sum, p_new_budget_eur, (v_other_subtasks_sum + p_new_budget_eur), v_parent_budget;
        END IF;
    END IF;

    -- Ако самата задача има подзадачи: новият й бюджет трябва да е > сумата на подзадачите й
    SELECT COUNT(st.id), COALESCE(SUM(st.budget_eur), 0.00)
      INTO v_own_subtasks_count, v_own_subtasks_sum
      FROM tasks st
     WHERE st.parent_task_id = p_task_id
       AND st.is_archived = FALSE;

    IF v_own_subtasks_count > 0 AND p_new_budget_eur <= v_own_subtasks_sum THEN
        RAISE EXCEPTION 'Новият бюджет (€%) на родителската задача трябва да е строго по-голям от сумата на подзадачите й (€%).',
            p_new_budget_eur, v_own_subtasks_sum;
    END IF;

    UPDATE tasks
       SET budget_eur = p_new_budget_eur,
           updated_at = NOW()
     WHERE id = p_task_id;

    p_result_message := FORMAT('UPDATE: Бюджетът на задача ID=%s е обновен успешно на €%s.', p_task_id, p_new_budget_eur);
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
        DELETE FROM tasks
         WHERE id = p_task_id;

        GET DIAGNOSTICS p_affected_count = ROW_COUNT;
        p_message := FORMAT('HARD DELETE: Задача "%s" (ID=%s) и свързаните й записи бяха изтрити окончателно.', v_task_title, p_task_id);
    ELSE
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
-- Връща агрегирана статистика за проектите, задачите, подзадачите, участниците и ресурсите.
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_project_workload_report(
    p_include_archived BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
    project_id          INTEGER,
    project_name        VARCHAR(120),
    project_start_date  DATE,
    project_is_archived BOOLEAN,
    total_tasks         BIGINT,
    completed_tasks     BIGINT,
    overdue_tasks       BIGINT,
    subtasks_count      BIGINT,
    assigned_members    BIGINT,
    resources_count     BIGINT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        p.id                                                            AS project_id,
        p.name                                                          AS project_name,
        p.start_date                                                    AS project_start_date,
        p.is_archived                                                   AS project_is_archived,
        COUNT(DISTINCT t.id)                                            AS total_tasks,
        COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN t.id END)        AS completed_tasks,
        COUNT(DISTINCT CASE
            WHEN t.due_date IS NOT NULL
             AND t.due_date < CURRENT_DATE
             AND COALESCE(s.is_done, FALSE) = FALSE
            THEN t.id
        END)                                                            AS overdue_tasks,
        COUNT(DISTINCT CASE WHEN t.parent_task_id IS NOT NULL THEN t.id END) AS subtasks_count,
        COUNT(DISTINCT ta.user_id)                                      AS assigned_members,
        COUNT(DISTINCT r.id)                                            AS resources_count
    FROM projects p
    LEFT JOIN tasks t
           ON t.project_id = p.id
          AND (p_include_archived = TRUE OR t.is_archived = FALSE)
    LEFT JOIN statuses s
           ON s.id = t.status_id
    LEFT JOIN task_assignments ta
           ON ta.task_id = t.id
    LEFT JOIN resources r
           ON r.task_id = t.id
    WHERE p_include_archived = TRUE OR p.is_archived = FALSE
    GROUP BY p.id, p.name, p.start_date, p.is_archived
    ORDER BY total_tasks DESC, p.name ASC;
$$;

-- ============================================================================
-- ПРОЦЕДУРА 4 (Изискване 3.4): Транзакция върху 2+ таблици с COMMIT и ROLLBACK
-- Атомарно записва в:
--   1) tasks
--   2) task_assignments (назначен потребител)
--   3) task_tags (таг към задачата)
--   4) resources + files (опционален прикачен ресурс/файл)
-- При нарушаване на бизнес правило след първия запис (напр. неактивен или
-- несъществуващ потребител, невалидна роля, невалиден таг или невалиден URL)
-- изпълнява явен ROLLBACK, отменяйки вече създадената задача; иначе COMMIT.
-- ============================================================================
CREATE OR REPLACE PROCEDURE sp_create_task_with_relations(
    IN  p_title           VARCHAR(180),
    IN  p_description     TEXT,
    IN  p_project_id      INTEGER,
    IN  p_status_id       INTEGER,
    IN  p_due_date        DATE,
    IN  p_user_id         INTEGER,
    IN  p_assignment_role VARCHAR(30),
    IN  p_tag_id          INTEGER,
    IN  p_resource_name   VARCHAR(150),
    IN  p_file_url        VARCHAR(1000),
    IN  p_file_size_kb    INTEGER,
    OUT p_created_task_id INTEGER,
    OUT p_tx_status       VARCHAR(20),
    OUT p_status_message  TEXT
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_user_active   BOOLEAN;
    v_tag_exists    INTEGER;
    v_proj_exists   INTEGER;
    v_status_exists INTEGER;
    v_resource_id   INTEGER;
    v_role_clean    VARCHAR(30);
BEGIN
    p_created_task_id := NULL;
    v_role_clean := COALESCE(NULLIF(TRIM(p_assignment_role), ''), 'assignee');

    -- Предварителна проверка за проект и статус
    SELECT COUNT(p.id) INTO v_proj_exists FROM projects p WHERE p.id = p_project_id AND p.is_archived = FALSE;
    SELECT COUNT(s.id) INTO v_status_exists FROM statuses s WHERE s.id = p_status_id;

    IF v_proj_exists = 0 OR v_status_exists = 0 OR p_title IS NULL OR LENGTH(TRIM(p_title)) < 2 THEN
        ROLLBACK;
        p_tx_status := 'ROLLBACK';
        p_status_message := 'ROLLBACK: Невалидни основни данни за задачата (заглавие, активен проект или статус).';
        RETURN;
    END IF;

    -- СТЪПКА 1 (Таблица 1: tasks) — Вмъкване на задачата
    INSERT INTO tasks (title, description, project_id, status_id, due_date)
    VALUES (
        TRIM(p_title),
        NULLIF(TRIM(COALESCE(p_description, '')), ''),
        p_project_id,
        p_status_id,
        p_due_date
    )
    RETURNING id INTO p_created_task_id;

    -- СТЪПКА 2 (Таблица 2: task_assignments) — Валидация на потребителя и ролята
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

    IF v_role_clean NOT IN ('owner', 'assignee', 'reviewer') THEN
        ROLLBACK;
        p_created_task_id := NULL;
        p_tx_status := 'ROLLBACK';
        p_status_message := FORMAT(
            'ROLLBACK: Невалидна роля "%s" (допустими: owner, assignee, reviewer). Транзакцията е отменена!',
            v_role_clean
        );
        RETURN;
    END IF;

    INSERT INTO task_assignments (task_id, user_id, assignment_role)
    VALUES (p_created_task_id, p_user_id, v_role_clean);

    -- СТЪПКА 3 (Таблица 3: task_tags) — Валидация и свързване на таг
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
    IN  p_assignment_role  VARCHAR(30),
    OUT p_user_full_name   VARCHAR(100),
    OUT p_user_role        VARCHAR(30),
    OUT p_total_tasks      INTEGER,
    OUT p_completed_tasks  INTEGER,
    OUT p_overdue_tasks    INTEGER,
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
        COUNT(CASE WHEN t.due_date < CURRENT_DATE AND COALESCE(s.is_done, FALSE) = FALSE THEN t.id END)::INTEGER,
        MIN(CASE WHEN COALESCE(s.is_done, FALSE) = FALSE THEN t.due_date END)
      INTO
        p_total_tasks,
        p_completed_tasks,
        p_overdue_tasks,
        p_earliest_due
      FROM task_assignments ta
      INNER JOIN tasks t
              ON t.id = ta.task_id
             AND t.is_archived = FALSE
      INNER JOIN statuses s
              ON s.id = t.status_id
     WHERE ta.user_id = p_user_id
       AND (p_assignment_role IS NULL OR p_assignment_role = '' OR ta.assignment_role = p_assignment_role);
END;
$$;

-- ============================================================================
-- ФУНКЦИЯ 5b (Изискване 3.5): Търсене по параметри с резултатен набор (RETURNS TABLE)
-- ============================================================================
CREATE OR REPLACE FUNCTION fn_search_tasks_by_params(
    p_keyword    TEXT DEFAULT NULL,
    p_project_id INTEGER DEFAULT NULL,
    p_status_id  INTEGER DEFAULT NULL,
    p_due_from   DATE DEFAULT NULL,
    p_due_to     DATE DEFAULT NULL
)
RETURNS TABLE (
    task_id        INTEGER,
    title          VARCHAR(180),
    project_name   VARCHAR(120),
    status_name    VARCHAR(60),
    status_color   VARCHAR(7),
    due_date       DATE,
    assignees_list TEXT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        t.id                                                               AS task_id,
        t.title                                                            AS title,
        p.name                                                             AS project_name,
        s.name                                                             AS status_name,
        s.color                                                            AS status_color,
        t.due_date                                                         AS due_date,
        COALESCE(STRING_AGG(DISTINCT u.full_name, ', '), 'Неразпределена') AS assignees_list
    FROM tasks t
    INNER JOIN projects p          ON p.id = t.project_id
    INNER JOIN statuses s          ON s.id = t.status_id
    LEFT  JOIN task_assignments ta ON ta.task_id = t.id
    LEFT  JOIN users u             ON u.id = ta.user_id
    WHERE t.is_archived = FALSE
      AND (p_keyword IS NULL OR p_keyword = '' OR t.title ILIKE '%' || p_keyword || '%' OR COALESCE(t.description, '') ILIKE '%' || p_keyword || '%')
      AND (p_project_id IS NULL OR t.project_id = p_project_id)
      AND (p_status_id  IS NULL OR t.status_id  = p_status_id)
      AND (p_due_from   IS NULL OR t.due_date  >= p_due_from)
      AND (p_due_to     IS NULL OR t.due_date  <= p_due_to)
    GROUP BY t.id, t.title, p.name, s.name, s.color, t.due_date
    ORDER BY t.due_date ASC NULLS LAST, t.id ASC;
$$;
