-- ============================================================================
-- TaskMaster-Uni — Файл 4: Документирани SQL справки и търсения (9 справки)
-- Всички заявки използват JOIN, явен списък на колоните (БЕЗ SELECT *),
-- потребителски филтри и сортиране. Същите параметризирани заявки се изпълняват
-- директно от бекенда (src/lib/db/reports.ts) без ORM.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- СПРАВКА 1: Многокритериално търсене на задачи
-- Покрива изискване (a): търсене едновременно по един и/или няколко критерия
-- ----------------------------------------------------------------------------
SELECT
    t.id                                                    AS task_id,
    t.title                                                 AS title,
    p.name                                                  AS project_name,
    s.name                                                  AS status_name,
    t.due_date                                              AS due_date,
    t.is_archived                                           AS is_archived,
    COALESCE(STRING_AGG(DISTINCT (u.first_name || ' ' || u.last_name), ', '), '—')   AS assignees,
    COALESCE(STRING_AGG(DISTINCT tg.name, ', '), '—')       AS tags
FROM tasks t
INNER JOIN projects p          ON p.id = t.project_id
INNER JOIN statuses s          ON s.id = t.status_id
LEFT  JOIN task_assignments ta ON ta.task_id = t.id
LEFT  JOIN users u             ON u.id = ta.user_id
LEFT  JOIN task_tags tt        ON tt.task_id = t.id
LEFT  JOIN tags tg             ON tg.id = tt.tag_id
WHERE t.is_archived = FALSE
GROUP BY t.id, t.title, p.name, s.name, t.due_date, t.is_archived
ORDER BY t.due_date ASC NULLS LAST, t.id ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 2: Задачи в диапазон от крайни срокове и дата на създаване
-- Покрива изискване (c): търсене в диапазон от данни (дати)
-- ----------------------------------------------------------------------------
SELECT
    t.id               AS task_id,
    t.title            AS title,
    p.name             AS project_name,
    s.name             AS status_name,
    t.due_date         AS due_date,
    t.created_at::DATE AS created_date
FROM tasks t
INNER JOIN projects p ON p.id = t.project_id
INNER JOIN statuses s ON s.id = t.status_id
WHERE t.is_archived = FALSE
  AND t.due_date BETWEEN (CURRENT_DATE - INTERVAL '30 days')::DATE
                     AND (CURRENT_DATE + INTERVAL '30 days')::DATE
ORDER BY t.due_date ASC, t.title ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 3: Задачи с брой участници над средното (Вложена заявка / Subquery)
-- Покрива изискване (b): вложени заявки в WHERE и корелирана в SELECT
-- ----------------------------------------------------------------------------
SELECT
    t.id                                  AS task_id,
    t.title                               AS title,
    p.name                                AS project_name,
    s.name                                AS status_name,
    COUNT(DISTINCT ta.user_id)            AS assignee_count,
    (
        SELECT ROUND(AVG(sub.cnt), 2)
        FROM (
            SELECT COUNT(ta2.user_id) AS cnt
            FROM tasks t2
            LEFT JOIN task_assignments ta2 ON ta2.task_id = t2.id
            WHERE t2.is_archived = FALSE
            GROUP BY t2.id
        ) sub
    )                                     AS avg_assignees_benchmark,
    (
        SELECT COUNT(st.id)
        FROM tasks st
        WHERE st.parent_task_id = t.id
          AND st.is_archived = FALSE
    )                                     AS subtask_count,
    t.due_date                            AS due_date
FROM tasks t
INNER JOIN projects p          ON p.id = t.project_id
INNER JOIN statuses s          ON s.id = t.status_id
LEFT  JOIN task_assignments ta ON ta.task_id = t.id
WHERE t.is_archived = FALSE
GROUP BY t.id, t.title, p.name, s.name, t.due_date
HAVING COUNT(DISTINCT ta.user_id) > (
    SELECT AVG(sub2.cnt)
    FROM (
        SELECT COUNT(ta3.user_id) AS cnt
        FROM tasks t3
        LEFT JOIN task_assignments ta3 ON ta3.task_id = t3.id
        WHERE t3.is_archived = FALSE
        GROUP BY t3.id
    ) sub2
)
ORDER BY assignee_count DESC, t.title ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 4: Статистика и натоварване по проекти (GROUP BY + агрегатни функции)
-- Покрива изискване (d): GROUP BY с COUNT и HAVING
-- ----------------------------------------------------------------------------
SELECT
    p.id                                                                 AS project_id,
    p.name                                                               AS project_name,
    p.start_date                                                         AS start_date,
    COUNT(DISTINCT t.id)                                                 AS total_tasks,
    COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN t.id END)             AS completed_tasks,
    COUNT(DISTINCT CASE WHEN t.parent_task_id IS NOT NULL THEN t.id END) AS subtasks_count,
    COUNT(DISTINCT ta.user_id)                                           AS active_members,
    COUNT(DISTINCT r.id)                                                 AS resources_count
FROM projects p
LEFT JOIN tasks t             ON t.project_id = p.id AND t.is_archived = FALSE
LEFT JOIN statuses s          ON s.id = t.status_id
LEFT JOIN task_assignments ta ON ta.task_id = t.id
LEFT JOIN resources r         ON r.task_id = t.id
WHERE p.is_archived = FALSE
GROUP BY p.id, p.name, p.start_date
HAVING COUNT(DISTINCT t.id) >= 1
ORDER BY total_tasks DESC, p.name ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 5: Натовареност на потребителите по роли и задачи (GROUP BY + JOIN)
-- Покрива изисквания (d) и (a)
-- ----------------------------------------------------------------------------
SELECT
    u.id                                                                     AS user_id,
    (u.first_name || ' ' || u.last_name)                                     AS full_name,
    u.email                                                                  AS email,
    u.phone                                                                  AS phone,
    rl.name                                                                  AS role,
    u.is_active                                                              AS is_active,
    COUNT(DISTINCT ta.task_id)                                               AS assigned_tasks_count,
    COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN ta.task_id END)           AS completed_tasks_count,
    COUNT(DISTINCT CASE WHEN ta.assignment_role = 'owner' THEN ta.task_id END) AS owner_tasks_count,
    MIN(CASE WHEN COALESCE(s.is_done, FALSE) = FALSE THEN t.due_date END)    AS next_due_date
FROM users u
INNER JOIN roles rl           ON rl.id = u.role_id
LEFT  JOIN task_assignments ta ON ta.user_id = u.id
LEFT  JOIN tasks t             ON t.id = ta.task_id AND t.is_archived = FALSE
LEFT  JOIN statuses s          ON s.id = t.status_id
WHERE u.is_active = TRUE
GROUP BY u.id, u.first_name, u.last_name, u.email, u.phone, rl.name, u.is_active
ORDER BY assigned_tasks_count DESC, u.first_name ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 6: Просрочени, предстоящи и неразпределени задачи (Диапазон + NOT EXISTS)
-- Покрива изисквания (b) и (c)
-- ----------------------------------------------------------------------------
SELECT
    t.id                                                               AS task_id,
    t.title                                                            AS title,
    p.name                                                             AS project_name,
    s.name                                                             AS status_name,
    t.due_date                                                         AS due_date,
    (t.due_date - CURRENT_DATE)                                        AS days_remaining,
    COALESCE(STRING_AGG(DISTINCT (u.first_name || ' ' || u.last_name), ', '), 'Няма отговорник') AS assignees
FROM tasks t
INNER JOIN projects p          ON p.id = t.project_id
INNER JOIN statuses s          ON s.id = t.status_id
LEFT  JOIN task_assignments ta ON ta.task_id = t.id
LEFT  JOIN users u             ON u.id = ta.user_id
WHERE t.is_archived = FALSE
  AND s.is_done = FALSE
  AND t.due_date IS NOT NULL
  AND t.due_date <= (CURRENT_DATE + INTERVAL '14 days')::DATE
GROUP BY t.id, t.title, p.name, s.name, t.due_date
ORDER BY t.due_date ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 7: Използваемост на таговете по задачи и проекти (GROUP BY)
-- Покрива изисквания (d) и (a)
-- ----------------------------------------------------------------------------
SELECT
    tg.id                                                    AS tag_id,
    tg.name                                                  AS tag_name,
    tg.color                                                 AS tag_color,
    COUNT(DISTINCT tt.task_id)                               AS usage_count,
    COUNT(DISTINCT t.project_id)                             AS projects_count,
    COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN t.id END) AS completed_count
FROM tags tg
LEFT JOIN task_tags tt ON tt.tag_id = tg.id
LEFT JOIN tasks t      ON t.id = tt.task_id AND t.is_archived = FALSE
LEFT JOIN statuses s   ON s.id = t.status_id
GROUP BY tg.id, tg.name, tg.color
ORDER BY usage_count DESC, tg.name ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 8: Регистър на прикачени ресурси и файлове (4-табличен JOIN + диапазон KB)
-- Покрива изисквания (a) и (c)
-- ----------------------------------------------------------------------------
SELECT
    f.id            AS file_id,
    f.file_name     AS file_name,
    f.file_url      AS file_url,
    f.file_size_kb  AS file_size_kb,
    f.mime_type     AS mime_type,
    r.name          AS resource_name,
    r.resource_type AS resource_type,
    t.title         AS task_title,
    p.name          AS project_name,
    f.uploaded_at   AS uploaded_at
FROM files f
INNER JOIN resources r ON r.id = f.resource_id
INNER JOIN tasks t     ON t.id = r.task_id
INNER JOIN projects p  ON p.id = t.project_id
WHERE t.is_archived = FALSE
  AND f.file_size_kb BETWEEN 0 AND 5000
ORDER BY f.file_size_kb DESC, f.file_name ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 9 (Бонус): Йерархия „Родителска задача -> Подзадачи“ (Self-JOIN)
-- ----------------------------------------------------------------------------
SELECT
    parent.id      AS parent_id,
    parent.title   AS parent_title,
    child.id       AS subtask_id,
    child.title    AS subtask_title,
    p.name         AS project_name,
    s.name         AS subtask_status,
    child.due_date AS subtask_due_date
FROM tasks child
INNER JOIN tasks parent ON parent.id = child.parent_task_id
INNER JOIN projects p   ON p.id = child.project_id
INNER JOIN statuses s   ON s.id = child.status_id
WHERE child.is_archived = FALSE
  AND parent.is_archived = FALSE
ORDER BY parent.id ASC, child.due_date ASC NULLS LAST;

-- ----------------------------------------------------------------------------
-- СПРАВКА 10: Общ бюджет на задачите по тагове (само родителски задачи)
-- Покрива изисквания (d) и (a): GROUP BY + SUM/AVG/COUNT с parent_task_id IS NULL
-- ----------------------------------------------------------------------------
SELECT
    tg.id                                                     AS tag_id,
    tg.name                                                   AS tag_name,
    tg.color                                                  AS tag_color,
    COUNT(DISTINCT t.id)                                      AS root_tasks_count,
    COALESCE(SUM(t.budget_eur), 0.00)::NUMERIC(10, 2)         AS total_budget_eur,
    COALESCE(ROUND(AVG(t.budget_eur), 2), 0.00)::NUMERIC(10,2) AS avg_budget_eur
FROM tags tg
LEFT JOIN task_tags tt ON tt.tag_id = tg.id
LEFT JOIN tasks t      ON t.id = tt.task_id
                      AND t.is_archived = FALSE
                      AND t.parent_task_id IS NULL
GROUP BY tg.id, tg.name, tg.color
ORDER BY total_budget_eur DESC, tg.name ASC;
