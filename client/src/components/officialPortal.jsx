// Албан ёсны хариу шалгах порталын нийтлэг хэсэг — /app/official-result (UC-05) ба зочны нэг хуудасны #check.
// Систем визийн шийдвэрийг татаж/зохиож харуулахгүй (BR-09); порталыг Confirm-оор шинэ цонхонд нээнэ,
// хувийн мэдээлэл (паспорт, анкет, файлын холбоос)-ийг URL эсвэл өөр сувгаар дамжуулахгүй.
import { useState } from 'react';
import { Confirm, Alert } from './ui.jsx';
import { t } from '../i18n.js';

export const resultNotice = () =>
  t(
    'Энэ систем визийн шийдвэрийг татаж харуулахгүй. Порталд мэдүүлгийн төрлөө сонгоод, паспорт/хүлээн авсан дугаар, англи нэр, төрсөн огноогоо паспорт дээрх бичлэгтэй ижил оруулна. Дотоод лавлах дугаар (KR-…) нь албан ёсны дугаар биш.',
  );

/** Анхааруулах зүйлс (визийн шийдвэрийн үг хэрэглэхгүй) */
export function ResultNotes({ className = 'small' }) {
  return (
    <ul className={`notes ${className}`}>
      <li>{t('Порталд хариу олдоогүй нь шийдвэр гарсан гэсэн үг биш — оруулсан мэдээлэл, бүртгэлээ нягтална уу.')}</li>
      <li>{t('Порталын нууц үгээ энэ системд хэзээ ч оруулахгүй.')}</li>
      <li>{t('Паспортоо хэзээ, хаанаас авахыг ЭСЯ/KVAC-ын албан мэдэгдлээс шалгана.')}</li>
    </ul>
  );
}

/** Зөвхөн http(s), хосттой, нэвтрэх мэдээлэлгүй URL (серверийн lib/portalUrl.js-тэй ижил дүрэм) */
export function safeUrl(raw) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const u = new URL(raw);
    if (!['https:', 'http:'].includes(u.protocol) || !u.hostname || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}
const urlOf = (target) => safeUrl(target?.officialResultUrl ?? target?.url ?? null);

export const portalEnabled = (c) => c?.status === 'ACTIVE' && !!safeUrl(c.officialResultUrl ?? c.url);

/**
 * Порталыг Confirm-оор нээх: `const portal = usePortal(); portal.ask(country)`; `{portal.dialog}`, `{portal.error}`-ийг render хийнэ.
 * Шинэ цонх хаагдсан (popup blocker г.м.) бол «Портал нээгдсэнгүй…» мэдэгдэл — хариу авсан гэж хэзээ ч харуулахгүй.
 */
export function usePortal() {
  const [target, setTarget] = useState(null);
  const [failed, setFailed] = useState(null);
  const go = () => {
    const url = urlOf(target);
    setTarget(null);
    let opened = false;
    try {
      if (url) {
        // Цонхыг хоосон нээгээд opener-ийг таслана — нээгдсэн эсэхийг мэдэх боломжтой (noopener нь үргэлж null буцаадаг).
        // Referrer: сервер `Referrer-Policy: no-referrer` илгээдэг тул хаяг дамжихгүй.
        const w = window.open('about:blank', '_blank');
        if (w) {
          w.opener = null;
          w.location.replace(url);
          opened = true;
        }
      }
    } catch {
      opened = false;
    }
    setFailed(opened ? null : url);
  };
  const host = (() => {
    try {
      return new URL(urlOf(target)).hostname;
    } catch {
      return '';
    }
  })();
  const dialog = (
    <Confirm
      open={!!target}
      title={t('Гаднын сайт руу шилжих')}
      confirmLabel={t('Үргэлжлүүлэх')}
      onClose={() => setTarget(null)}
      onConfirm={go}
    >
      <p className="mb0">
        <strong>{t('Та гаднын албан ёсны сайт руу шилжиж байна.')}</strong> {t('Шинэ цонхонд нээгдэх сайт:')} <strong>{host}</strong>.{' '}
        {t('Энэ нь манай системээс гадуурх сайт бөгөөд таны мэдээллийг автоматаар дамжуулахгүй.')}
      </p>
    </Confirm>
  );
  const error =
    failed !== null ? (
      <Alert tone="danger">
        {t('Портал нээгдсэнгүй, дараа дахин оролдоно уу.')}{' '}
        {failed && (
          <a href={failed} target="_blank" rel="noopener noreferrer">
            {t('Холбоосоор нээх ↗')}
          </a>
        )}
      </Alert>
    ) : null;
  return { ask: setTarget, dialog, error };
}
