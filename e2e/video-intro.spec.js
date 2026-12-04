// Нээлтийн intro видео (VideoIntro.jsx — IntroProvider/useIntro, D-104, D-105). Зөвхөн 2 тохиолдолд гарна:
// header-ийн лого дээр дарах (хулгана, Tab+Enter), амжилттай нэвтрэх (ажилтан 2FA-ийн дараа). Ачаалах/refresh-д гарахгүй,
// буруу нууц үгэнд гарахгүй, navigator.webdriver, ?intro=0, prefers-reduced-motion үед тоглохгүй (шууд шилжинэ).
// Playwright-ийн Chromium H.264 тоглуулдаггүй тул видеоны хүсэлтийг барьж (хариугүй), цагийг зогсооно — intro нь
// кодекоос үл хамааран тогтвортой харагдана (3 сек-ийн хугацаа хэтрэхгүй).
/* global window */
import { test, expect } from '@playwright/test';
import { totp } from './helpers.js';

const intro = (page) => page.getByTestId('video-intro');
const logo = (page) => page.locator('header .brand');
// Бодит хэрэглэгчийг дуурайх: webdriver тугийг унтраана
const asHuman = (page) => page.addInitScript(() => Object.defineProperty(window.navigator, 'webdriver', { get: () => false }));
async function holdVideo(page) {
  await page.route('**/intro/intro.mp4', () => {}); // хариу өгөхгүй — ачаалж буй төлөвт үлдэнэ
  await page.clock.install({ time: new Date('2026-01-01T00:00:00') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01'));
}
const fadeOut = (page) => page.clock.runFor(600);
async function submitLogin(page, email, password) {
  await page.locator('#email').fill(email);
  await page.locator('#pw').fill(password);
  await page.getByRole('button', { name: 'Нэвтрэх' }).click();
}

test('Ачаалах, refresh хийхэд intro гарахгүй', async ({ page }) => {
  await asHuman(page);
  await page.goto('/');
  await expect(page.locator('h1')).toHaveText('Визийн мэдээлэл нэг дор');
  await expect(intro(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(intro(page)).toHaveCount(0);
});

test('Лого дээр дарахад intro гарч, «Алгасах»-ын дараа / руу', async ({ page }) => {
  await asHuman(page);
  await holdVideo(page);
  await page.goto('/login');
  await logo(page).click();
  await expect(intro(page)).toBeVisible();
  const skip = intro(page).getByRole('button', { name: 'Алгасах' });
  await expect(skip).toBeFocused();
  await expect(intro(page).locator('video source')).toHaveAttribute('src', '/intro/intro.mp4');
  await expect(page).toHaveURL(/\/login$/); // дуусах хүртэл шилжихгүй
  await skip.click();
  await fadeOut(page);
  await expect(intro(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('h1')).toHaveText('Визийн мэдээлэл нэг дор');
});

test('Лого — гараар (Tab+Enter), Esc-ээр алгасна; давхар гарахгүй', async ({ page }) => {
  await asHuman(page);
  await holdVideo(page);
  await page.goto('/login');
  await logo(page).focus();
  await page.keyboard.press('Enter');
  await expect(intro(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await fadeOut(page);
  await expect(intro(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test('Мэдүүлэгч нэвтрэхэд intro гарч, дуусмагц /app руу; лого дахин intro', async ({ page }) => {
  await asHuman(page);
  await holdVideo(page);
  await page.goto('/login');
  await submitLogin(page, 'applicant@civiz.mn', 'Applicant1234');
  await expect(intro(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await fadeOut(page);
  await expect(intro(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/app/profile');
  await logo(page).click();
  await expect(intro(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await fadeOut(page);
  await expect(page).toHaveURL(/\/app$/);
});

test('Оператор: intro зөвхөн 2FA баталгаажсаны дараа, дуусмагц /operator руу', async ({ page }) => {
  await asHuman(page);
  await holdVideo(page);
  await page.goto('/login');
  await submitLogin(page, 'operator@civiz.mn', 'Operator1234');
  await expect(page).toHaveURL(/\/login\/mfa\?mode=VERIFY/);
  await expect(intro(page)).toHaveCount(0);
  await page.locator('#mfa-code').fill(await totp('operator@civiz.mn'));
  await page.getByRole('button', { name: 'Баталгаажуулах' }).click();
  await expect(intro(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await fadeOut(page);
  await expect(page).toHaveURL(/\/operator$/);
});

test('Буруу нууц үгээр нэвтрэхэд intro гарахгүй', async ({ page }) => {
  await asHuman(page);
  await page.goto('/login');
  await submitLogin(page, 'applicant@civiz.mn', 'Wrong-password-1');
  await expect(page.locator('.alert').first()).toBeVisible();
  await expect(intro(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/login$/);
});

test('webdriver, ?intro=0, prefers-reduced-motion үед тоглохгүй, шууд шилжинэ', async ({ page }) => {
  await page.goto('/login'); // Playwright — navigator.webdriver
  await logo(page).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(intro(page)).toHaveCount(0);

  await asHuman(page);
  await page.goto('/login?intro=0');
  await logo(page).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(intro(page)).toHaveCount(0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login');
  await logo(page).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(intro(page)).toHaveCount(0);
});

test('Видео ачаалагдахгүй бол алдаагүйгээр шууд / руу', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await asHuman(page);
  await page.route('**/intro/intro.mp4', (route) => route.abort());
  await page.goto('/login');
  await logo(page).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('h1')).toHaveText('Визийн мэдээлэл нэг дор');
  await expect(intro(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
