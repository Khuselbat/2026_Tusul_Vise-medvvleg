import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { Page, useAsync, ErrorBox, Skeleton, Empty, Badge, TableWrap } from '../../components/ui.jsx';
import { t } from '../../i18n.js';

// UC-07 Визийн лавлахыг удирдах — визийн төрөл ба хувилбарын жагсаалт (Зураг 64-ийн эхлэл).
// Төрөл, улсыг админ бүртгэнэ; менежер зөвхөн мэдээллийн хувилбар, шаардлагыг удирдана (BR-12).
export default function VisaInfo() {
  const { data, error, loading, reload } = useAsync(() => api.get('/api/manager/visa-types'), []);
  return (
    <Page
      crumb={[{ label: t('Менежер'), to: '/manager' }, { label: t('Визийн мэдээлэл') }]}
      title={t('Визийн мэдээлэл')}
      subtitle={t('Визийн төрөл бүрийн нийтэлсэн болон ноорог хувилбарууд')}
    >
      <ErrorBox error={error} onRetry={reload} />
      {loading ? (
        <Skeleton />
      ) : (
        data &&
        (data.visaTypes.length === 0 ? (
          <Empty title={t('Визийн төрөл алга')}>{t('Визийн төрлийг админ бүртгэнэ.')}</Empty>
        ) : (
          <TableWrap>
            <table>
              <thead>
                <tr>
                  <th>{t('Улс')}</th>
                  <th>{t('Код')}</th>
                  <th>{t('Сүүлийн нэр')}</th>
                  <th>{t('Төлөв')}</th>
                  <th>{t('Нийтэлсэн')}</th>
                  <th>{t('Хувилбар')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.visaTypes.map((tv) => (
                  <tr key={tv.id}>
                    <td>{tv.country.name}</td>
                    <td className="mono">
                      <strong>{tv.code}</strong>
                    </td>
                    <td>{tv.latestName || '—'}</td>
                    <td>{tv.isActive ? <Badge tone="ok">{t('Идэвхтэй')}</Badge> : <Badge tone="muted">{t('Идэвхгүй')}</Badge>}</td>
                    <td>{tv.publishedVersionNo ? `v${tv.publishedVersionNo}` : <span className="muted">—</span>}</td>
                    <td>{tv.versionCount}</td>
                    <td className="row-actions">
                      <Link to={`/manager/visa-types/${tv.id}/versions`}>{t('Хувилбарууд')}</Link>
                      <Link to={`/manager/visa-types/${tv.id}/versions/new`}>{t('Шинэ хувилбар')}</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        ))
      )}
    </Page>
  );
}
