// ============================================================================
// TaskMaster-Uni — Превод на PostgreSQL грешки (SQLSTATE + constraint имена)
// в ясни, четими съобщения за потребителя.
// ============================================================================

interface PgErrorLike {
  code?: string;
  constraint?: string;
  column?: string;
  message?: string;
}

const CONSTRAINT_MESSAGES: Record<string, string> = {
  // Roles
  chk_roles_code_len: "Кодът на ролята трябва да съдържа поне 2 символа.",
  chk_roles_name_len: "Името на ролята трябва да съдържа поне 2 символа.",
  roles_code_key: "Вече съществува роля с този код.",
  roles_name_key: "Вече съществува роля с това име.",

  // Skills
  chk_skills_name_len: "Името на умението трябва да съдържа поне 2 символа.",
  chk_skills_color_hex: "Цветът на умението трябва да е във валиден HEX формат.",
  skills_name_key: "Вече съществува умение с това име.",

  // Users
  chk_users_first_name_len: "Името трябва да съдържа поне 2 символа.",
  chk_users_last_name_len: "Фамилията трябва да съдържа поне 2 символа.",
  chk_users_email_format: "Моля, въведете валиден имейл адрес (напр. name@domain.com).",
  chk_users_phone_format: "Моля, въведете валиден телефонен номер (напр. +359 888 123 456).",
  users_email_key: "Вече съществува потребител с този имейл адрес.",
  users_role_id_fkey: "Избраната роля е невалидна или се използва от потребители.",

  // Projects
  chk_projects_name_len: "Името на проекта трябва да съдържа поне 2 символа.",
  projects_name_key: "Вече съществува проект с това име.",

  // Statuses
  chk_statuses_name_len: "Името на статуса трябва да съдържа поне 2 символа.",
  chk_statuses_color_hex: "Цветът трябва да е във валиден HEX формат (напр. #3b82f6).",
  chk_statuses_position_nonneg: "Позицията на колоната не може да бъде отрицателно число.",
  statuses_name_key: "Вече съществува статус с това име.",

  // Tasks
  chk_tasks_title_len: "Заглавието на задачата трябва да съдържа поне 2 символа.",
  chk_tasks_budget_nonneg: "Бюджетът на задачата не може да бъде отрицателно число.",
  chk_tasks_position_nonneg: "Позицията на задачата не може да бъде отрицателно число.",
  chk_tasks_no_self_parent: "Задачата не може да бъде подзадача сама на себе си.",
  tasks_status_id_fkey: "Този статус не може да бъде изтрит, защото има задачи, които го използват.",

  // Tags
  chk_tags_name_len: "Името на тага трябва да съдържа поне 2 символа.",
  chk_tags_color_hex: "Цветът на тага трябва да е във валиден HEX формат.",
  tags_name_key: "Вече съществува таг с това име.",

  // Task assignments
  chk_ta_role_valid: "Невалидна роля за назначение (допустими: owner, assignee, reviewer).",

  // Resources & Files
  chk_resources_name_len: "Името на ресурса трябва да съдържа поне 2 символа.",
  chk_resources_type_valid: "Избраният тип ресурс е невалиден.",
  chk_resources_width_range: "Ширината на визуализация трябва да е между 0% и 100%.",
  chk_resources_align_valid: "Подравняването на ресурса трябва да е left, center или right.",
  chk_files_name_len: "Името на файла не може да бъде празно.",
  chk_files_url_valid: "URL адресът на файла трябва да започва с http://, https:// или /.",
  chk_files_size_nonneg: "Размерът на файла не може да бъде отрицателно число.",
};

export function formatPgError(err: unknown): string {
  const pgErr = err as PgErrorLike;

  // 1. Точно съвпадение по име на constraint (CHECK, UNIQUE, FOREIGN KEY)
  if (pgErr?.constraint && CONSTRAINT_MESSAGES[pgErr.constraint]) {
    return CONSTRAINT_MESSAGES[pgErr.constraint];
  }

  // 2. Потребителско RAISE EXCEPTION от съхранените процедури (вече е на български)
  if (pgErr?.code === "P0001" && pgErr.message) {
    return pgErr.message;
  }

  // 3. Общи PostgreSQL кодове (SQLSTATE)
  switch (pgErr?.code) {
    case "23505":
      return "Такъв запис вече съществува (дублирана уникална стойност).";
    case "23503":
      return "Операцията не може да бъде изпълнена, защото записът е свързан с други данни.";
    case "23502":
      return pgErr.column
        ? `Задължителното поле „${pgErr.column}“ не може да бъде празно.`
        : "Моля, попълнете всички задължителни полета.";
    case "23514":
      return "Въведените данни не отговарят на изискванията за валидност.";
    case "22P02":
      return "Въведен е невалиден формат на данните.";
    default:
      return err instanceof Error ? err.message : "Възникна грешка при работа с базата данни.";
  }
}
