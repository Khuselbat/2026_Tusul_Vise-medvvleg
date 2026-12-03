import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Page, Card, useAsync, ErrorBox, Skeleton, LinkButton } from '../../components/ui.jsx';
import { CardValue } from '../../components/shared.jsx';

// Зураг 61 Админы хянах самбар — зөвхөн бүртгэлийн нэгтгэл (UC-09); мэдүүлэг, хувийн анкет/файл нээх холбоосгүй.
// Уншилтын алдаа тус бүрийн карт дээр; хоосон системд 0.
import { t } from '../../i18n.js';
import MailCheck from '../../components/MailCheck.jsx';
export default function AdminDashboard() {
  const { data: d, error, loading, reload } = useAsync(() => api.get('/api/admin/dashboard'), []);
  const n = (x) => x ?? 0;
  const err = (k) => d?.errors?.[k];
  return (
    <Page
      crumb={[{ label: t('Админ') }]}
      title={t('Админы хянах самбар')}
      subtitle={t('Улс, визийн төрөл, хэрэглэгчийн бүртгэлийн нэгтгэл')}
      actions={
        <>
          <LinkButton to="/admin/users">{t('Хэрэглэгчид')}</LinkButton>
          <LinkButton variant="ghost" to="/admin/countries">
            {t('Улс')}
          </LinkButton>
        </>
      }
    >
      <ErrorBox error={error} onRetry={reload} />
      {loading ? (
        <Skeleton rows={3} />
      ) : (
        d && (
          <>
            <div className="grid grid-3">
              <Card>
                <h2>{t('Улс')}</h2>
                <CardValue error={err('countries')} onRetry={reload}>
                  <p className="mb0">
                    {t('Идэвхтэй:')} <strong>{n(d.countries?.ACTIVE)}</strong> {t('· Тун удахгүй:')}{' '}
                    <strong>{n(d.countries?.COMING_SOON)}</strong> {t('· Хаалттай:')} <strong>{n(d.countries?.DISABLED)}</strong>
                  </p>
                </CardValue>
                <Link to="/admin/countries">{t('Удирдах →')}</Link>
              </Card>
              <Card>
                <h2>{t('Визийн төрөл')}</h2>
                <CardValue error={err('visaTypes')} onRetry={reload}>
                  <p className="mb0">
                    {t('Төрөл:')} <strong>{n(d.visaTypes?.total)}</strong> {t('(идэвхтэй')} {n(d.visaTypes?.active)})
                  </p>
                </CardValue>
                <Link to="/admin/visa-types">{t('Удирдах →')}</Link>
              </Card>
              <Card>
                <h2>{t('Идэвхтэй хэрэглэгч')}</h2>
                <CardValue error={err('activeUsers')} onRetry={reload}>
                  <p className="mb0">
                    {t('Мэдүүлэгч:')} <strong>{n(d.activeUsers?.APPLICANT)}</strong> {t('· Оператор:')}{' '}
                    <strong>{n(d.activeUsers?.OPERATOR)}</strong> {t('· Менежер:')} <strong>{n(d.activeUsers?.MANAGER)}</strong>{' '}
                    {t('· Админ:')} <strong>{n(d.activeUsers?.ADMIN)}</strong>
                  </p>
                </CardValue>
                <Link to="/admin/users">{t('Удирдах →')}</Link>
              </Card>
            </div>
            <div className="mt">
              <MailCheck />
            </div>
            <p className="small muted mt">
              {t(
                'Админ зөвхөн улс, визийн төрөл, хэрэглэгчийн бүртгэлийг удирдана. Визийн мэдээлэл, хуваарилалтыг менежер хариуцна. Админы эрх нь мэдүүлэгчийн анкет, хавсралтыг унших эрх биш.',
              )}
            </p>
          </>
        )
      )}
    </Page>
  );
}
