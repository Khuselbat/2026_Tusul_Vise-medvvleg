// Тайлан fmt10 — 4 оролцогч (мэдүүлэгч, оператор, менежер, админ). Эрхийн матриц (NFR-01, BR-02, BR-10–BR-12),
// UC-07 Визийн лавлахыг удирдах, UC-08 Мэдүүлгийн хуваарилалтыг удирдах, UC-09 Системийн бүртгэлийг удирдах.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, client, login, DEMO, newApplicant, submitApplication, assign } from './helpers.js';
import { one, query, pool } from '../src/db.js';
import { loadCards } from '../src/lib/cards.js';

let app, ids, admin, manager, op, me, ref, docId;
before(async () => {
  ({ app, ids } = await setup());
  admin = await login(app, DEMO.admin);
  manager = await login(app, DEMO.manager);
  op = await login(app, DEMO.operator);
  ({ c: me } = await newApplicant(app, 'roles'));
  ref = await submitApplication(me, ids);
  docId = (
    await one(
      'SELECT d.document_id FROM application_documents d JOIN applications a ON a.application_id = d.application_id WHERE a.public_id = ? LIMIT 1',
      [ref],
    )
  ).document_id;
});
after(async () => {
  await pool.end();
});

describe('UC-01 Бүртгүүлэх ба нэвтрэх', () => {
  test('менежер нэвтэрч MANAGER эрхтэй сесс авна (2FA заавал, ажилтан)', async () => {
    const me2 = await manager.get('/api/auth/me');
    assert.equal(me2.body.user.role, 'MANAGER');
    const r = await client(app).post('/api/auth/login', { email: DEMO.manager.email, password: DEMO.manager.password });
    assert.equal(r.status, 200);
    assert.ok(['VERIFY', 'ENROLL'].includes(r.body.mfa), 'ажилтны 2FA');
  });

  test('BR-01: давхардсан имэйлээр бүртгэхгүй; бүртгэл зөвхөн APPLICANT эрх үүсгэнэ', async () => {
    const c = client(app);
    const dup = await c.post('/api/auth/register', {
      displayName: 'Давхар',
      email: DEMO.manager.email,
      password: 'Applicant1234',
      passwordConfirm: 'Applicant1234',
    });
    assert.equal(dup.status, 409);
    const r = await c.post('/api/auth/register', {
      displayName: 'Эрх оролдсон',
      email: 'role.try@example.com',
      password: 'Applicant1234',
      passwordConfirm: 'Applicant1234',
      role: 'ADMIN',
    });
    assert.equal(r.status, 201);
    const row = await one("SELECT r.code FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.email = 'role.try@example.com'");
    assert.equal(row.code, 'APPLICANT');
  });
});

describe('Эрхийн матриц (NFR-01): эрх бүр × API', () => {
  // [method, url, зөвшөөрөгдсөн эрх]
  const M = () => [
    ['get', '/api/app/applications', 'APPLICANT'],
    ['get', '/api/operator/applications', 'OPERATOR'],
    ['get', '/api/manager/dashboard', 'MANAGER'],
    ['get', '/api/manager/visa-types', 'MANAGER'],
    ['get', `/api/manager/versions/${ids.versionId}`, 'MANAGER'],
    ['get', '/api/manager/assignments', 'MANAGER'],
    ['get', '/api/manager/audit', 'MANAGER'],
    ['get', '/api/manager/stats', 'MANAGER'],
    ['get', '/api/admin/dashboard', 'ADMIN'],
    ['get', '/api/admin/countries', 'ADMIN'],
    ['get', '/api/admin/visa-types', 'ADMIN'],
    ['get', '/api/admin/users', 'ADMIN'],
  ];
  const as = () => ({ APPLICANT: me, OPERATOR: op, MANAGER: manager, ADMIN: admin });

  test('зочин → 401, эрхгүй эрх → 403, зөвшөөрөгдсөн → 200', async () => {
    const guest = client(app);
    for (const [m, url, allowed] of M()) {
      assert.equal((await guest[m](url)).status, 401, `guest ${url}`);
      for (const [role, c] of Object.entries(as())) {
        const st = (await c[m](url)).status;
        if (role === allowed) assert.equal(st, 200, `${role} ${url}`);
        else assert.equal(st, 403, `${role} ${url} → ${st}`);
      }
    }
  });

  test('BR-12: админ визийн лавлахыг засах, нийтлэх, хуваарилах боломжгүй (хуучин /api/admin замууд байхгүй)', async () => {
    const t = await one("SELECT visa_type_id FROM visa_types WHERE code='C-3-9'");
    for (const [m, url, body] of [
      ['post', `/api/admin/visa-types/${t.visa_type_id}/versions`, { nameMn: 'x' }],
      ['post', `/api/admin/versions/${ids.versionId}/publish`],
      ['put', `/api/admin/assignments/${ref}`, { operatorId: ids.opId, expectedOperatorId: null }],
      ['get', '/api/admin/audit'],
    ]) {
      const st = (await admin[m](url, body)).status;
      assert.ok([403, 404].includes(st), `${url} → ${st}`);
    }
    for (const [m, url, body] of [
      ['post', `/api/manager/visa-types/${t.visa_type_id}/versions`, { nameMn: 'x' }],
      ['put', `/api/manager/assignments/${ref}`, { operatorId: ids.opId, expectedOperatorId: null }],
    ]) {
      assert.equal((await admin[m](url, body)).status, 403, url);
    }
  });

  test('BR-10: менежер хэрэглэгч, улс, визийн төрлийн бүртгэлийг өөрчлөхгүй', async () => {
    assert.equal((await manager.post('/api/admin/countries', { isoCode: 'JP', nameMn: 'Япон', serviceStatus: 'COMING_SOON' })).status, 403);
    assert.equal(
      (await manager.post('/api/admin/users', { name: 'X', email: 'x@civiz.mn', password: 'Operator1234', role: 'MANAGER' })).status,
      403,
    );
  });

  test('BR-02: менежер, админ мэдүүлэгчийн анкет, файлыг нээхгүй; оператор зөвхөн хуваарилагдсаныг', async () => {
    for (const c of [manager, admin]) {
      assert.ok([403, 404].includes((await c.get(`/api/files/${docId}`)).status));
      assert.equal((await c.get(`/api/operator/applications/${ref}`)).status, 403);
      assert.equal((await c.get(`/api/app/applications/${ref}`)).status, 403);
    }
    assert.ok([403, 404].includes((await op.get(`/api/files/${docId}`)).status), 'хуваарилаагүй үед оператор ч үзэхгүй');
    assert.equal((await me.get(`/api/files/${docId}`)).status, 200);
  });

  test('менежерийн хуваарилалтын жагсаалтад хувийн мэдээлэл байхгүй (зөвхөн metadata)', async () => {
    const r = await manager.get('/api/manager/assignments?filter=all');
    assert.equal(r.status, 200);
    const keys = new Set(r.body.items.flatMap((x) => Object.keys(x)));
    for (const k of ['familyName', 'givenName', 'passportNumber', 'contactEmail', 'documents', 'applicantEmail'])
      assert.ok(!keys.has(k), k);
    const txt = JSON.stringify(r.body);
    assert.ok(!txt.includes('E7654321') && !txt.includes('Dorj') && !txt.includes('storage'));
  });
});

describe('UC-07 Визийн лавлахыг удирдах (менежер)', () => {
  test('A2: эх байгууллага/холбоос/огноо дутуу бол нийтлэхгүй; нийтлэхэд published_by тэмдэглэнэ', async () => {
    const t = await one("SELECT visa_type_id FROM visa_types WHERE code='D-2'");
    const v = await manager.post(`/api/manager/visa-types/${t.visa_type_id}/versions`, {
      nameMn: 'Суралцах (D-2)',
      sourceUrl: 'https://overseas.mofa.go.kr/mn-mn/wpge/m_276/contents.do',
      verifiedAt: '2026-11-01',
    });
    assert.equal(v.status, 201);
    await manager.post(`/api/manager/versions/${v.body.id}/requirements`, { code: 'P', title: 'Паспорт', isRequired: true }).expect(201);
    const bad = await manager.post(`/api/manager/versions/${v.body.id}/publish`);
    assert.equal(bad.status, 400);
    assert.ok(bad.body.error.fields.sourceOrg);
    await manager
      .put(`/api/manager/versions/${v.body.id}`, {
        nameMn: 'Суралцах (D-2)',
        sourceOrg: 'БНСУ-ын ЭСЯ',
        sourceUrl: 'https://overseas.mofa.go.kr/mn-mn/wpge/m_276/contents.do',
        verifiedAt: '2026-11-01',
      })
      .expect(200);
    await manager.post(`/api/manager/versions/${v.body.id}/publish`).expect(200);
    const row = await one('SELECT published_by, source_org FROM visa_info_versions WHERE version_id = ?', [v.body.id]);
    assert.equal(row.published_by, ids.managerId);
    assert.equal(row.source_org, 'БНСУ-ын ЭСЯ');
    const shown = (await manager.get(`/api/manager/versions/${v.body.id}`)).body.version;
    assert.equal(shown.publishedBy, DEMO.manager.name);
    assert.equal(shown.sourceOrg, 'БНСУ-ын ЭСЯ');
    const ev = await one("SELECT actor_id FROM audit_events WHERE action = 'VERSION_PUBLISH' AND entity_key = ?", [String(v.body.id)]);
    assert.equal(ev.actor_id, ids.managerId);
  });

  test('нийтэлсэн хувилбарын мэдээлэл нийтэд эх байгууллагатай харагдана', async () => {
    const r = await client(app).get(`/api/visas/${ids.versionId}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.visa.sourceOrg, 'KVAC Mongolia (Korea Visa Application Center)');
  });
});

describe('UC-08 Мэдүүлгийн хуваарилалтыг удирдах (менежер)', () => {
  test('үндсэн урсгал: хуваарилж assigned_at, audit; A2 дахин хуваарилалт; E2 идэвхгүй оператор → 409', async () => {
    await assign(manager, ref, ids.opId);
    const a = await one('SELECT assigned_operator_id, assigned_at FROM applications WHERE public_id = ?', [ref]);
    assert.equal(a.assigned_operator_id, ids.opId);
    assert.ok(a.assigned_at);
    // Зөвхөн хуваарилагдсан оператор нээнэ
    assert.equal((await op.get(`/api/operator/applications/${ref}`)).status, 200);
    // A2 дахин хуваарилах: өмнөх оператор зөрвөл 409
    const stale = await manager.put(`/api/manager/assignments/${ref}`, { operatorId: ids.op2Id, expectedOperatorId: null });
    assert.equal(stale.status, 409);
    await assign(manager, ref, ids.op2Id, ids.opId);
    assert.equal((await op.get(`/api/operator/applications/${ref}`)).status, 403);
    // E2: идэвхгүй оператор → 409
    await query('UPDATE users SET is_active = 0 WHERE user_id = ?', [ids.opId]);
    try {
      const r = await manager.put(`/api/manager/assignments/${ref}`, { operatorId: ids.opId, expectedOperatorId: ids.op2Id });
      assert.equal(r.status, 409);
      // админ эсвэл мэдүүлэгч оператор биш → мөн 409
      const r2 = await manager.put(`/api/manager/assignments/${ref}`, { operatorId: ids.adminId, expectedOperatorId: ids.op2Id });
      assert.equal(r2.status, 409);
    } finally {
      await query('UPDATE users SET is_active = 1 WHERE user_id = ?', [ids.opId]);
    }
    const acts = (
      await query('SELECT action, actor_id FROM audit_events WHERE entity_key = ? AND action LIKE ? ORDER BY event_id', [ref, 'APP_%'])
    ).map((x) => [x.action, x.actor_id]);
    assert.deepEqual(
      acts.filter(([act]) => ['APP_ASSIGN', 'APP_REASSIGN', 'APP_UNASSIGN'].includes(act)),
      [
        ['APP_ASSIGN', ids.managerId],
        ['APP_REASSIGN', ids.managerId],
      ],
    );
  });

  test('самбар: уншилтын алдаа тус бүрийн карт дээр (бусад карт хэвээр)', async () => {
    const d = await loadCards({
      ok: async () => 3,
      bad: async () => {
        throw new Error('db down: secret detail');
      },
    });
    assert.equal(d.ok, 3);
    assert.equal(d.bad, null);
    assert.equal(d.errors.bad, 'Уншиж чадсангүй. Дахин оролдоно уу.');
    assert.ok(!JSON.stringify(d).includes('secret detail'));
    const m = (await manager.get('/api/manager/dashboard')).body;
    assert.deepEqual(m.errors, {});
  });

  test('менежерийн самбар: нэгтгэл тоо', async () => {
    const d = (await manager.get('/api/manager/dashboard')).body;
    for (const k of ['unassigned', 'assignedOpen', 'activeOperators', 'auditLast7Days']) assert.equal(typeof d[k], 'number', k);
    assert.ok(d.activeOperators >= 2);
    assert.ok(d.versions.published >= 1);
  });

  test('үйлдлийн бүртгэлийг засах/устгах endpoint байхгүй', async () => {
    const ev = await one('SELECT event_id FROM audit_events ORDER BY event_id DESC LIMIT 1');
    assert.equal((await manager.del(`/api/manager/audit/${ev.event_id}`)).status, 404);
    assert.equal((await manager.put(`/api/manager/audit/${ev.event_id}`, {})).status, 404);
  });
});

describe('UC-09 Системийн бүртгэлийг удирдах (админ)', () => {
  test('ажилтан бүртгэх: MANAGER эрх; давхардсан имэйл → 409', async () => {
    const r = await admin.post('/api/admin/users', {
      name: 'Менежер 2',
      email: 'manager2@civiz.mn',
      password: 'Manager1234',
      role: 'MANAGER',
    });
    assert.equal(r.status, 201);
    const dup = await admin.post('/api/admin/users', {
      name: 'Давхар',
      email: 'manager2@civiz.mn',
      password: 'Manager1234',
      role: 'OPERATOR',
    });
    assert.equal(dup.status, 409);
    assert.equal(
      (await admin.post('/api/admin/users', { name: 'X', email: 'x2@civiz.mn', password: 'Manager1234', role: 'APPLICANT' })).status,
      400,
    );
    const list = (await admin.get('/api/admin/users?role=MANAGER')).body.users.map((u) => u.email);
    assert.ok(list.includes('manager2@civiz.mn') && list.includes(DEMO.manager.email));
  });

  test('ажилтны нэр, эрх засах: эрх солиход сесс хүчингүй; сүүлийн админы эрхийг өөрчлөхгүй', async () => {
    const u = await one("SELECT user_id FROM users WHERE email = 'manager2@civiz.mn'");
    const m2 = await login(app, { email: 'manager2@civiz.mn', password: 'Manager1234' });
    assert.equal((await m2.get('/api/manager/dashboard')).status, 200);
    await admin.put(`/api/admin/users/${u.user_id}`, { name: 'Оператор болсон', role: 'OPERATOR' }).expect(200);
    assert.equal((await m2.get('/api/manager/dashboard')).status, 401, 'эрх солиход сесс хүчингүй');
    assert.equal((await admin.put(`/api/admin/users/${ids.adminId}`, { name: 'Админ', role: 'MANAGER' })).status, 409);
    assert.equal((await admin.put(`/api/admin/users/${ids.adminId}/status`, { isActive: false })).status, 409);
    assert.equal((await admin.put(`/api/admin/users/${ids.applicantId}`, { name: 'X', role: 'OPERATOR' })).status, 400);
    const ev = await one("SELECT COUNT(*) AS n FROM audit_events WHERE action = 'USER_ROLE_CHANGE' AND entity_key = ?", [
      String(u.user_id),
    ]);
    assert.equal(Number(ev.n), 1);
  });

  test('A2: хуваарилалттай операторыг идэвхгүй болгох, эрхийг солихгүй', async () => {
    const st = await admin.put(`/api/admin/users/${ids.op2Id}`, { name: 'Оператор Тэмүүлэн', role: 'MANAGER' });
    assert.equal(st.status, 409, 'ref нь op2-д хуваарилагдсан');
    assert.equal((await admin.put(`/api/admin/users/${ids.op2Id}/status`, { isActive: false })).status, 409);
  });

  test('A2: давхардсан ISO/төрлийн код; холбоостой улс, төрлийг устгахгүй; холбоосгүйг устгана', async () => {
    assert.equal((await admin.post('/api/admin/countries', { isoCode: 'KR', nameMn: 'Давхар', serviceStatus: 'COMING_SOON' })).status, 409);
    const cid = (await admin.post('/api/admin/countries', { isoCode: 'TH', nameMn: 'Тайланд', serviceStatus: 'COMING_SOON' })).body.id;
    const tid = (await admin.post('/api/admin/visa-types', { countryId: cid, code: 'TR', isActive: false })).body.id;
    assert.equal((await admin.post('/api/admin/visa-types', { countryId: cid, code: 'TR', isActive: false })).status, 409);
    assert.equal((await admin.del(`/api/admin/countries/${cid}`)).status, 409, 'төрөлтэй улс');
    const c39 = await one("SELECT visa_type_id FROM visa_types WHERE code='C-3-9'");
    assert.equal((await admin.del(`/api/admin/visa-types/${c39.visa_type_id}`)).status, 409, 'хувилбартай төрөл');
    await admin.del(`/api/admin/visa-types/${tid}`).expect(200);
    await admin.del(`/api/admin/countries/${cid}`).expect(200);
    const acts = (await query("SELECT action FROM audit_events WHERE action IN ('VISA_TYPE_DELETE','COUNTRY_DELETE')")).map(
      (x) => x.action,
    );
    assert.ok(acts.includes('VISA_TYPE_DELETE') && acts.includes('COUNTRY_DELETE'));
  });

  test('админы самбар: зөвхөн бүртгэлийн нэгтгэл (мэдүүлгийн тоо, хувийн мэдээлэлгүй)', async () => {
    const d = (await admin.get('/api/admin/dashboard')).body;
    assert.ok(d.countries && d.visaTypes && d.activeUsers);
    assert.equal(d.applications, undefined);
    assert.equal(d.unassigned, undefined);
    assert.ok(d.activeUsers.MANAGER >= 1);
  });
});
