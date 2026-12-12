-- ============================================================================
-- TaskMaster-Uni — Миграция за таблица resources (категории + ширина 0..100%)
-- Изпълнете този скрипт в Supabase SQL Editor върху съществуващата база.
-- ============================================================================

BEGIN;

-- 1. Добавяне на колони за ширина (0..100%) и подравняване (left/center/right)
ALTER TABLE resources
  ADD COLUMN IF NOT EXISTS display_width_pct SMALLINT NOT NULL DEFAULT 100;

ALTER TABLE resources
  ADD COLUMN IF NOT EXISTS display_align VARCHAR(10) NOT NULL DEFAULT 'left';

-- 2. Премахване на старото CHECK ограничение преди UPDATE
ALTER TABLE resources DROP CONSTRAINT IF EXISTS chk_resources_type_valid;

-- 3. Преобразуване на старите типове към новите категории (image, video, file, link)
UPDATE resources
   SET resource_type = 'file'
 WHERE resource_type IN ('document', 'archive', 'other');

-- 4. Добавяне на новите CHECK ограничения
ALTER TABLE resources
  ADD CONSTRAINT chk_resources_type_valid
  CHECK (resource_type IN ('image', 'video', 'file', 'link'));

ALTER TABLE resources DROP CONSTRAINT IF EXISTS chk_resources_width_range;
ALTER TABLE resources
  ADD CONSTRAINT chk_resources_width_range
  CHECK (display_width_pct >= 0 AND display_width_pct <= 100);

ALTER TABLE resources DROP CONSTRAINT IF EXISTS chk_resources_align_valid;
ALTER TABLE resources
  ADD CONSTRAINT chk_resources_align_valid
  CHECK (display_align IN ('left', 'center', 'right'));

ALTER TABLE resources
  ALTER COLUMN resource_type SET DEFAULT 'file';

COMMIT;
