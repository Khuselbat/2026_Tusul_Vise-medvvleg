import { logger } from './logger.js';

/**
 * Самбарын карт бүрийг тусад нь уншина (тайлан Зураг 61, 69: “уншилтын алдаа тус бүрийн карт дээр”).
 * Нэг карт унаад бусад нь харагдана: амжилтгүй картын утга null, `errors[нэр]`-д монгол мессеж (дотоод алдааг буцаахгүй).
 * @param {Record<string, () => Promise<any>>} loaders
 */
export async function loadCards(loaders) {
  const names = Object.keys(loaders);
  const settled = await Promise.allSettled(names.map((n) => loaders[n]()));
  const out = { errors: {} };
  settled.forEach((r, i) => {
    const name = names[i];
    if (r.status === 'fulfilled') out[name] = r.value;
    else {
      out[name] = null;
      out.errors[name] = 'Уншиж чадсангүй. Дахин оролдоно уу.';
      logger.error({ err: r.reason, card: name }, 'dashboard card failed');
    }
  });
  return out;
}
