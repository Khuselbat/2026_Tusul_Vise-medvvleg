// UC-05 Албан хариуг удирдах — /app/official-result (FR-09, BR-08, BR-09).
// Статик заавар + албан порталын холбоос. Систем визийн хариуг ТАТАХГҮЙ, гаднын порталтай API холболтгүй, шийдвэр харуулахгүй.
// Зөвхөн мэдүүлэгч, зөвхөн өөрийн илгээсэн мэдүүлэг (бусдынх → 404; бусад эрх → 403). Порталын URL-ийг серверт шалгана.
import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { wrap, parse, notFound } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { requireRole } from '../middleware/auth.js';
import { safePortalUrl, portalProblem } from '../lib/portalUrl.js';

const r = Router();
r.use(requireRole('APPLICANT'));

// Сүүлийн бүрдлийн үнэлгээ → «Бүрэн / Дутуу / Хүлээгдэж буй» (визийн шийдвэр биш, BR-09)
const LAST_REVIEW = `(SELECT rv.completeness FROM reviews rv WHERE rv.application_id = a.application_id ORDER BY rv.review_no DESC LIMIT 1)`;

r.get(
  '/official-result-check',
  wrap(async (req, res) => {
    const { app } = parse(z.object({ app: z.string().trim().max(36).optional() }), req.query);
    const countries = await query(
      `SELECT iso_code, name_mn, service_status, official_result_url FROM countries
        WHERE service_status <> 'DISABLED' ORDER BY (service_status = 'ACTIVE') DESC, name_mn`,
    );
    const apps = await query(
      `SELECT a.public_id, a.submitted_at, a.applicant_ref_note, t.code, v.name_mn, c.iso_code, c.name_mn AS country_name, ${LAST_REVIEW} AS last_review
         FROM applications a
         JOIN visa_info_versions v ON v.version_id = a.version_id
         JOIN visa_types t ON t.visa_type_id = v.visa_type_id
         JOIN countries c ON c.country_id = t.country_id
        WHERE a.applicant_id = ? AND a.status <> 'DRAFT'
        ORDER BY a.submitted_at DESC LIMIT 200`,
      [req.user.id],
    );
    // Урьдчилан сонгох мэдүүлэг — зөвхөн өөрийнх; бусдынх эсвэл байхгүй → 404 (мэдээлэл задруулахгүй)
    if (app && !apps.some((a) => a.public_id === app)) throw notFound('Мэдүүлэг олдсонгүй.');
    res.json({
      portals: countries.map((c) => {
        const problem = portalProblem(c);
        return {
          iso: c.iso_code,
          name: c.name_mn,
          status: c.service_status,
          url: problem ? null : safePortalUrl(c.official_result_url),
          problem,
        };
      }),
      applications: apps.map((a) => ({
        // Дотоод лавлах дугаар — албан ёсны визийн мэдүүлгийн дугаар БИШ (BR-08)
        internalRef: a.public_id,
        visaCode: a.code,
        visaName: a.name_mn,
        country: { iso: a.iso_code, name: a.country_name },
        submittedAt: a.submitted_at,
        review: a.last_review === 'COMPLETE' ? 'COMPLETE' : a.last_review === 'INCOMPLETE' ? 'INCOMPLETE' : 'PENDING',
        myOfficialRefNote: a.applicant_ref_note,
      })),
      selected: app || null,
    });
  }),
);

/**
 * Мэдүүлэгчийн өөрийн тэмдэглэл «Миний албан ёсны мэдүүлгийн дугаар» — чөлөөт текст ≤50, шалгахгүй.
 * Дотоод дугаартай холихгүй; агуулгыг лог/audit-д бичихгүй (зөвхөн үйлдэл).
 */
r.put(
  '/applications/:id/official-ref-note',
  wrap(async (req, res) => {
    const { note } = parse(z.object({ note: z.string().trim().max(50, 'Дээд тал нь 50 тэмдэгт.').nullable().optional() }), req.body);
    const value = note ? note : null;
    await tx(async (q) => {
      const a = (
        await q(
          "SELECT application_id, public_id FROM applications WHERE public_id = ? AND applicant_id = ? AND status <> 'DRAFT' FOR UPDATE",
          [req.params.id, req.user.id],
        )
      )[0];
      if (!a) throw notFound('Мэдүүлэг олдсонгүй.');
      await q('UPDATE applications SET applicant_ref_note = ? WHERE application_id = ?', [value, a.application_id]);
      await audit(
        req,
        {
          action: value ? 'APP_REF_NOTE_SET' : 'APP_REF_NOTE_CLEAR',
          entityType: 'application',
          entityKey: a.public_id,
          applicationId: a.application_id,
        },
        q,
      );
    });
    res.json({ myOfficialRefNote: value });
  }),
);

export default r;
