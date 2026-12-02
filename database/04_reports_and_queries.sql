-- ============================================================================
-- TaskMaster-Uni — Файл 4: Документирани SQL справки и търсения (9 справки)
-- Всички заявки използват JOIN, явен списък на колоните (БЕЗ SELECT *),
-- потребителски филтри и сортиране. Същите параметризирани заявки се изпълняват
-- директно от бекенда (src/lib/db/reports.ts) без ORM.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- СПРАВКА 1: Многокритериално търсене на задачи
-- Покрива изискване (a): търсене едновременно по един и/или няколко критерия
-- (текст, проект, статус, приоритет, назначен потребител, таг, архивирани)
-- ----------------------------------------------------------------------------
SELECT
    t.id                                                    AS task_id,
    t.title                                                 AS title,
    p.name                                                  AS project_name,
    s.name                                                  AS status_name,
    s.color                                                 AS status_color,
    t.priority                                              AS priority,
    t.estimated_hours                                       AS estimated_hours,
    t.due_date                                              AS due_date,
    t.is_archived                                           AS is_archived,
    COALESCE(STRING_AGG(DISTINCT u.full_name, ', '), '—')   AS assignees,
    COALESCE(STRING_AGG(DISTINCT tg.name, ', '), '—')       AS tags
FROM tasks t
INNER JOIN projects p         ON p.id = t.project_id
INNER JOIN statuses s         ON s.id = t.status_id
LEFT  JOIN task_assignments ta ON ta.task_id = t.id
LEFT  JOIN users u            ON u.id = ta.user_id
LEFT  JOIN task_tags tt       ON tt.task_id = t.id
LEFT  JOIN tags tg            ON tg.id = tt.tag_id
WHERE t.is_archived = FALSE
  -- В UI параметрите ($1..$6) се подават динамично (NULL игнорира критерия)
GROUP BY t.id, t.title, p.name, s.name, s.color, t.priority, t.estimated_hours, t.due_date, t.is_archived
ORDER BY t.due_date ASC NULLS LAST, t.id ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 2: Задачи в диапазон от крайни срокове и прогнозни часове
-- Покрива изискване (c): търсене в диапазон от данни (дати и числови стойности)
-- ----------------------------------------------------------------------------
SELECT
    t.id              AS task_id,
    t.title           AS title,
    p.name            AS project_name,
    s.name            AS status_name,
    s.color           AS status_color,
    t.priority        AS priority,
    t.estimated_hours AS estimated_hours,
    t.due_date        AS due_date
FROM tasks t
INNER JOIN projects p ON p.id = t.project_id
INNER JOIN statuses s ON s.id = t.status_id
WHERE t.is_archived = FALSE
  AND t.due_date BETWEEN (CURRENT_DATE - INTERVAL '30 days')::DATE
                     AND (CURRENT_DATE + INTERVAL '30 days')::DATE
  AND t.estimated_hours BETWEEN 4.00 AND 20.00
ORDER BY t.due_date ASC, t.estimated_hours DESC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 3: Задачи с часове над средната трудоемкост (Вложена заявка / Subquery)
-- Покрива изискване (b): скаларна вложена заявка в WHERE и корелирана в SELECT
-- ----------------------------------------------------------------------------
SELECT
    t.id              AS task_id,
    t.title           AS title,
    p.name            AS project_name,
    s.name            AS status_name,
    t.priority        AS priority,
    t.estimated_hours AS estimated_hours,
    ROUND((
        SELECT AVG(t_avg.estimated_hours)
        FROM tasks t_avg
        WHERE t_avg.is_archived = FALSE
    ), 2)             AS avg_hours_benchmark,
    (
        SELECT COUNT(st.id)
        FROM tasks st
        WHERE st.parent_task_id = t.id
          AND st.is_archived = FALSE
    )                 AS subtask_count,
    t.due_date        AS due_date
FROM tasks t
INNER JOIN projects p ON p.id = t.project_id
INNER JOIN statuses s ON s.id = t.status_id
WHERE t.is_archived = FALSE
  AND t.estimated_hours > (
      SELECT AVG(t2.estimated_hours)
      FROM tasks t2
      WHERE t2.is_archived = FALSE
  )
ORDER BY t.estimated_hours DESC, t.title ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 4: Статистика и натоварване по проекти (GROUP BY + агрегатни функции)
-- Покрива изискване (d): GROUP BY с COUNT, SUM, AVG, HAVING
-- ----------------------------------------------------------------------------
SELECT
    p.id                                                            AS project_id,
    p.name                                                          AS project_name,
    p.budget                                                        AS budget,
    COUNT(DISTINCT t.id)                                            AS total_tasks,
    COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN t.id END)        AS completed_tasks,
    COALESCE(SUM(t.estimated_hours), 0.00)::NUMERIC(10, 2)          AS total_estimated_hours,
    COALESCE(ROUND(AVG(t.estimated_hours), 2), 0.00)::NUMERIC(10,2) AS avg_estimated_hours,
    COUNT(DISTINCT ta.user_id)                                      AS active_members
FROM projects p
LEFT JOIN tasks t             ON t.project_id = p.id AND t.is_archived = FALSE
LEFT JOIN statuses s          ON s.id = t.status_id
LEFT JOIN task_assignments ta ON ta.task_id = t.id
WHERE p.is_archived = FALSE
GROUP BY p.id, p.name, p.budget
HAVING COUNT(DISTINCT t.id) >= 1
ORDER BY total_estimated_hours DESC, p.name ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 5: Натовареност на потребителите и разпределени часове (GROUP BY + JOIN)
-- Покрива изисквания (d) и (a)
-- ----------------------------------------------------------------------------
SELECT
    u.id                                                              AS user_id,
    u.full_name                                                       AS full_name,
    u.email                                                           AS email,
    u.role                                                            AS role,
    u.is_active                                                       AS is_active,
    COUNT(DISTINCT ta.task_id)                                        AS assigned_tasks_count,
    COUNT(DISTINCT CASE WHEN s.is_done = TRUE THEN ta.task_id END)    AS completed_tasks_count,
    COALESCE(SUM(ta.allocated_hours), 0.00)::NUMERIC(10, 2)           AS total_allocated_hours,
    COALESCE(ROUND(AVG(ta.allocated_hours), 2), 0.00)::NUMERIC(10, 2) AS avg_allocated_hours
FROM users u
LEFT JOIN task_assignments ta ON ta.user_id = u.id
LEFT JOIN tasks t             ON t.id = ta.task_id AND t.is_archived = FALSE
LEFT JOIN statuses s          ON s.id = t.status_id
WHERE u.is_active = TRUE
GROUP BY u.id, u.full_name, u.email, u.role, u.is_active
ORDER BY total_allocated_hours DESC, u.full_name ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 6: Просрочени, предстоящи и неразпределени задачи (Диапазон + NOT EXISTS Subquery)
-- Покрива изисквания (b) и (c)
-- ----------------------------------------------------------------------------
SELECT
    t.id                                                 AS task_id,
    t.title                                              AS title,
    p.name                                               AS project_name,
    s.name                                               AS status_name,
    t.priority                                           AS priority,
    t.due_date                                           AS due_date,
    (t.due_date - CURRENT_DATE)                          AS days_remaining,
    t.estimated_hours                                    AS estimated_hours,
    COALESCE(STRING_AGG(DISTINCT u.full_name, ', '), 'Няма отговорник') AS assignees
FROM tasks t
INNER JOIN projects p          ON p.id = t.project_id
INNER JOIN statuses s          ON s.id = t.status_id
LEFT  JOIN task_assignments ta ON ta.task_id = t.id
LEFT  JOIN users u             ON u.id = ta.user_id
WHERE t.is_archived = FALSE
  AND s.is_done = FALSE
  AND t.due_date IS NOT NULL
  AND t.due_date <= (CURRENT_DATE + INTERVAL '14 days')::DATE
  -- При филтър "само неразпределени" се добавя вложена заявка:
  -- AND NOT EXISTS (SELECT 1 FROM task_assignments ta2 WHERE ta2.task_id = t.id)
GROUP BY t.id, t.title, p.name, s.name, t.priority, t.due_date, t.estimated_hours
ORDER BY t.due_date ASC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 7: Използваемост и часове по тагове (GROUP BY + агрегации)
-- Покрива изисквания (d) и (a)
-- ----------------------------------------------------------------------------
SELECT
    tg.id                                                  AS tag_id,
    tg.name                                                AS tag_name,
    tg.color                                               AS tag_color,
    COUNT(DISTINCT tt.task_id)                             AS usage_count,
    COUNT(DISTINCT t.project_id)                           AS projects_count,
    COALESCE(SUM(t.estimated_hours), 0.00)::NUMERIC(10, 2) AS total_hours
FROM tags tg
LEFT JOIN task_tags tt ON tt.tag_id = tg.id
LEFT JOIN tasks t      ON t.id = tt.task_id AND t.is_archived = FALSE
GROUP BY tg.id, tg.name, tg.color
ORDER BY usage_count DESC, total_hours DESC;

-- ----------------------------------------------------------------------------
-- СПРАВКА 8: Регистър на прикачени ресурси и файлове (4-табличен JOIN + диапазон по KB)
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
    parent.id             AS parent_id,
    parent.title          AS parent_title,
    child.id              AS subtask_id,
    child.title           AS subtask_title,
    p.name                AS project_name,
    s.name                AS subtask_status,
    child.priority        AS subtask_priority,
    child.estimated_hours AS subtask_hours,
    child.due_date        AS subtask_due_date
FROM tasks child
INNER JOIN tasks parent  ON parent.id = child.parent_task_id
INNER JOIN projects p    ON p.id = child.project_id
INNER JOIN statuses s    ON s.id = child.status_id
WHERE child.is_archived = FALSE
  AND parent.is_archived = FALSE
ORDER BY parent.id ASC, child.due_date ASC NULLS LAST;
