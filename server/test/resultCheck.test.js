// UC-05 Албан хариуг удирдах — /api/app/official-result-check (FR-09, BR-08, BR-09, NFR-01).
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, client, login, DEMO, newApplicant, submitApplication } from './helpers.js';
import { one, query, pool } from '../src/db.js';
import { safePortalUrl } from '../src/lib/portalUrl.js';

let app, ids, me, other, ref;
before(async () => {
  ({ app, ids } = await setup());
  ({ c: me } = await newApplicant(app, 'res1'));
  ({ c: other } = await newApplicant(app, 'res2'));
  ref = await submitApplication(me, ids);
});
after(async () => {
  await pool.end();
});

describe('UC-05: порталын URL-ийн шалгалт', () => {
  test('safePortalUrl: зөвхөн http(s); javascript:/data:/file:, хостгүй, нэвтрэх мэдээлэлтэй URL → null', () => {
    assert.equal(safePortalUrl('https://www.visa.go.kr/openPage.do?MENU_ID=10301'), 'https://www.visa.go.kr/openPage.do?MENU_ID=10301');
    assert.equal(safePortalUrl('http://example.org/x'), 'http://example.org/x');
    for (const bad of [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'vbscript:msgbox',
      'https://user:pw@evil.example',
      'not a url',
      '',
      null,
      undefined,
      'https://' + 'a'.repeat(2050),
    ])
      assert.equal(safePortalUrl(bad), null, String(bad).slice(0, 40));
  });

  test('админ: javascript:/data:/http:/нэвтрэх мэдээлэлтэй URL-ийг хадгалахгүй (400); өөрчлөлт audit-д', async () => {
    const admin = await login(app, DEMO.admin);
    const kr = await one("SELECT country_id FROM countries WHERE iso_code = 'KR'");
    const put = (officialResultUrl) =>
      admin.put(`/api/admin/countries/${kr.country_id}`, { isoCode: 'KR', nameMn: 'БНСУ', serviceStatus: 'ACTIVE', officialResultUrl });
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'http://www.visa.go.kr', 'https://u:p@www.visa.go.kr/'])
      assert.equal((await put(bad)).status, 400, bad);
    const good = 'https://www.visa.go.kr/openPage.do?MENU_ID=10301';
    await put(`${good}&v=2`).expect(200);
    await put(good).expect(200);
    const ev = await query("SELECT entity_key FROM audit_events WHERE action = 'COUNTRY_RESULT_URL_UPDATE'");
    assert.equal(ev.length, 2);
    assert.ok(ev.every((e) => e.entity_key === 'KR'));
    // URL өөрчлөгдөөгүй засварт тусгай үйлдэл бичихгүй
    await put(good).expect(200);
    assert.equal((await query("SELECT COUNT(*) AS n FROM audit_events WHERE action = 'COUNTRY_RESULT_URL_UPDATE'"))[0].n, 2);
  });

  test('сан дахь хүчингүй URL гадагш гарахгүй: товч идэвхгүй (INVALID), тохируулаагүй бол MISSING', async () => {
    // CHECK нь 'https://%'-ээр л шалгадаг — дотор нь хүчингүй URL байж болох тохиолдол
    await query("UPDATE countries SET official_result_url = 'https://' WHERE iso_code = 'KR'");
    let r = await me.get('/api/app/official-result-check');
    let kr = r.body.portals.find((p) => p.iso === 'KR');
    assert.equal(kr.url, null);
    assert.equal(kr.problem, 'INVALID');
    assert.equal((await client(app).get('/api/countries')).body.countries.find((c) => c.iso === 'KR').officialResultUrl, null);
    await query("UPDATE countries SET official_result_url = NULL WHERE iso_code = 'KR'");
    r = await me.get('/api/app/official-result-check');
    kr = r.body.portals.find((p) => p.iso === 'KR');
    assert.equal(kr.problem, 'MISSING');
    await query("UPDATE countries SET official_result_url = 'https://www.visa.go.kr/openPage.do?MENU_ID=10301' WHERE iso_code = 'KR'");
  });

  test('зөвхөн идэвхтэй улсын холбоос; бусад улс “Тун удахгүй” (COMING_SOON), URL буцаахгүй', async () => {
    await query(
      "INSERT INTO countries (iso_code, name_mn, service_status, official_result_url) VALUES ('JP','Япон','COMING_SOON','https://www.mofa.go.jp/')",
    );
    try {
      const r = await me.get('/api/app/official-result-check');
      const kr = r.body.portals.find((p) => p.iso === 'KR');
      const jp = r.body.portals.find((p) => p.iso === 'JP');
      assert.equal(kr.problem, null);
      assert.ok(kr.url.startsWith('https://'));
      assert.equal(jp.problem, 'COMING_SOON');
      assert.equal(jp.url, null);
    } finally {
      await query("DELETE FROM countries WHERE iso_code = 'JP'");
    }
  });
});

describe('UC-05: мэдүүлэг сонгох, эзэмшил, эрх (NFR-01)', () => {
  test('зөвхөн өөрийн мэдүүлэг; дотоод дугаар, төрөл, огноо, бүрдлийн төлөв; бусдынхыг урьдчилан сонговол 404', async () => {
    const r = await me.get(`/api/app/official-result-check?app=${encodeURIComponent(ref)}`);
    assert.equal(r.status, 200);
    assert.equal(r.body.selected, ref);
    assert.deepEqual(
      r.body.applications.map((a) => a.internalRef),
      [ref],
    );
    const a = r.body.applications[0];
    assert.equal(a.visaCode, 'C-3-9');
    assert.equal(a.review, 'PENDING');
    assert.ok(a.submittedAt);
    // Албан дугаар мэт талбар буцаахгүй (BR-08)
    assert.ok(!('officialNumber' in a) && !('applicationNumber' in a));
    // Өөр мэдүүлэгч — жагсаалт хоосон, урьдчилан сонголт 404
    const o = await other.get('/api/app/official-result-check');
    assert.deepEqual(o.body.applications, []);
    assert.equal((await other.get(`/api/app/official-result-check?app=${encodeURIComponent(ref)}`)).status, 404);
    assert.equal((await me.get('/api/app/official-result-check?app=KR-00000000-NOPE00')).status, 404);
    // Демо мэдүүлэг (applicant@civiz.mn-ийнх) — бүрдлийн төлөв
    const demo = await login(app, DEMO.applicant);
    const d = (await demo.get('/api/app/official-result-check')).body.applications;
    const byRef = Object.fromEntries(d.map((x) => [x.internalRef, x.review]));
    assert.equal(byRef['KR-20261020-DEMO01'], 'COMPLETE');
    assert.equal(byRef['KR-20261109-DEMO03'], 'PENDING');
    assert.ok(!JSON.stringify(d).includes('E1234567'), 'паспортын дугаар буцаахгүй');
  });

  test('зочин 401; оператор, менежер, админ 403 — мэдүүлэгчийн мэдээлэлд энэ хуудсаар хандахгүй', async () => {
    assert.equal((await client(app).get('/api/app/official-result-check')).status, 401);
    for (const u of [DEMO.operator, DEMO.manager, DEMO.admin]) {
      const c = await login(app, u);
      assert.equal((await c.get(`/api/app/official-result-check?app=${encodeURIComponent(ref)}`)).status, 403, u.email);
      assert.equal((await c.put(`/api/app/applications/${ref}/official-ref-note`, { note: 'x' })).status, 403, u.email);
    }
  });

  test('«Миний албан ёсны мэдүүлгийн дугаар» тэмдэглэл: ≤50, зөвхөн эзэмшигч, audit-д агуулгагүй, дотоод дугаартай холихгүй', async () => {
    const note = 'MY-OFFICIAL 12345';
    const r = await me.put(`/api/app/applications/${ref}/official-ref-note`, { note });
    assert.equal(r.status, 200);
    assert.equal(r.body.myOfficialRefNote, note);
    const a = (await me.get('/api/app/official-result-check')).body.applications[0];
    assert.equal(a.myOfficialRefNote, note);
    assert.equal(a.internalRef, ref);
    assert.equal((await me.put(`/api/app/applications/${ref}/official-ref-note`, { note: 'x'.repeat(51) })).status, 400);
    assert.equal((await other.put(`/api/app/applications/${ref}/official-ref-note`, { note: 'hack' })).status, 404);
    const ev = await query("SELECT * FROM audit_events WHERE action LIKE 'APP_REF_NOTE%'");
    assert.ok(ev.length >= 1);
    assert.ok(!JSON.stringify(ev).includes('MY-OFFICIAL'), 'тэмдэглэлийн агуулгыг audit-д бичихгүй');
    // Цэвэрлэх
    await me.put(`/api/app/applications/${ref}/official-ref-note`, { note: '' }).expect(200);
    assert.equal((await one('SELECT applicant_ref_note FROM applications WHERE public_id = ?', [ref])).applicant_ref_note, null);
    // Оператор мэдүүлгийн дэлгэрэнгүйд тэмдэглэл харагдахгүй
    await me.put(`/api/app/applications/${ref}/official-ref-note`, { note }).expect(200);
    const mgr = await login(app, DEMO.manager);
    await mgr.put(`/api/manager/assignments/${ref}`, { operatorId: ids.opId, expectedOperatorId: null }).expect(200);
    const op = await login(app, DEMO.operator);
    const od = await op.get(`/api/operator/applications/${ref}`);
    assert.equal(od.status, 200);
    assert.ok(!JSON.stringify(od.body).includes('MY-OFFICIAL'));
  });
});
