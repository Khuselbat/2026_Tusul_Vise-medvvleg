import { Link } from 'react-router-dom';
import { t } from '../i18n.js';

// UC-01 Бүртгүүлэх ба нэвтрэх — нэг юзкейс: /login ба /register хооронд шилжих сегментлэсэн холбоос (Зураг 45, 46).
// Хуудас солигддог тул tablist биш, aria-current бүхий навигаци.
export default function AuthSwitch({ mode }) {
  return (
    <nav className="tabs auth-switch" aria-label={t('Нэвтрэх эсвэл бүртгүүлэх')}>
      <Link className="tab" to="/login" aria-current={mode === 'login' ? 'page' : undefined}>
        {t('Нэвтрэх')}
      </Link>
      <Link className="tab" to="/register" aria-current={mode === 'register' ? 'page' : undefined}>
        {t('Бүртгүүлэх')}
      </Link>
    </nav>
  );
}
