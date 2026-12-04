import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, ROLE_LABEL, HOME_BY_ROLE } from '../auth.jsx';
import { Modal, Button, Loading } from './ui.jsx';
import GuestShell from './GuestShell.jsx';
import { NotificationBell, EmailVerifyBanner, OfflineBanner } from './Notifications.jsx';
import Icon from './Icon.jsx';
import { LogoMark } from './Brand.jsx';
import { useIntro } from './VideoIntro.jsx';
import { currentTheme, setTheme } from '../theme.js';

// Хүснэгт 40: эрх тус бүрийн үндсэн цэс
import { t, lang, LANGS, setLanguage } from '../i18n.js';
const MENUS = {
  GUEST: [
    ['/', t('Нүүр'), true, 'home'],
    ['/visas', t('Визийн мэдээлэл'), false, 'book'],
    ['/login', t('Нэвтрэх'), false, 'login'],
    ['/register', t('Бүртгүүлэх'), false, 'userPlus'],
  ],
  APPLICANT: [
    ['/app', t('Хянах самбар'), true, 'grid'],
    ['/app/new', t('Шинэ мэдүүлэг'), false, 'plus'],
    ['/app/applications', t('Миний архив'), false, 'archive'],
    ['/app/imports', t('Өмнөх мэдүүлэг'), false, 'history'],
    ['/app/documents', t('Бичиг баримтын сан'), false, 'folder'],
    ['/app/official-result', t('Үр дүн'), false, 'check'],
    ['/visas', t('Визийн мэдээлэл'), false, 'book'],
    ['/app/profile', t('Профайл'), false, 'user'],
  ],
  OPERATOR: [
    ['/operator', t('Ажлын жагсаалт'), true, 'list'],
    ['/operator/history', t('Үнэлгээний түүх'), false, 'history'],
    ['/operator/profile', t('Профайл'), false, 'user'],
  ],
  MANAGER: [
    ['/manager', t('Самбар'), true, 'grid'],
    ['/manager/visa-types', t('Визийн мэдээлэл'), false, 'book'],
    ['/manager/assignments', t('Хуваарилалт'), false, 'shuffle'],
    ['/manager/audit', t('Үйлдлийн бүртгэл'), false, 'file'],
    ['/manager/stats', t('Статистик'), false, 'chart'],
    ['/manager/profile', t('Профайл'), false, 'user'],
  ],
  ADMIN: [
    ['/admin', t('Самбар'), true, 'grid'],
    ['/admin/countries', t('Улс'), false, 'flag'],
    ['/admin/visa-types', t('Визийн төрөл'), false, 'tag'],
    ['/admin/users', t('Хэрэглэгчид'), false, 'users'],
    ['/admin/deletion-requests', t('Устгах хүсэлт'), false, 'trash'],
    ['/admin/profile', t('Профайл'), false, 'user'],
  ],
};
export default function Layout() {
  const { user, logout, expired, setExpired } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const navigate = useNavigate();
  const { play } = useIntro();
  useEffect(() => setOpen(false), [loc.pathname]);
  // Лого дээр дарах бүрт intro (D-105), дуусмагц нүүр рүү. Ctrl/Shift/⌘ — хөтчийн шинэ tab/цонх хэвээр.
  const homeTo = user ? HOME_BY_ROLE[user.role] : '/';
  const onLogo = (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    setOpen(false);
    play(() => navigate(homeTo));
  };
  const menu = MENUS[user?.role || 'GUEST'];
  const [theme, setThemeState] = useState(currentTheme);
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    setThemeState(next);
  };
  const expiredModal = (
    <Modal
      open={expired}
      title={t('Сесс дууссан')}
      onClose={() => setExpired(false)}
      footer={
        <Button
          onClick={() => {
            setExpired(false);
            navigate(`/login?next=${encodeURIComponent(loc.pathname)}`);
          }}
        >
          {t('Дахин нэвтрэх')}
        </Button>
      }
    >
      {t('Нэвтрэх хугацаа дууссан эсвэл эрх өөрчлөгдсөн байна. Дахин нэвтэрнэ үү. Илгээгээгүй мэдээлэл хадгалагдаагүй байж болно.')}
    </Modal>
  );
  // Сесс шалгаж байх үед (user === undefined) аль shell-ийг харуулахаа мэдэхгүй — анивчилтаас сэргийлж түр хүлээнэ
  if (user === undefined) return <Loading />;
  // Зочин: дээд цэстэй, sidebar-гүй нэг хуудасны бүтэц.
  // /login… (нэвтрэх, 2FA) дээр нэвтэрсэн ч энэ shell хэвээр — completeLogin() → navigate() хооронд shell солигдвол
  // хуудас дахин mount болж 2FA-ийн setup-ийг дахин дуудна (401 → "Сесс дууссан").
  if (!user || loc.pathname.startsWith('/login'))
    return (
      <>
        <GuestShell />
        {expiredModal}
      </>
    );
  return (
    <div className="shell">
      <a className="skip" href="#main">
        {t('Үндсэн агуулга руу шилжих')}
      </a>
      <header className="topbar">
        <button className="icon-btn burger" aria-label={t('Цэс')} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <Icon name={open ? 'close' : 'menu'} size={22} />
        </button>
        <Link to={homeTo} className="brand" onClick={onLogo}>
          <LogoMark size={40} />
          <span className="logo-text">
            <span className="logo-name">ЦАХИМ ВИЗ</span>
            <span className="logo-sub">E-VISA</span>
          </span>
        </Link>
        <div className="top-right">
          <span className="user-chip" title={user?.email}>
            <span className="avatar" aria-hidden>
              {user ? (user.name || '?').trim().charAt(0).toUpperCase() : <Icon name="user" size={16} />}
            </span>
            <span className="role-label">{user ? `${ROLE_LABEL[user.role]} · ${user.name}` : t('Зочин')}</span>
          </span>
          <button
            type="button"
            className="icon-btn theme-toggle"
            aria-label={t('Харанхуй горим')}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? t('Гэрэлтэй горим руу шилжих') : t('Харанхуй горим руу шилжих')}
            onClick={toggleTheme}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <select className="lang-select" aria-label="Хэл / Language" value={lang} onChange={(e) => setLanguage(e.target.value)}>
            {Object.entries(LANGS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          {user && <NotificationBell />}
          {user ? (
            <button className="link-strong" onClick={logout}>
              {t('Гарах')}
            </button>
          ) : (
            <Link className="link-strong" to="/login">
              {t('Нэвтрэх')}
            </Link>
          )}
        </div>
      </header>
      <div className="body">
        <aside className={`sidebar ${open ? 'open' : ''}`}>
          <div className="side-title">{t('ҮНДСЭН ЦЭС')}</div>
          <nav>
            {menu.map(([to, label, end, icon]) => (
              <NavLink key={to} to={to} end={end} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
                <Icon name={icon} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="side-help">
            <Icon name="help" size={22} />
            <div>
              <div>{t('Тусламж хэрэгтэй юу?')}</div>
              <Link to="/help">{t('Мэдээллийн заавар')}</Link>
            </div>
          </div>
        </aside>
        {open && <div className="side-backdrop" onClick={() => setOpen(false)} />}
        <main id="main" className="main">
          <OfflineBanner />
          <EmailVerifyBanner user={user} />
          <Outlet />
          <footer className="site-foot">
            {t('Цахим виз · Энэхүү систем нь материалын бүрдлийг зохион байгуулна; виз олгох шийдвэрийг эрх бүхий байгууллага гаргана.')}
          </footer>
        </main>
      </div>
      {expiredModal}
    </div>
  );
}
