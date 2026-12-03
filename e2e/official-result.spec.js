// UC-05 Албан хариуг удирдах — /app/official-result: заавар, өөрийн мэдүүлэг сонгох (урьдчилан сонголт),
// BR-08 анхааруулга, порталыг Confirm-оор шинэ цонхонд нээх, URL байхгүй үеийн идэвхгүй төлөв, хүртээмж (axe 0).
/* global window, document -- page.evaluate() дотор браузерт ажиллана */
import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { uiLogin, staffApiLogin, mailToken, H } from './helpers.js';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGNgYGD4z8DAwMDAwMDAAAAOAAH0o4HcAAAAAElFTkSuQmCC',
  'base64',
);
const day = (o) => new Date(Date.now() + o * 864e5).toISOString().slice(0, 10);
const PORTAL = 'https://www.visa.go.kr/openPage.do?MENU_ID=10301';

async function audit(page, name) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const summary = r.violations.map((v) => `${v.id} (${v.impact}) ×${v.nodes.length}: ${v.nodes[0]?.target.join(' ')}`);
  expect(summary, `${name}: ${summary.join(' | ')}`).toEqual([]);
}

async function submitViaApi(ctx, email) {
  const { visas } = await (await ctx.request.get('/api/visas')).json();
  const versionId = visas.find((v) => v.code === 'C-3-9').versionId;
  const { visa } = await (await ctx.request.get(`/api/visas/${versionId}`)).json();
  const req = Object.fromEntries(visa.requirements.map((r) => [r.code, r.id]));
  const { publicId } = await (
    await ctx.request.post('/api/app/drafts', { headers: H, data: { versionId, idempotencyKey: crypto.randomUUID() } })
  ).json();
  await ctx.request.put(`/api/app/drafts/${publicId}/form`, {
    headers: H,
    data: {
      familyName: 'Bat',
      givenName: 'Erdene',
      birthDate: '1992-03-04',
      nationalityCode: 'MN',
      passportNumber: 'E5566778',
      passportExpiresOn: day(2000),
      contactEmail: email,
      contactPhone: '+976 9911 0000',
      travelPurpose: 'Аялал',
      intendedEntryOn: day(30),
      intendedExitOn: day(40),
    },
  });
  for (const [code, buffer, name, mimeType] of [
    ['FORM_PHOTO', PNG, 'p.png', 'image/png'],
    ['PASSPORT_COPY', PDF, 'pp.pdf', 'application/pdf'],
    ['FINANCIAL', PDF, 'b.pdf', 'application/pdf'],
  ]) {
    await ctx.request.post(`/api/app/drafts/${publicId}/documents`, {
      headers: H,
      multipart: { requirementId: String(req[code]), file: { name, mimeType, buffer } },
    });
  }
  const s = await ctx.request.post(`/api/app/drafts/${publicId}/submit`, { headers: H });
  expect(s.ok(), await s.text()).toBeTruthy();
  return publicId;
}

async function newApplicant(browser, tag) {
  const email = `or.${tag}.${Date.now()}@example.com`;
  const pw = 'Result1234';
  const ctx = await browser.newContext();
  await ctx.request.post('/api/auth/register', { headers: H, data: { displayName: 'Үр Дүн', email, password: pw, passwordConfirm: pw } });
  await ctx.request.post('/api/auth/verify-email', { headers: H, data: { token: await mailToken(email, '/verify-email') } });
  const page = await ctx.newPage();
  await uiLogin(page, email, pw);
  return { ctx, page, email };
}

test('UC-05: хоосон төлөв, урьдчилан сонголт, BR-08, портал шинэ цонхонд, хүртээмж', async ({ browser }, testInfo) => {
  const { ctx, page, email } = await newApplicant(browser, testInfo.project.name);

  // Цэс «Үр дүн» → хуудас; мэдүүлэггүй үед хоосон төлөв
  await page.goto('/app');
  const menu = page.getByRole('link', { name: 'Үр дүн', exact: true });
  if (await menu.isVisible()) await menu.click();
  else await page.goto('/app/official-result'); // гар утсанд цэс хаалттай
  await expect(page).toHaveURL(/\/app\/official-result/);
  await expect(page.getByText('Мэдүүлэг байхгүй: эхлээд шинэ мэдүүлэг илгээнэ үү')).toBeVisible();
  // Нүүр хуудасны ★ #check-тэй ижил <VisaResultCheck /> (талбарууд, баруун самбар)
  await expect(page.getByRole('heading', { name: 'Визийн хариу шалгах' })).toBeVisible();
  for (const l of ['Мэдүүлгийн төрөл', 'Паспортын дугаар', 'Англи нэр', 'Төрсөн огноо'])
    await expect(page.getByLabel(l, { exact: false }).first()).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Хүлээн авсан дугаар' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Порталд юу оруулах вэ' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Анхаарах' })).toBeVisible();
  await expect(page.getByText('Порталд хариу олдоогүй нь шийдвэр гарсан гэсэн үг биш', { exact: false })).toBeVisible();
  // Маягтын мэдээлэл сервер рүү явахгүй
  const sent = [];
  page.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() || ''}`));
  const form = page.locator('.check-form');
  await form.getByLabel('Мэдүүлгийн төрөл').selectOption({ index: 1 });
  await form.getByRole('textbox', { name: 'Паспортын дугаар' }).fill('E7654321');
  await form.getByLabel('Англи нэр').fill('BAT BOLD');
  await form.getByLabel('Төрсөн огноо').fill('1990-05-17');
  await form.getByRole('button', { name: 'Хариу шалгахад бэлдэх' }).click();
  await expect(form.getByText('Мэдээлэл бэлэн — албан порталаар шалгана уу')).toBeVisible();
  expect(sent.filter((x) => /E7654321|BAT BOLD|1990-05-17/.test(x))).toEqual([]);
  // id давхцахгүй (useId)
  const dupIds = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return ids.filter((x, i) => ids.indexOf(x) !== i);
  });
  expect(dupIds).toEqual([]);
  await audit(page, 'official-result empty');

  // Хоёр мэдүүлэг; хоёр дахийнх нь илгээсэн хуудаснаас урьдчилан сонгогдоно
  const refs = [await submitViaApi(ctx, email), await submitViaApi(ctx, email)];
  await page.goto(`/app/submitted/${refs[0]}`);
  await page.getByRole('link', { name: 'Албан хариу шалгах' }).click();
  await expect(page).toHaveURL(new RegExp(`/app/official-result\\?app=${refs[0]}`));
  await expect(page.getByLabel('Мэдүүлэг сонгох')).toHaveValue(refs[0]);
  // Мэдүүлгийн дэлгэрэнгүйгээс
  await page.goto(`/app/applications/${refs[1]}`);
  await page.getByRole('link', { name: 'Албан хариу шалгах' }).click();
  await expect(page.getByLabel('Мэдүүлэг сонгох')).toHaveValue(refs[1]);
  await expect(page.getByText('Энэ нь дотоод дугаар, албан ёсны визийн мэдүүлгийн дугаар биш.')).toBeVisible();
  await expect(page.getByText('Хүлээгдэж буй')).toBeVisible();
  // Визийн шийдвэрийн үг харуулахгүй (BR-09)
  await expect(page.locator('main')).not.toContainText(/батлагдсан|татгалзсан/i);

  // Хувийн тэмдэглэл
  await page.getByLabel(/Миний албан ёсны мэдүүлгийн дугаар/).fill('MY-OFFICIAL-1');
  await page.getByRole('button', { name: 'Тэмдэглэл хадгалах' }).click();
  await expect(page.getByText('Тэмдэглэл хадгалагдлаа.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/Миний албан ёсны мэдүүлгийн дугаар/)).toHaveValue('MY-OFFICIAL-1');

  // Бусдын/буруу дугаараар урьдчилан сонгоход анхааруулга, мэдээлэл задрахгүй
  await page.goto('/app/official-result?app=KR-00000000-NOPE00');
  await expect(page.getByText('Сонгосон мэдүүлэг олдсонгүй. Жагсаалтаас сонгоно уу.')).toBeVisible();

  // Портал: баталгаажуулах цонх → шинэ цонх; холбоосонд хувийн мэдээлэл (query) нэмэхгүй
  await page.goto(`/app/official-result?app=${refs[1]}`);
  await page
    .locator('.check-aside')
    .getByRole('button', { name: /Албан порталаар шалгах/ })
    .click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toContainText('Та гаднын албан ёсны сайт руу шилжиж байна.');
  await audit(page, 'official-result confirm');
  // Гаднын сайт руу бодит хүсэлт явуулахгүй — шинэ цонхны навигацийг таслан URL-ийг шалгана
  await ctx.route('https://www.visa.go.kr/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<title>portal</title>' }),
  );
  const [popup] = await Promise.all([ctx.waitForEvent('page'), dlg.getByRole('button', { name: 'Үргэлжлүүлэх' }).click()]);
  await popup.waitForURL(PORTAL);
  expect(popup.url()).toBe(PORTAL);
  expect(popup.url()).not.toContain(refs[1]);
  expect(await popup.evaluate(() => window.opener)).toBeNull();
  await expect(page.getByText('Портал нээгдсэнгүй')).toHaveCount(0);
  await audit(page, 'official-result selected');
  await ctx.close();
});

test('UC-05: порталын холбоос тохируулаагүй бол товч идэвхгүй, ойлгомжтой алдаа', async ({ browser }, testInfo) => {
  const admin = await browser.newContext();
  await staffApiLogin(admin, 'admin@civiz.mn', 'Admin1234');
  const { countries } = await (await admin.request.get('/api/admin/countries')).json();
  const kr = countries.find((c) => c.isoCode === 'KR');
  const put = (officialResultUrl) =>
    admin.request.put(`/api/admin/countries/${kr.id}`, {
      headers: H,
      data: { isoCode: 'KR', nameMn: kr.nameMn, serviceStatus: 'ACTIVE', officialResultUrl },
    });
  // javascript: холбоосыг сервер хүлээж авахгүй
  expect((await put('javascript:alert(1)')).status()).toBe(400);
  expect((await put('')).ok()).toBeTruthy();
  const { ctx, page } = await newApplicant(browser, `m${testInfo.project.name}`);
  try {
    await page.goto('/app/official-result');
    await expect(page.getByText('Албан ёсны порталын холбоос тохируулаагүй байна. Админд хандана уу.')).toBeVisible();
    await expect(page.locator('.check-aside').getByRole('button', { name: /Албан порталаар шалгах/ })).toBeDisabled();
    await audit(page, 'official-result missing url');
  } finally {
    expect((await put(kr.officialResultUrl || PORTAL)).ok()).toBeTruthy();
    await Promise.all([ctx.close(), admin.close()]);
  }
});

test('UC-05: ажилтан энэ хуудсаар мэдүүлэгчийн мэдээлэлд хандахгүй (NFR-01)', async ({ browser }) => {
  const op = await browser.newContext();
  await staffApiLogin(op, 'operator@civiz.mn', 'Operator1234');
  expect((await op.request.get('/api/app/official-result-check')).status()).toBe(403);
  await op.close();
});

test('UC-05: шинэ цонх нээгдээгүй (popup blocker) бол «Портал нээгдсэнгүй…», хариу авсан гэж харуулахгүй', async ({
  browser,
}, testInfo) => {
  const { ctx, page } = await newApplicant(browser, `b${testInfo.project.name}`);
  await page.addInitScript(() => {
    window.open = () => null; // хөтөч цонхыг хаасан мэт
  });
  await page.goto('/app/official-result');
  await page
    .locator('.check-aside')
    .getByRole('button', { name: /Албан порталаар шалгах/ })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Үргэлжлүүлэх' }).click();
  const alert = page.getByText('Портал нээгдсэнгүй, дараа дахин оролдоно уу.');
  await expect(alert).toBeVisible();
  const link = page.getByRole('link', { name: 'Холбоосоор нээх ↗' });
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('href', PORTAL);
  await expect(page.locator('main')).not.toContainText(/хариу ирсэн|батлагдсан|татгалзсан/i);
  await audit(page, 'official-result popup blocked');
  await ctx.close();
});
