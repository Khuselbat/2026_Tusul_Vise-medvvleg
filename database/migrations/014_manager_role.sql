-- Migration 014 — Менежер эрх (тайлан fmt10: 4 оролцогч, BR-10–BR-12)
-- * roles: MANAGER нэмнэ (визийн лавлах, хуваарилалт, үйлдлийн бүртгэл — админаас шилжинэ)
-- * visa_info_versions: эх байгууллага (BR-04), нийтэлсэн менежер
-- * applications: хуваарилсан огноо (UC-08)
-- Буцаах (rollback) — доорх тайлбар хэсгийг үз.
SET NAMES utf8mb4;

ALTER TABLE roles DROP CONSTRAINT ck_roles_code;
ALTER TABLE roles ADD CONSTRAINT ck_roles_code CHECK (code IN ('APPLICANT','OPERATOR','MANAGER','ADMIN'));
INSERT INTO roles (code) SELECT 'MANAGER' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM roles WHERE code = 'MANAGER');

ALTER TABLE visa_info_versions
  ADD COLUMN source_org   VARCHAR(200)    NULL AFTER description,
  ADD COLUMN published_by BIGINT UNSIGNED NULL AFTER published_at,
  ADD CONSTRAINT fk_versions_publisher FOREIGN KEY (published_by) REFERENCES users (user_id);

ALTER TABLE applications
  ADD COLUMN assigned_at DATETIME(6) NULL AFTER assigned_operator_id;

-- Өмнө хуваарилсан мэдүүлгийн огноог сүүлийн хуваарилалтын audit-аас (байхгүй бол илгээсэн огноо)
UPDATE applications a
   SET a.assigned_at = COALESCE(
         (SELECT MAX(e.occurred_at) FROM audit_events e
           WHERE e.application_id = a.application_id AND e.action IN ('APP_ASSIGN','APP_REASSIGN')),
         a.submitted_at)
 WHERE a.assigned_operator_id IS NOT NULL;

-- Rollback (гараар, dev/test):
--   ALTER TABLE applications DROP COLUMN assigned_at;
--   ALTER TABLE visa_info_versions DROP FOREIGN KEY fk_versions_publisher, DROP COLUMN published_by, DROP COLUMN source_org;
--   UPDATE users SET role_id = (SELECT role_id FROM roles WHERE code='ADMIN') WHERE role_id = (SELECT role_id FROM roles WHERE code='MANAGER');
--   DELETE FROM roles WHERE code = 'MANAGER';
--   ALTER TABLE roles DROP CONSTRAINT ck_roles_code;
--   ALTER TABLE roles ADD CONSTRAINT ck_roles_code CHECK (code IN ('APPLICANT','OPERATOR','ADMIN'));
--   DELETE FROM schema_migrations WHERE version = '014';
