/**
 * UC-05 Албан хариуг удирдах — `countries.official_result_url`-ийг гадагш харуулахын өмнө шалгана.
 * Зөвхөн http(s) (javascript:, data:, file: г.м. хориглоно), хост заавал, нэвтрэх нэр/нууц үг агуулсан URL хориглоно.
 * Хүчингүй бол null — URL таамаглахгүй (UI товчийг идэвхгүй болгоно). Админ оруулахад HTTPS-ийг шаардана (admin.js, ck_countries_url).
 * @returns {string|null}
 */
export function safePortalUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 2048) return null;
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(u.protocol)) return null;
  if (!u.hostname || u.username || u.password) return null;
  return u.toString();
}

/** UI-д харуулах шалтгаан: тохируулаагүй / хүчингүй / улс идэвхгүй */
export function portalProblem(country) {
  if (country.service_status !== 'ACTIVE') return 'COMING_SOON';
  if (!country.official_result_url) return 'MISSING';
  return safePortalUrl(country.official_result_url) ? null : 'INVALID';
}
