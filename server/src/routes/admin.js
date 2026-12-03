import { Router } from 'express';
import { hashPassword } from '../lib/password.js';
import crypto from 'node:crypto';
import { z } from 'zod';
import { query, one, tx } from '../db.js';
import { wrap, parse, notFound, conflict, badRequest } from '../lib/errors.js';
import { audit } from '../lib/audit.js';
import { loadCards } from '../lib/cards.js';
import { safePortalUrl } from '../lib/portalUrl.js';
import { requireRole, revokeSessions } from '../middleware/auth.js';
import { passwordSchema } from './auth.js';

/**
 * UC-09 Системийн бүртгэлийг удирдах (Админ, BR-10): зөвхөн улс, визийн төрөл, ажилтны бүртгэлийг нэмэх, засах, устгах
 * (холбоостой бол идэвхгүй болгох). Визийн лавлахын агуулга (BR-12) ба хуваарилалт (BR-11) нь менежерийнх — routes/manager.js.
 * Админы эрх нь хувийн анкет, хавсралтыг унших эрх БИШ (BR-02) — энд анкет/файлын endpoint байхгүй.
 */
const r = Router();
r.use(requireRole('ADMIN'));

const httpsUrl = z
  .string()
  .trim()
  .max(2048)
  .url('URL буруу байна.')
  .refine((u) => u.startsWith('https://'), 'Зөвхөн HTTPS холбоос зөвшөөрнө.')
  .refine((u) => !!safePortalUrl(u), 'Холбоос хүчингүй байна (нэвтрэх нэр/нууц үг агуулахгүй).');
const optionalHttpsUrl = z.union([httpsUrl, z.literal('').transform(() => null), z.null()]).optional();
const idParam = (v) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw notFound();
  return n;
};

// ───────────── Зураг 61 Админы самбар — зөвхөн бүртгэлийн нэгтгэл (мэдүүлгийн тоо, хувийн мэдээлэлгүй) ─────────────
r.get(
  '/dashboard',
  wrap(async (_req, res) => {
    res.json(
      await loadCards({
        countries: async () =>
          Object.fromEntries(
            (await query('SELECT service_status, COUNT(*) AS n FROM countries GROUP BY service_status')).map((c) => [
              c.service_status,
              Number(c.n),
            ]),
          ),
        visaTypes: async () => {
          const t = await one('SELECT COUNT(*) AS n, SUM(is_active) AS active FROM visa_types');
          return { total: Number(t.n || 0), active: Number(t.active || 0) };
        },
        activeUsers: async () => {
          const by = {};
          for (const u of await query(
            'SELECT r.code, COUNT(*) AS n FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.is_active = 1 GROUP BY r.code',
          ))
            by[u.code] = Number(u.n);
          return by;
        },
      }),
    );
  }),
);

// ───────────── Зураг 62 Улс ─────────────
const countrySchema = z.object({
  isoCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2 код (2 үсэг).'),
  nameMn: z.string().trim().min(2, 'Монгол нэрийг оруулна уу.').max(100),
  serviceStatus: z.enum(['ACTIVE', 'COMING_SOON', 'DISABLED']),
  officialResultUrl: optionalHttpsUrl,
});

r.get(
  '/countries',
  wrap(async (_req, res) => {
    const rows = await query(
      `SELECT c.*, (SELECT COUNT(*) FROM visa_types t WHERE t.country_id = c.country_id) AS type_count FROM countries c ORDER BY c.name_mn`,
    );
    res.json({
      countries: rows.map((c) => ({
        id: c.country_id,
        isoCode: c.iso_code,
        nameMn: c.name_mn,
        serviceStatus: c.service_status,
        officialResultUrl: c.official_result_url,
        typeCount: Number(c.type_count),
      })),
    });
  }),
);

async function saveCountry(req, res, id) {
  const d = parse(countrySchema, req.body);
  try {
    const key = await tx(async (q) => {
      let cid = id;
      let urlChanged = false;
      if (id) {
        const prev = (await q('SELECT official_result_url FROM countries WHERE country_id = ? FOR UPDATE', [id]))[0];
        if (!prev) throw notFound('Улс олдсонгүй.');
        urlChanged = (prev.official_result_url ?? null) !== (d.officialResultUrl ?? null);
        const u = await q('UPDATE countries SET iso_code=?, name_mn=?, service_status=?, official_result_url=? WHERE country_id=?', [
          d.isoCode,
          d.nameMn,
          d.serviceStatus,
          d.officialResultUrl ?? null,
          id,
        ]);
        if (!u.affectedRows) throw notFound('Улс олдсонгүй.');
      } else {
        cid = (
          await q('INSERT INTO countries (iso_code, name_mn, service_status, official_result_url) VALUES (?,?,?,?)', [
            d.isoCode,
            d.nameMn,
            d.serviceStatus,
            d.officialResultUrl ?? null,
          ])
        ).insertId;
      }
      await audit(req, { action: id ? 'COUNTRY_UPDATE' : 'COUNTRY_CREATE', entityType: 'country', entityKey: d.isoCode }, q);
      // UC-05/UC-09: албан хариуны порталын холбоос өөрчлөгдсөнийг тусад нь (URL-ийг өөрийг нь биш) тэмдэглэнэ
      if (urlChanged) await audit(req, { action: 'COUNTRY_RESULT_URL_UPDATE', entityType: 'country', entityKey: d.isoCode }, q);
      return cid;
    });
    res.status(id ? 200 : 201).json({ id: key });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw conflict('ISO код давхардаж байна.', { fields: { isoCode: 'ISO код давхардаж байна.' } });
    throw e;
  }
}
r.post(
  '/countries',
  wrap((req, res) => saveCountry(req, res, null)),
);
r.put(
  '/countries/:id',
  wrap((req, res) => saveCountry(req, res, idParam(req.params.id))),
);
r.delete(
  '/countries/:id',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    const c = await one(
      'SELECT iso_code, (SELECT COUNT(*) FROM visa_types t WHERE t.country_id = c.country_id) AS n FROM countries c WHERE country_id = ?',
      [id],
    );
    if (!c) throw notFound('Улс олдсонгүй.');
    if (Number(c.n) > 0) throw conflict('Визийн төрөлтэй холбоотой улсыг устгахгүй. Төлөвийг нь өөрчилнө үү.');
    await tx(async (q) => {
      await q('DELETE FROM countries WHERE country_id = ?', [id]);
      await audit(req, { action: 'COUNTRY_DELETE', entityType: 'country', entityKey: c.iso_code }, q);
    });
    res.json({ ok: true });
  }),
);

// ───────────── Зураг 63 Визийн төрөл (мэдээллийн хувилбарыг админ засахгүй — менежер) ─────────────
r.get(
  '/visa-types',
  wrap(async (_req, res) => {
    const rows = await query(
      `SELECT t.*, c.iso_code, c.name_mn AS country_name,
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
        country: { id: t.country_id, iso: t.iso_code, name: t.country_name },
        versionCount: Number(t.version_count),
        publishedVersionNo: t.published_no,
        latestName: t.latest_name,
      })),
    });
  }),
);

const typeSchema = z.object({
  countryId: z.coerce.number().int().positive('Улс сонгоно уу.'),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(1, 'Код оруулна уу.')
    .max(30)
    .regex(/^[A-Z0-9-]+$/, 'Код: латин том үсэг, тоо, зураас.'),
  isActive: z.boolean(),
});
async function saveType(req, res, id) {
  const d = parse(typeSchema, req.body);
  try {
    const key = await tx(async (q) => {
      let tid = id;
      if (id) {
        const u = await q('UPDATE visa_types SET country_id=?, code=?, is_active=? WHERE visa_type_id=?', [
          d.countryId,
          d.code,
          d.isActive,
          id,
        ]);
        if (!u.affectedRows) throw notFound('Визийн төрөл олдсонгүй.');
      } else {
        tid = (await q('INSERT INTO visa_types (country_id, code, is_active) VALUES (?,?,?)', [d.countryId, d.code, d.isActive])).insertId;
      }
      await audit(req, { action: id ? 'VISA_TYPE_UPDATE' : 'VISA_TYPE_CREATE', entityType: 'visa_type', entityKey: tid }, q);
      return tid;
    });
    res.status(id ? 200 : 201).json({ id: key });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY')
      throw conflict('Энэ улсад ижил код бүртгэлтэй байна.', { fields: { code: 'Улс дотор код давхардаж байна.' } });
    if (e.code === 'ER_NO_REFERENCED_ROW_2') throw badRequest('Улс олдсонгүй.');
    throw e;
  }
}
r.post(
  '/visa-types',
  wrap((req, res) => saveType(req, res, null)),
);
r.put(
  '/visa-types/:id',
  wrap((req, res) => saveType(req, res, idParam(req.params.id))),
);
// UC-09 A2: хувилбар (тэгэхээр мэдүүлэг) холбоостой төрлийг устгахгүй — идэвхгүй болгохыг санал болгоно
r.delete(
  '/visa-types/:id',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    await tx(async (q) => {
      const t = (
        await q(
          'SELECT visa_type_id, (SELECT COUNT(*) FROM visa_info_versions v WHERE v.visa_type_id = t.visa_type_id) AS n FROM visa_types t WHERE visa_type_id = ? FOR UPDATE',
          [id],
        )
      )[0];
      if (!t) throw notFound('Визийн төрөл олдсонгүй.');
      if (Number(t.n) > 0) throw conflict('Мэдээллийн хувилбартай холбоотой төрлийг устгахгүй. Идэвхгүй болгоно уу.');
      await q('DELETE FROM visa_types WHERE visa_type_id = ?', [id]);
      await audit(req, { action: 'VISA_TYPE_DELETE', entityType: 'visa_type', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

// ───────────── Зураг 66 Хэрэглэгч ба эрх ─────────────
const STAFF = ['OPERATOR', 'MANAGER', 'ADMIN'];
const staffRole = z.enum(STAFF, { error: 'OPERATOR, MANAGER эсвэл ADMIN эрх сонгоно уу.' });

/** Сүүлийн идэвхтэй админ, нээлттэй хуваарилалттай операторыг хамгаална (BR-10, UC-09 A2). */
async function guardStaffChange(q, u, { deactivate = false, newRole = u.role } = {}) {
  const leavesAdmin = u.role === 'ADMIN' && (deactivate || newRole !== 'ADMIN');
  if (leavesAdmin && u.is_active) {
    const n = Number(
      (
        await q(
          "SELECT COUNT(*) AS n FROM users u JOIN roles r ON r.role_id = u.role_id WHERE r.code='ADMIN' AND u.is_active = 1 AND u.user_id <> ? FOR UPDATE",
          [u.user_id],
        )
      )[0].n,
    );
    if (n === 0) throw conflict('Сүүлийн идэвхтэй админыг идэвхгүй болгох, эрхийг нь өөрчлөхгүй.');
  }
  const leavesOperator = u.role === 'OPERATOR' && (deactivate || newRole !== 'OPERATOR');
  if (leavesOperator) {
    const n = Number(
      (
        await q(
          "SELECT COUNT(*) AS n FROM applications WHERE assigned_operator_id = ? AND status IN ('SUBMITTED','IN_REVIEW','INCOMPLETE')",
          [u.user_id],
        )
      )[0].n,
    );
    if (n > 0) throw conflict(`Энэ операторт ${n} нээлттэй мэдүүлэг хуваарилагдсан. Эхлээд менежер дахин хуваарилна уу.`);
  }
}

r.get(
  '/users',
  wrap(async (req, res) => {
    const role = ['APPLICANT', 'OPERATOR', 'MANAGER', 'ADMIN'].includes(req.query.role) ? req.query.role : null;
    const q = req.query.q ? `%${String(req.query.q).slice(0, 80)}%` : null;
    const rows = await query(
      `SELECT u.user_id, u.public_id, u.email, u.display_name, u.is_active, u.created_at, u.email_verified_at, u.mfa_enabled_at, r.code AS role,
            (SELECT COUNT(*) FROM applications a WHERE a.assigned_operator_id = u.user_id AND a.status IN ('SUBMITTED','IN_REVIEW','INCOMPLETE')) AS open_assignments
       FROM users u JOIN roles r ON r.role_id = u.role_id
      WHERE (? IS NULL OR r.code = ?) AND (? IS NULL OR u.email LIKE ? OR u.display_name LIKE ?)
      ORDER BY r.code, u.display_name LIMIT 500`,
      [role, role, q, q, q],
    );
    res.json({
      users: rows.map((u) => ({
        id: u.user_id,
        email: u.email,
        name: u.display_name,
        role: u.role,
        isActive: !!u.is_active,
        emailVerified: !!u.email_verified_at,
        mfaEnabled: !!u.mfa_enabled_at,
        createdAt: u.created_at,
        openAssignments: Number(u.open_assignments),
      })),
    });
  }),
);

r.post(
  '/users',
  wrap(async (req, res) => {
    const d = parse(
      z.object({
        name: z.string().trim().min(2, 'Нэр оруулна уу.').max(150),
        email: z.string().trim().toLowerCase().email('Имэйлийн хэлбэр буруу байна.').max(254),
        password: passwordSchema,
        role: staffRole,
      }),
      req.body,
    );
    const hash = await hashPassword(d.password);
    try {
      const id = await tx(async (q) => {
        const ins = await q(
          `INSERT INTO users (public_id, role_id, email, password_hash, display_name, email_verified_at)
           VALUES (?, (SELECT role_id FROM roles WHERE code = ?), ?, ?, ?, CURRENT_TIMESTAMP(6))`,
          [crypto.randomUUID(), d.role, d.email, hash, d.name],
        );
        await audit(req, { action: 'STAFF_CREATE', entityType: 'user', entityKey: ins.insertId }, q);
        return ins.insertId;
      });
      res.status(201).json({ id });
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw conflict('Энэ имэйлээр бүртгэл үүссэн байна.', { fields: { email: 'Имэйл давхардаж байна.' } });
      throw e;
    }
  }),
);

r.put(
  '/users/:id/status',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    const { isActive } = parse(z.object({ isActive: z.boolean() }), req.body);
    await tx(async (q) => {
      const u = (
        await q(
          'SELECT u.user_id, u.is_active, r.code AS role FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ? FOR UPDATE',
          [id],
        )
      )[0];
      if (!u) throw notFound('Хэрэглэгч олдсонгүй.');
      if (!isActive) await guardStaffChange(q, u, { deactivate: true });
      await q('UPDATE users SET is_active = ? WHERE user_id = ?', [isActive, id]);
      if (!isActive) await revokeSessions(q, id); // идэвхгүй болгоход бүх сесс даруй хүчингүй
      await audit(req, { action: isActive ? 'USER_ACTIVATE' : 'USER_DEACTIVATE', entityType: 'user', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

// UC-09: ажилтны нэр, эрхийг засах (имэйл — нэвтрэх нэр тул өөрчлөхгүй). Мэдүүлэгчийн эрхийг энд өөрчлөхгүй.
r.put(
  '/users/:id',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    const d = parse(z.object({ name: z.string().trim().min(2, 'Нэр оруулна уу.').max(150), role: staffRole }), req.body);
    await tx(async (q) => {
      const u = (
        await q(
          'SELECT u.user_id, u.is_active, r.code AS role FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ? FOR UPDATE',
          [id],
        )
      )[0];
      if (!u) throw notFound('Хэрэглэгч олдсонгүй.');
      if (!STAFF.includes(u.role)) throw badRequest('Мэдүүлэгчийн бүртгэлийг энд засахгүй.');
      await guardStaffChange(q, u, { newRole: d.role });
      await q('UPDATE users SET display_name = ?, role_id = (SELECT role_id FROM roles WHERE code = ?) WHERE user_id = ?', [
        d.name,
        d.role,
        id,
      ]);
      // Эрх өөрчлөгдвөл бүх сесс хүчингүй (CLAUDE.md §11)
      if (d.role !== u.role) await revokeSessions(q, id);
      await audit(req, { action: d.role !== u.role ? 'USER_ROLE_CHANGE' : 'USER_UPDATE', entityType: 'user', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

// Үе 2: ажилтны 2FA-г дахин тохируулах (утсаа гээсэн г.м.) — дараагийн нэвтрэлтэд QR-аар дахин бүртгүүлнэ
r.post(
  '/users/:id/mfa-reset',
  wrap(async (req, res) => {
    const id = idParam(req.params.id);
    if (id === req.user.id) throw badRequest('Өөрийн 2FA-г өөр админаар дахин тохируулуулна уу.');
    await tx(async (q) => {
      const u = (
        await q('SELECT u.user_id, r.code AS role FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ? FOR UPDATE', [id])
      )[0];
      if (!u) throw notFound('Хэрэглэгч олдсонгүй.');
      if (u.role === 'APPLICANT') throw badRequest('2FA зөвхөн ажилтанд хамаарна.');
      await q('UPDATE users SET mfa_secret_enc = NULL, mfa_key_id = NULL, mfa_enabled_at = NULL, mfa_last_step = NULL WHERE user_id = ?', [
        id,
      ]);
      await q('DELETE FROM mfa_recovery_codes WHERE user_id = ?', [id]);
      await revokeSessions(q, id);
      await audit(req, { action: 'MFA_RESET', entityType: 'user', entityKey: id }, q);
    });
    res.json({ ok: true });
  }),
);

export default r;
