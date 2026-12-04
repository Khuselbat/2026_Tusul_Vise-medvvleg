// Нээлтийн intro видео (VideoIntro.jsx, D-104): тестэд (navigator.webdriver) гарахгүй, ?intro=1 үед заавал,
// «Алгасах»/Esc-ээр хаагдана, нэг session-д нэг удаа, prefers-reduced-motion болон / биш хуудсанд гарахгүй,
// видео ачаалагдахгүй бол шууд апп руу.
// Playwright-ийн Chromium H.264 тоглуулдаггүй тул видеоны хүсэлтийг барьж (хариугүй), цагийг зогсооно — intro нь
// кодекоос үл хамааран тогтвортой харагдана (3 сек-ийн хугацаа хэтрэхгүй).
/* global window */
import { test, expect } from '@playwright/test';

const intro = (page) => page.getByTestId('video-intro');
// Бодит хэрэглэгчийг дуурайх: webdriver тугийг унтраана
const asHuman = (page) => page.addInitScript(() => Object.defineProperty(window.navigator, 'webdriver', { get: () => false }));
async function holdVideo(page) {
  await page.route('**/intro/intro.mp4', () => {}); // хариу өгөхгүй — ачаалж буй төлөвт үлдэнэ
  await page.clock.install({ time: new Date('2026-01-01T00:00:00') });
  await page.clock.pauseAt(new Date('2026-01-01T00:00:01'));
}
const fadeOut = (page) => page.clock.runFor(600);

test('Playwright (webdriver) үед intro гарахгүй', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(intro(page)).toHaveCount(0);
});

test('?intro=1 — заавал гарна, «Алгасах» товчоор апп руу', async ({ page }) => {
  await holdVideo(page);
  await page.goto('/?intro=1');
  await expect(intro(page)).toBeVisible();
  const skip = intro(page).getByRole('button', { name: 'Алгасах' });
  await expect(skip).toBeFocused();
  await expect(intro(page).locator('video source')).toHaveAttribute('src', '/intro/intro.mp4');
  await skip.click();
  await fadeOut(page);
  await expect(intro(page)).toHaveCount(0);
  await expect(page.locator('h1')).toHaveText('Визийн мэдээлэл нэг дор');
});

test('?intro=1 — Esc товчоор алгасна', async ({ page }) => {
  await holdVideo(page);
  await page.goto('/?intro=1');
  await expect(intro(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await fadeOut(page);
  await expect(intro(page)).toHaveCount(0);
});

test('Нэг session-д нэг удаа, зөвхөн / хуудсанд', async ({ page }) => {
  await asHuman(page);
  await holdVideo(page);
  await page.goto('/login');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(intro(page)).toHaveCount(0);
  await page.goto('/');
  await expect(intro(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await fadeOut(page);
  await expect(intro(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(intro(page)).toHaveCount(0);
});

test('prefers-reduced-motion болон ?intro=0 үед гарахгүй', async ({ page }) => {
  await asHuman(page);
  await page.goto('/?intro=0');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(intro(page)).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.sessionStorage.clear());
  await page.goto('/');
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(intro(page)).toHaveCount(0);
});

test('Видео ачаалагдахгүй бол алдаагүйгээр шууд апп руу', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/intro/intro.mp4', (route) => route.abort());
  await page.goto('/?intro=1');
  await expect(page.locator('h1')).toHaveText('Визийн мэдээлэл нэг дор');
  await expect(intro(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
