import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Page, Card, useAsync, ErrorBox, Skeleton, LinkButton } from '../../components/ui.jsx';
import { CardValue } from '../../components/shared.jsx';
import { t } from '../../i18n.js';

// Зураг 69 Менежерийн хянах самбар — хуваарилалт, мэдээллийн хувилбарын нэгтгэл; хувийн анкет/файл нээх холбоосгүй.
// Уншилтын алдаа тус бүрийн карт дээр (сервер карт бүрийг тусад нь уншина).
export default function ManagerDashboard() {
  const { data: d, error, loading, reload } = useAsync(() => api.get('/api/manager/dashboard'), []);
  const err = (k) => d?.errors?.[k];
  return (
    <Page
      crumb={[{ label: t('Менежер') }]}
      title={t('Менежерийн хянах самбар')}
      subtitle={t('Хуваарилалт, визийн мэдээллийн хувилбарын нэгтгэл')}
      actions={
        <>
          <LinkButton to="/manager/assignments">{t('Хуваарилалт')}</LinkButton>
          <LinkButton variant="ghost" to="/manager/visa-types">
            {t('Визийн мэдээлэл')}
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
            <div className="grid grid-4">
              <Card className="stat">
                <CardValue error={err('unassigned')} onRetry={reload}>
                  <div className="num" style={{ color: d.unassigned ? 'var(--warn)' : undefined }}>
                    {d.unassigned}
                  </div>
                </CardValue>
                <div className="lbl">
                  <Link to="/manager/assignments">{t('Хуваарилаагүй мэдүүлэг →')}</Link>
                </div>
              </Card>
              <Card className="stat">
                <CardValue error={err('assignedOpen')} onRetry={reload}>
                  <div className="num">{d.assignedOpen}</div>
                </CardValue>
                <div className="lbl">
                  <Link to="/manager/assignments">{t('Хуваарилсан, хянагдаж буй →')}</Link>
                </div>
              </Card>
              <Card className="stat">
                <CardValue error={err('activeOperators')} onRetry={reload}>
                  <div className="num">{d.activeOperators}</div>
                </CardValue>
                <div className="lbl">{t('Идэвхтэй оператор')}</div>
              </Card>
              <Card className="stat">
                <CardValue error={err('auditLast7Days')} onRetry={reload}>
                  <div className="num">{d.auditLast7Days}</div>
                </CardValue>
                <div className="lbl">
                  <Link to="/manager/audit">{t('Сүүлийн 7 хоногийн үйлдэл →')}</Link>
                </div>
              </Card>
            </div>
            <div className="grid grid-2 mt">
              <Card>
                <h2>{t('Визийн мэдээлэл')}</h2>
                <CardValue error={err('versions')} onRetry={reload}>
                  <p className="mb0">
                    {t('Нийтэлсэн хувилбар:')} <strong>{d.versions?.published}</strong> {t('· Ноорог:')}{' '}
                    <strong>{d.versions?.drafts}</strong>
                  </p>
                </CardValue>
                <Link to="/manager/visa-types">{t('Удирдах →')}</Link>
              </Card>
              <Card>
                <h2>{t('Тайлан ба статистик')}</h2>
                <p className="mb0">{t('Илгээлт, эхний үнэлгээний хугацаа, операторын ачаалал — зөвхөн нэгтгэсэн тоо.')}</p>
                <Link to="/manager/stats">{t('Харах →')}</Link>
              </Card>
            </div>
            <p className="small muted mt">
              {t(
                'Менежерийн эрх нь мэдүүлэгчийн анкет, хавсралтыг унших эрх биш. Хуваарилалтад зөвхөн лавлах дугаар, төрөл, огноо зэрэг metadata харагдана.',
              )}
            </p>
          </>
        )
      )}
    </Page>
  );
}
