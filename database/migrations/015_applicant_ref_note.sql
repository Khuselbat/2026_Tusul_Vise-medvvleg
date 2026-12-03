-- Migration 015 — Мэдүүлэгчийн хувийн тэмдэглэл «Миний албан ёсны мэдүүлгийн дугаар» (UC-05, /app/official-result)
-- Чөлөөт текст, ≤50 тэмдэгт, шалгахгүй; зөвхөн эзэмшигч харж засна. Дотоод лавлах дугаар (public_id)-тай холихгүй (BR-08).
-- Оператор, менежер, админд харуулахгүй; бүртгэл устгахад NULL болно (lib/erasure.js), мэдээллээ татахад орно (lib/exportPdf.js).
SET NAMES utf8mb4;

ALTER TABLE applications
  ADD COLUMN applicant_ref_note VARCHAR(50) NULL AFTER archived_at;

-- Rollback (гараар, dev/test):
--   ALTER TABLE applications DROP COLUMN applicant_ref_note;
--   DELETE FROM schema_migrations WHERE version = '015';
