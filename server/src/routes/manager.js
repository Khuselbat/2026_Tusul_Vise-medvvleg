import { Router } from 'express';
import { z } from 'zod';
import { query, one, tx } from '../db.js';
import { wrap, parse, notFound, conflict, badRequest } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { loadCards } from '../lib/cards.js';
import { STATUS_LABEL } from '../lib/visa.js';
import { requireRole } from '../middleware/auth.js';
import { notify, kickMailer } from '../lib/notify.js';

/**
 * Менежер (тайлан fmt10, BR-11, BR-12):
 *  UC-07 Визийн лавлахыг удирдах — мэдээллийн хувилбар, материалын шаардлага, нийтлэх;
 *  UC-08 Мэдүүлгийн хуваарилалтыг удирдах — зөвхөн идэвхтэй операторт, өөрчлөлт бүр audit-д;
 *  үйлдлийн бүртгэл (зөвхөн унших), нэгтгэл самбар.
 * Менежерийн эрх нь хувийн анкет, хавсралтыг унших эрх БИШ (BR-02, NFR-01) — энд анкет/файлын endpoint байхгүй,
 * хуваарилалтын жагсаалт зөвхөн лавлах дугаар, төрөл, огноо зэрэг metadata буцаана.
 */
const r = Router();
r.use(requireRole('MANAGER'));

const httpsUrl = z
  .string()
  .trim()
  .max(2048)
  .url('URL буруу байна.')
  .refine((u) => u.startsWith('https://'), 'Зөвхөн HTTPS холбоос зөвшөөрнө.');
const optionalHttpsUrl = z.union([httpsUrl, z.literal('').transform(() => null), z.null()]).optional();
const idParam = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw notFound();
  return n;
};

// ───────────── Зураг 69 Менежерийн самбар (нэгтгэл тоо, хувийн мэдээлэлгүй) ─────────────
r.get(
  '/dashboard',
  wrap(async (_req, res) => {
    const count = async (sql) => Number((await one(sql)).n);
    res.json(
      await loadCards({
        unassigned: () => count("SELECT COUNT(*) AS n FROM applications WHERE status <> 'DRAFT' AND assigned_operator_id IS NULL"),
        assignedOpen: () =>
          count(
            "SELECT COUNT(*) AS n FROM applications WHERE status IN ('SUBMITTED','IN_REVIEW','INCOMPLETE') AND assigned_operator_id IS NOT NULL",
          ),
        versions: async () => {
          const v = await one(
            'SELECT SUM(published_at IS NOT NULL) AS published, SUM(published_at IS NULL) AS drafts FROM visa_info_versions',
          );
          return { published: Number(v.published || 0), drafts: Number(v.drafts || 0) };
        },
        activeOperators: () =>
          count("SELECT COUNT(*) AS n FROM users u JOIN roles r ON r.role_id = u.role_id WHERE r.code = 'OPERATOR' AND u.is_active = 1"),
        auditLast7Days: () => count('SELECT COUNT(*) AS n FROM audit_events WHERE occurred_at >= CURRENT_TIMESTAMP(6) - INTERVAL 7 DAY'),
      }),
    );
  }),
);

// ───────────── Визийн мэдээлэл: идэвхтэй визийн төрөл ба хувилбарууд ─────────────
r.get(
  '/visa-types',
  wrap(async (_req, res) => {
    const rows = await query(
      `SELECT t.*, c.iso_code, c.name_mn AS country_name, c.service_status,
            (SELECT COUNT(*) FROM visa_info_versions v WHERE v.visa_type_id = t.visa_type_id) AS version_count,
            (SELECT MAX(v.version_no) FROM visa_info_versions v WHERE v.visa_type_id = t.visa_type_id AND v.published_at IS NOT NULL) AS published_no,
            (SELECT v.name_mn FROM visa_info_versions v WHERE v.visa_type_id = t.visa_type_id ORDER BY v.version_no DESC LIMIT 1) AS latest_name
       FROM visa_types t JOIN countries c ON c.country_id = t.country_id ORDER BY c.name_mn, t.code`,
    );
    res.json({
      visaTypes: rows.map((t) => ({
        id: t.visa_type_id,
        code: t.code,
        isActive: !!t.is_active,
        country: { id: t.country_id, iso: t.iso_code, name: t.country_name, serviceStatus: t.service_status },
        versionCount: Number(t.version_count),
        publishedVersionNo: t.published_no,
        latestName: t.latest_name,
      })),
    });
  }),
);

// ───────────── UC-07 Визийн лавлахыг удирдах — Зураг 64 Мэдээллийн хувилбар ─────────────
function serializeVersion(v) {
  return {
    id: v.version_id,
    visaTypeId: v.visa_type_id,
    versionNo: v.version_no,
    nameMn: v.name_mn,
    description: v.description,
    sourceOrg: v.source_org,
    sourceUrl: v.source_url,
    verifiedAt: v.verified_at,
    verifiedBy: v.verifier_name ?? null,
    createdAt: v.created_at,
    publishedAt: v.published_at,
    publishedBy: v.publisher_name ?? null,
    createdBy: v.creator_name,
    requirementCount: v.req_count !== undefined ? Number(v.req_count) : undefined,
    applicationCount: v.app_count !== undefined ? Number(v.app_count) : undefined,
  };
}

r.get(
  '/visa-types/:id/versions',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    const t = await one(
      'SELECT t.*, c.name_mn AS country_name, c.iso_code FROM visa_types t JOIN countries c ON c.country_id = t.country_id WHERE visa_type_id = ?',
      [id],
    );
    if (!t) throw notFound('Визийн төрөл олдсонгүй.');
    const rows = await query(
      `SELECT v.*, u.display_name AS creator_name,
            (SELECT COUNT(*) FROM visa_requirements q WHERE q.version_id = v.version_id) AS req_count,
            (SELECT COUNT(*) FROM applications a WHERE a.version_id = v.version_id) AS app_count
       FROM visa_info_versions v JOIN users u ON u.user_id = v.created_by WHERE v.visa_type_id = ? ORDER BY v.version_no DESC`,
      [id],
    );
    res.json({
      visaType: { id: t.visa_type_id, code: t.code, isActive: !!t.is_active, country: { name: t.country_name, iso: t.iso_code } },
      versions: rows.map(serializeVersion),
    });
  }),
);

const versionSchema = z.object({
  nameMn: z.string().trim().min(2, 'Нэр оруулна уу.').max(180),
  description: z.string().trim().max(20000).optional().default(''),
  sourceOrg: z.string().trim().max(200).optional().default(''),
  sourceUrl: optionalHttpsUrl,
  verifiedAt: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Огноо буруу.'), z.literal('').transform(() => null), z.null()]).optional(),
});

// Шинэ хувилбар (хоосон эсвэл нийтэлсэн хувилбараас хуулж). version_no-г сервер тооцоолно.
r.post(
  '/visa-types/:id/versions',
  wrap(async (req, res) => {
    const typeId = idParam(req.params.id);
    const copyFrom = req.body?.copyFromVersionId ? Number(req.body.copyFromVersionId) : null;
    const d = copyFrom ? null : parse(versionSchema, req.body);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const out = await tx(async (q) => {
          const t = (await q('SELECT visa_type_id FROM visa_types WHERE visa_type_id = ? FOR UPDATE', [typeId]))[0];
          if (!t) throw notFound('Визийн төрөл олдсонгүй.');
          const next = Number(
            (await q('SELECT COALESCE(MAX(version_no),0)+1 AS n FROM visa_info_versions WHERE visa_type_id = ?', [typeId]))[0].n,
          );
          let src = d;
          let srcReqs = [];
          if (copyFrom) {
            const sv = (await q('SELECT * FROM visa_info_versions WHERE version_id = ? AND visa_type_id = ?', [copyFrom, typeId]))[0];
            if (!sv) throw notFound('Хуулах хувилбар олдсонгүй.');
            src = {
              nameMn: sv.name_mn,
              description: sv.description,
              sourceOrg: sv.source_org,
              sourceUrl: sv.source_url,
              verifiedAt: sv.verified_at,
              verifiedBy: sv.verified_by,
            };
            srcReqs = await q('SELECT * FROM visa_requirements WHERE version_id = ?', [copyFrom]);
          }
          const ins = await q(
            `INSERT INTO visa_info_versions (visa_type_id, version_no, name_mn, description, source_org, source_url, verified_at, verified_by, created_by)
           VALUES (?,?,?,?,?,?,?,?,?)`,
            [
              typeId,
              next,
              src.nameMn,
              src.description || null,
              src.sourceOrg || null,
              src.sourceUrl ?? null,
              src.verifiedAt ?? null,
              src.verifiedAt ? (src.verifiedBy ?? req.user.id) : null,
              req.user.id,
            ],
          );
          for (const sr of srcReqs) {
            const insReq = await q(
              `INSERT INTO visa_requirements (version_id, code, title, instructions, applies_to, original_or_copy, translation_note, is_required, sort_order)
               VALUES (?,?,?,?,?,?,?,?,?)`,
              [
                ins.insertId,
                sr.code,
                sr.title,
                sr.instructions,
                sr.applies_to,
                sr.original_or_copy,
                sr.translation_note,
                sr.is_required,
                sr.sort_order,
              ],
            );
            // Баримтын төрлийн холболтыг хамт хуулна (migration 013)
            await q(
              'INSERT INTO requirement_document_types (requirement_id, type_code) SELECT ?, type_code FROM requirement_document_types WHERE requirement_id = ?',
              [insReq.insertId, sr.requirement_id],
            );
          }
          await audit(req, { action: 'VERSION_CREATE', entityType: 'visa_info_version', entityKey: ins.insertId }, q);
          return { id: ins.insertId, versionNo: next };
        });
        return res.status(201).json(out);
      } catch (e) {
        if (e.code !== 'ER_DUP_ENTRY' || attempt === 2) throw e;
      }
    }
  }),
);

async function loadVersion(id) {
  const v = await one(
    `SELECT v.*, u.display_name AS creator_name, uv.display_name AS verifier_name, up.display_name AS publisher_name, t.code AS type_code, c.name_mn AS country_name
       FROM visa_info_versions v JOIN users u ON u.user_id = v.created_by
       LEFT JOIN users uv ON uv.user_id = v.verified_by
       LEFT JOIN users up ON up.user_id = v.published_by
       JOIN visa_types t ON t.visa_type_id = v.visa_type_id JOIN countries c ON c.country_id = t.country_id
      WHERE v.version_id = ?`,
    [id],
  );
  if (!v) throw notFound('Хувилбар олдсонгүй.');
  return v;
}

r.get(
  '/versions/:id',
  wrap(async (req, res) => {
    const v = await loadVersion(idParam(req.params.id));
    const reqs = await query('SELECT * FROM visa_requirements WHERE version_id = ? ORDER BY sort_order, requirement_id', [v.version_id]);
    const maps = await query(
      'SELECT m.requirement_id, m.type_code FROM requirement_document_types m JOIN visa_requirements r ON r.requirement_id = m.requirement_id WHERE r.version_id = ?',
      [v.version_id],
    );
    const typesOf = (id) => maps.filter((m) => m.requirement_id === id).map((m) => m.type_code);
    res.json({
      documentTypes: (await query('SELECT code, name_mn FROM document_types WHERE is_active = 1 ORDER BY sort_order')).map((t) => ({
        code: t.code,
        name: t.name_mn,
      })),
      version: { ...serializeVersion(v), typeCode: v.type_code, countryName: v.country_name },
      requirements: reqs.map((q) => ({
        id: q.requirement_id,
        code: q.code,
        title: q.title,
        instructions: q.instructions,
        appliesTo: q.applies_to,
        originalOrCopy: q.original_or_copy,
        translationNote: q.translation_note,
        isRequired: !!q.is_required,
        sortOrder: q.sort_order,
        documentTypes: typesOf(q.requirement_id),
      })),
    });
  }),
);

/** Нийтэлсэн хувилбарыг шууд засахгүй — хуулж шинэ хувилбар үүсгэнэ. */
async function lockDraftVersion(q, id) {
  const v = (await q('SELECT version_id, published_at FROM visa_info_versions WHERE version_id = ? FOR UPDATE', [id]))[0];
  if (!v) throw notFound('Хувилбар олдсонгүй.');
  if (v.published_at) throw conflict('Нийтэлсэн хувилбарыг засахгүй. Хуулж шинэ хувилбар үүсгэнэ үү.');
  return v;
}

r.put(
  '/versions/:id',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    const d = parse(versionSchema, req.body);
    await tx(async (q) => {
      await lockDraftVersion(q, id);
      // Шалгасан ажилтан (тайлан 5.2): огноо өөрчлөгдвөл хадгалсан менежер. SET зүүнээс баруун тийш үнэлэгддэг тул verified_by эхэнд.
      const vAt = d.verifiedAt ?? null;
      await q(
        `UPDATE visa_info_versions
            SET verified_by = CASE WHEN ? IS NULL THEN NULL WHEN verified_at <=> ? AND verified_by IS NOT NULL THEN verified_by ELSE ? END,
                name_mn=?, description=?, source_org=?, source_url=?, verified_at=?
          WHERE version_id=?`,
        [vAt, vAt, req.user.id, d.nameMn, d.description || null, d.sourceOrg || null, d.sourceUrl ?? null, vAt, id],
      );
      await audit(req, { action: 'VERSION_UPDATE', entityType: 'visa_info_version', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

// BR-04 / FR-11: эх сурвалж, шалгасан огноо, шаардлагагүй бол нийтлэхгүй
r.post(
  '/versions/:id/publish',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    await tx(async (q) => {
      await lockDraftVersion(q, id);
      const v = (await q('SELECT * FROM visa_info_versions WHERE version_id = ?', [id]))[0];
      const n = Number((await q('SELECT COUNT(*) AS n FROM visa_requirements WHERE version_id = ?', [id]))[0].n);
      const fields = {};
      if (!v.source_org) fields.sourceOrg = 'Эх байгууллага заавал.';
      if (!v.source_url) fields.sourceUrl = 'Эх сурвалжийн холбоос заавал.';
      if (!v.verified_at) fields.verifiedAt = 'Шалгасан огноо заавал.';
      if (!v.name_mn) fields.nameMn = 'Нэр заавал.';
      if (n === 0) fields.requirements = 'Дор хаяж нэг материалын шаардлага нэмнэ үү.';
      if (Object.keys(fields).length) throw badRequest('Нийтлэхэд шаардлагатай мэдээлэл дутуу байна.', { fields });
      await q('UPDATE visa_info_versions SET published_at = CURRENT_TIMESTAMP(6), published_by = ? WHERE version_id = ?', [
        req.user.id,
        id,
      ]);
      await audit(req, { action: 'VERSION_PUBLISH', entityType: 'visa_info_version', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

r.delete(
  '/versions/:id',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    await tx(async (q) => {
      await lockDraftVersion(q, id);
      const n = Number((await q('SELECT COUNT(*) AS n FROM applications WHERE version_id = ?', [id]))[0].n);
      if (n) throw conflict('Мэдүүлэгтэй холбоотой хувилбарыг устгахгүй.');
      await q('DELETE FROM visa_requirements WHERE version_id = ?', [id]);
      await q('DELETE FROM visa_info_versions WHERE version_id = ?', [id]);
      await audit(req, { action: 'VERSION_DELETE', entityType: 'visa_info_version', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

// ───────────── UC-07 — Зураг 65 Бүрдүүлэх материалын шаардлага ─────────────
const reqSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Код оруулна уу.')
    .max(40)
    .regex(/^[A-Z0-9_-]+$/, 'Код: латин том үсэг, тоо, _ -'),
  title: z.string().trim().min(2, 'Нэр оруулна уу.').max(200),
  instructions: z.string().trim().max(5000).optional().default(''),
  appliesTo: z.string().trim().max(300).optional().default(''),
  originalOrCopy: z
    .union([z.enum(['ORIGINAL', 'COPY', 'BOTH']), z.literal(''), z.null()])
    .optional()
    .transform((v) => v || null),
  translationNote: z.string().trim().max(500).optional().default(''),
  isRequired: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(65535).default(0),
});

r.post(
  '/versions/:id/requirements',
  wrap(async (req, res) => {
    const vid = idParam(req.params.id);
    const d = parse(reqSchema, req.body);
    try {
      const id = await tx(async (q) => {
        await lockDraftVersion(q, vid);
        const ins = await q(
          `INSERT INTO visa_requirements (version_id, code, title, instructions, applies_to, original_or_copy, translation_note, is_required, sort_order)
           VALUES (?,?,?,?,?,?,?,?,?)`,
          [
            vid,
            d.code,
            d.title,
            d.instructions || null,
            d.appliesTo || null,
            d.originalOrCopy,
            d.translationNote || null,
            d.isRequired,
            d.sortOrder,
          ],
        );
        await audit(req, { action: 'REQUIREMENT_CREATE', entityType: 'visa_requirement', entityKey: ins.insertId }, q);
        return ins.insertId;
      });
      res.status(201).json({ id });
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw conflict('Нэг хувилбарт код давхардаж байна.', { fields: { code: 'Код давхардаж байна.' } });
      throw e;
    }
  }),
);

r.put(
  '/requirements/:id',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    const d = parse(reqSchema, req.body);
    try {
      await tx(async (q) => {
        const row = (await q('SELECT version_id FROM visa_requirements WHERE requirement_id = ?', [id]))[0];
        if (!row) throw notFound('Шаардлага олдсонгүй.');
        await lockDraftVersion(q, row.version_id);
        await q(
          `UPDATE visa_requirements SET code=?, title=?, instructions=?, applies_to=?, original_or_copy=?, translation_note=?, is_required=?, sort_order=?
            WHERE requirement_id=?`,
          [
            d.code,
            d.title,
            d.instructions || null,
            d.appliesTo || null,
            d.originalOrCopy,
            d.translationNote || null,
            d.isRequired,
            d.sortOrder,
            id,
          ],
        );
        await audit(req, { action: 'REQUIREMENT_UPDATE', entityType: 'visa_requirement', entityKey: id }, q);
      });
      res.json({ ok: true });
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw conflict('Нэг хувилбарт код давхардаж байна.', { fields: { code: 'Код давхардаж байна.' } });
      throw e;
    }
  }),
);

r.delete(
  '/requirements/:id',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    await tx(async (q) => {
      const row = (await q('SELECT version_id FROM visa_requirements WHERE requirement_id = ?', [id]))[0];
      if (!row) throw notFound('Шаардлага олдсонгүй.');
      await lockDraftVersion(q, row.version_id);
      await q('DELETE FROM visa_requirements WHERE requirement_id = ?', [id]);
      await audit(req, { action: 'REQUIREMENT_DELETE', entityType: 'visa_requirement', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

/**
 * Шаардлагад тохирох баримтын төрлүүд (профайлаас автоматаар хавсаргахад). Нийтэлсэн хувилбарт ч зөвшөөрнө (D-62):
 * нийтэд харагдах агуулга (нэр, заавар, эх сурвалж) өөрчлөгдөхгүй, зөвхөн автомат бөглөлтийн санал. Audit-тай.
 */
r.put(
  '/requirements/:id/document-types',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    const { typeCodes } = parse(z.object({ typeCodes: z.array(z.string().trim().min(1).max(40)).max(10) }), req.body);
    const codes = [...new Set(typeCodes)];
    await tx(async (q) => {
      if (!(await q('SELECT requirement_id FROM visa_requirements WHERE requirement_id = ? FOR UPDATE', [id]))[0])
        throw notFound('Шаардлага олдсонгүй.');
      if (codes.length) {
        const known = await q('SELECT code FROM document_types WHERE code IN (?) AND is_active = 1', [codes]);
        if (known.length !== codes.length) throw badRequest('Баримтын төрөл буруу байна.');
      }
      await q('DELETE FROM requirement_document_types WHERE requirement_id = ?', [id]);
      for (const c of codes) await q('INSERT INTO requirement_document_types (requirement_id, type_code) VALUES (?, ?)', [id, c]);
      await audit(req, { action: 'REQUIREMENT_DOCTYPES_SET', entityType: 'visa_requirement', entityKey: id }, q);
    });
    res.json({ requirementId: id, documentTypes: codes });
  }),
);

// ───────────── UC-08 Мэдүүлгийн хуваарилалтыг удирдах — Зураг 67 (зөвхөн metadata) ─────────────
r.get(
  '/assignments',
  wrap(async (req, res) => {
    const filter = ['unassigned', 'assigned', 'all'].includes(req.query.filter) ? req.query.filter : 'unassigned';
    const where = ["a.status <> 'DRAFT'"];
    if (filter === 'unassigned') where.push('a.assigned_operator_id IS NULL');
    if (filter === 'assigned') where.push('a.assigned_operator_id IS NOT NULL');
    const params = [];
    const search = String(req.query.q || '')
      .trim()
      .slice(0, 40);
    if (search) {
      where.push('a.public_id LIKE ?');
      params.push(`%${search}%`);
    }
    const rows = await query(
      `SELECT a.public_id, a.status, a.submitted_at, a.assigned_operator_id, t.code, c.name_mn AS country_name, uo.display_name AS operator_name
       FROM applications a JOIN visa_info_versions v ON v.version_id = a.version_id JOIN visa_types t ON t.visa_type_id = v.visa_type_id
       JOIN countries c ON c.country_id = t.country_id LEFT JOIN users uo ON uo.user_id = a.assigned_operator_id
      WHERE ${where.join(' AND ')} ORDER BY a.submitted_at ASC LIMIT 500`,
      params,
    );
    const ops = await query(
      `SELECT u.user_id, u.display_name,
            (SELECT COUNT(*) FROM applications a WHERE a.assigned_operator_id = u.user_id AND a.status IN ('SUBMITTED','IN_REVIEW','INCOMPLETE')) AS load_n
       FROM users u JOIN roles r ON r.role_id = u.role_id WHERE r.code = 'OPERATOR' AND u.is_active = 1 ORDER BY u.display_name`,
    );
    res.json({
      items: rows.map((a) => ({
        publicId: a.public_id,
        status: a.status,
        statusLabel: STATUS_LABEL[a.status],
        submittedAt: a.submitted_at,
        visaCode: a.code,
        country: a.country_name,
        operatorId: a.assigned_operator_id,
        operatorName: a.operator_name,
      })),
      operators: ops.map((o) => ({ id: o.user_id, name: o.display_name, openCount: Number(o.load_n) })),
    });
  }),
);

/** Нэг мэдүүлгийг хуваарилах/цуцлах (транзакц дотор). Зэрэгцээ өөрчлөлт → 409 (expectedOperatorId). */
async function assignOne(q, req, publicId, operatorId, expectedOperatorId) {
  const a = (
    await q(
      "SELECT application_id, public_id, assigned_operator_id, status FROM applications WHERE public_id = ? AND status <> 'DRAFT' FOR UPDATE",
      [publicId],
    )
  )[0];
  if (!a) throw notFound(`Мэдүүлэг олдсонгүй: ${publicId}`);
  if ((a.assigned_operator_id ?? null) !== expectedOperatorId) {
    throw conflict('Хуваарилалт өөр хэрэглэгчээр өөрчлөгдсөн байна. Дахин уншина уу.', { conflicts: [a.public_id] });
  }
  let status = a.status;
  const hasReview = Number((await q('SELECT COUNT(*) AS n FROM reviews WHERE application_id = ?', [a.application_id]))[0].n) > 0;
  if (!hasReview) status = operatorId ? 'IN_REVIEW' : 'SUBMITTED';
  await q('UPDATE applications SET assigned_operator_id = ?, assigned_at = ?, status = ? WHERE application_id = ?', [
    operatorId,
    operatorId ? new Date() : null,
    status,
    a.application_id,
  ]);
  await audit(
    req,
    {
      action: operatorId ? (a.assigned_operator_id ? 'APP_REASSIGN' : 'APP_ASSIGN') : 'APP_UNASSIGN',
      entityType: 'application',
      entityKey: a.public_id,
      applicationId: a.application_id,
    },
    q,
  );
  if (operatorId) await notify(q, { userId: operatorId, kind: 'APP_ASSIGNED', applicationId: a.application_id, ref: a.public_id });
}

async function requireActiveOperator(q, operatorId) {
  if (!operatorId) return;
  const op = (
    await q(
      "SELECT u.user_id FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ? AND r.code = 'OPERATOR' AND u.is_active = 1",
      [operatorId],
    )
  )[0];
  // UC-08 E2: оператор идэвхгүй болсон (эсвэл оператор биш) → 409, жагсаалтыг дахин уншуулна
  if (!op)
    throw conflict('Сонгосон оператор идэвхгүй болсон байна. Жагсаалтыг дахин уншина уу.', {
      fields: { operatorId: 'Идэвхтэй оператор сонгоно уу.' },
    });
}

r.put(
  '/assignments/:publicId',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        operatorId: z.number().int().positive().nullable(),
        expectedOperatorId: z.number().int().positive().nullable(),
      }),
      req.body,
    );
    await tx(async (q) => {
      await requireActiveOperator(q, d.operatorId);
      await assignOne(q, req, req.params.publicId, d.operatorId, d.expectedOperatorId);
    });
    kickMailer();
    res.json({ ok: true });
  }),
);

/**
 * Үе 4 — олноор хуваарилах (≤100). Бүгд эсвэл юу ч биш: аль нэг нь зэрэгцээ өөрчлөгдсөн бол бүхэлд нь буцааж,
 * зөрсөн дугааруудыг 409-д заана.
 */
r.put(
  '/assignments',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        operatorId: z.number().int().positive(),
        items: z
          .array(z.object({ publicId: z.string().min(1).max(36), expectedOperatorId: z.number().int().positive().nullable() }))
          .min(1, 'Дор хаяж нэг мэдүүлэг сонгоно уу.')
          .max(100, 'Нэг удаад 100 хүртэл мэдүүлэг.'),
      }),
      req.body,
    );
    const unique = new Set(d.items.map((x) => x.publicId));
    if (unique.size !== d.items.length) throw badRequest('Давхардсан мэдүүлэг байна.');
    await tx(async (q) => {
      await requireActiveOperator(q, d.operatorId);
      const conflicts = [];
      for (const it of d.items) {
        try {
          await assignOne(q, req, it.publicId, d.operatorId, it.expectedOperatorId);
        } catch (e) {
          if (e.status !== 409) throw e;
          conflicts.push(it.publicId);
        }
      }
      if (conflicts.length)
        throw conflict(`${conflicts.length} мэдүүлгийн хуваарилалт өөрчлөгдсөн байна. Дахин уншаад сонгоно уу.`, { conflicts });
    });
    kickMailer();
    res.json({ ok: true, assigned: d.items.length });
  }),
);

// ───────────── Зураг 68 Үйлдлийн бүртгэл (зөвхөн унших, засах/устгах endpoint байхгүй) ─────────────
r.get(
  '/audit',
  wrap(async (req, res) => {
    const f = parse(
      z.object({
        from: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        to: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        action: z.string().max(64).optional(),
        actor: z.string().max(254).optional(),
        page: z.coerce.number().int().min(1).default(1),
      }),
      req.query,
    );
    const where = ['1=1'];
    const params = [];
    if (f.from) {
      where.push('e.occurred_at >= ?');
      params.push(`${f.from} 00:00:00`);
    }
    if (f.to) {
      where.push('e.occurred_at < DATE_ADD(?, INTERVAL 1 DAY)');
      params.push(f.to);
    }
    if (f.action) {
      where.push('e.action = ?');
      params.push(f.action);
    }
    if (f.actor) {
      where.push('u.email LIKE ?');
      params.push(`%${f.actor}%`);
    }
    const pageSize = 50;
    const total = await one(
      `SELECT COUNT(*) AS n FROM audit_events e LEFT JOIN users u ON u.user_id = e.actor_id WHERE ${where.join(' AND ')}`,
      params,
    );
    const rows = await query(
      `SELECT e.*, u.email AS actor_email, u.display_name AS actor_name, a.public_id AS app_ref
       FROM audit_events e LEFT JOIN users u ON u.user_id = e.actor_id LEFT JOIN applications a ON a.application_id = e.application_id
      WHERE ${where.join(' AND ')} ORDER BY e.event_id DESC LIMIT ? OFFSET ?`,
      [...params, pageSize, (f.page - 1) * pageSize],
    );
    const actions = await query('SELECT DISTINCT action FROM audit_events ORDER BY action');
    res.json({
      total: Number(total.n),
      page: f.page,
      pageSize,
      actions: actions.map((a) => a.action),
      items: rows.map((e) => ({
        id: e.event_id,
        action: e.action,
        entityType: e.entity_type,
        entityKey: e.entity_key,
        requestId: e.request_id,
        actor: e.actor_email ? `${e.actor_name} <${e.actor_email}>` : '—',
        applicationRef: e.app_ref,
        occurredAt: e.occurred_at,
      })),
    });
  }),
);

export default r;
