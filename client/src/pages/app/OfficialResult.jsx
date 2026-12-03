import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, qs } from '../../api.js';
import {
  Page,
  Card,
  useAsync,
  ErrorBox,
  Skeleton,
  Button,
  Alert,
  Badge,
  Empty,
  LinkButton,
  DL,
  Field,
  fmtDate,
  useToast,
} from '../../components/ui.jsx';
import VisaResultCheck from '../../components/VisaResultCheck.jsx';
import Icon from '../../components/Icon.jsx';
import { t } from '../../i18n.js';

// Зураг 57 / UC-05 Албан хариуг удирдах (FR-09, BR-08, BR-09).
// Дээр нь нүүр хуудасны ★ "Визийн хариу шалгах"-тай ижил <VisaResultCheck /> (мэдээлэл зөвхөн хөтөчид, порталын холбоос л);
// доор нь мэдүүлэгчийн өөрийн мэдүүлэг (дотоод дугаар ≠ албан, бүрдлийн төлөв, хувийн тэмдэглэл).
// ?app=<дотоод дугаар> — мэдүүлгийн хуудаснаас урьдчилан сонгоно (зөвхөн өөрийн мэдүүлэг; бусдынх → сервер 404).

const REVIEW = {
  COMPLETE: { label: () => t('Бүрэн'), tone: 'ok' },
  INCOMPLETE: { label: () => t('Дутуу'), tone: 'warn' },
  PENDING: { label: () => t('Хүлээгдэж буй'), tone: 'muted' },
};
const PROBLEM = {
  MISSING: () => t('Албан ёсны порталын холбоос тохируулаагүй байна. Админд хандана уу.'),
  INVALID: () => t('Албан ёсны порталын холбоос хүчингүй байна. Админд хандана уу.'),
};

function useResultCheck(app) {
  return useAsync(async () => {
    try {
      return await api.get(`/api/app/official-result-check${qs({ app })}`);
    } catch (e) {
      // Урьдчилан сонгосон мэдүүлэг олдоогүй (өөрийнх биш, буруу дугаар) — сонголтгүйгээр дахин уншина
      if (e.status === 404 && app) return { ...(await api.get('/api/app/official-result-check')), notFound: true };
      throw e;
    }
  }, [app]);
}

function RefNote({ application, onSaved }) {
  const toast = useToast();
  const uid = useId().replace(/:/g, '');
  const [v, setV] = useState(application.myOfficialRefNote || '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setV(application.myOfficialRefNote || '');
    setErr('');
  }, [application.internalRef, application.myOfficialRefNote]);
  async function save(e) {
    e.preventDefault();
    if (v.length > 50) return setErr(t('Дээд тал нь 50 тэмдэгт.'));
    setBusy(true);
    try {
      const r = await api.put(`/api/app/applications/${encodeURIComponent(application.internalRef)}/official-ref-note`, { note: v });
      toast(t('Тэмдэглэл хадгалагдлаа.'));
      onSaved(r.myOfficialRefNote);
    } catch (ex) {
      setErr(ex.fields?.note || ex.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack mt" onSubmit={save} noValidate>
      <Field
        label={t('Миний албан ёсны мэдүүлгийн дугаар (хувийн тэмдэглэл)')}
        htmlFor={`refnote${uid}`}
        error={err}
        hint={t('Зөвхөн танд харагдана. Систем шалгахгүй, порталд дамжуулахгүй. Дотоод дугаартай холихгүй.')}
      >
        <input id={`refnote${uid}`} value={v} maxLength={50} autoComplete="off" onChange={(e) => setV(e.target.value)} />
      </Field>
      <div>
        <Button type="submit" variant="ghost" loading={busy}>
          {t('Тэмдэглэл хадгалах')}
        </Button>
      </div>
    </form>
  );
}

function MyApplications({ data, appParam, onChoose }) {
  const uid = useId().replace(/:/g, '');
  const [notes, setNotes] = useState({});
  const apps = data.applications;
  const selRef = data.selected || (appParam && !data.notFound ? appParam : null) || apps[0]?.internalRef || '';
  const sel = apps.find((a) => a.internalRef === selRef);
  const selNote = sel ? (sel.internalRef in notes ? notes[sel.internalRef] : sel.myOfficialRefNote) : null;
  return (
    <Card className="mt">
      <h2>{t('Миний мэдүүлэг')}</h2>
      {data.notFound && <Alert tone="warn">{t('Сонгосон мэдүүлэг олдсонгүй. Жагсаалтаас сонгоно уу.')}</Alert>}
      {apps.length === 0 ? (
        <Empty
          title={t('Мэдүүлэг байхгүй: эхлээд шинэ мэдүүлэг илгээнэ үү')}
          action={<LinkButton to="/app/new">{t('Шинэ мэдүүлэг')}</LinkButton>}
        >
          {t('Порталыг мэдүүлэггүйгээр ч нээж болно.')}
        </Empty>
      ) : (
        <>
          <Field label={t('Мэдүүлэг сонгох')} htmlFor={`app${uid}`}>
            <select id={`app${uid}`} value={selRef} onChange={(e) => onChoose(e.target.value)}>
              {apps.map((a) => (
                <option key={a.internalRef} value={a.internalRef}>
                  {`${a.internalRef} · ${a.visaCode} · ${fmtDate(a.submittedAt)}`}
                </option>
              ))}
            </select>
          </Field>
          {sel && (
            <>
              <DL
                items={[
                  [
                    t('Дотоод лавлах дугаар'),
                    <span key="ref" className="mono">
                      {sel.internalRef}
                    </span>,
                  ],
                  [t('Визийн төрөл'), `${sel.visaCode} — ${sel.visaName}`],
                  [t('Илгээсэн огноо'), fmtDate(sel.submittedAt)],
                  [
                    t('Бүрдлийн төлөв (дотоод)'),
                    <Badge key="rv" tone={REVIEW[sel.review].tone}>
                      {REVIEW[sel.review].label()}
                    </Badge>,
                  ],
                ]}
              />
              <Alert tone="warn">
                <strong>{t('Энэ нь дотоод дугаар, албан ёсны визийн мэдүүлгийн дугаар биш.')}</strong>{' '}
                {t('Порталд БНСУ-ын байгууллагаас олгосон дугаараа оруулна. «Бүрэн/Дутуу» нь материалын бүрдэл — визийн шийдвэр биш.')}
              </Alert>
              <RefNote
                application={{ ...sel, myOfficialRefNote: selNote }}
                onSaved={(v) => setNotes((m) => ({ ...m, [sel.internalRef]: v }))}
              />
            </>
          )}
        </>
      )}
    </Card>
  );
}

export default function OfficialResult() {
  const [sp, setSp] = useSearchParams();
  const appParam = sp.get('app') || undefined;
  const { data, error, loading, reload } = useResultCheck(appParam);
  const visas = useAsync(() => api.get('/api/visas'), []);
  const headId = useId().replace(/:/g, '');
  // <VisaResultCheck />-д нүүр хуудастай ижил хэлбэр: { status, officialResultUrl } (URL-ийг сервер шалгасан — lib/portalUrl.js)
  const countries = (data?.portals || []).map((p) => ({ iso: p.iso, name: p.name, status: p.status, officialResultUrl: p.url }));
  const kr = data?.portals.find((p) => p.status === 'ACTIVE');
  const choose = (ref) => {
    const n = new URLSearchParams(sp);
    n.set('app', ref);
    setSp(n, { replace: true });
  };

  return (
    <Page
      crumb={[{ label: t('Мэдүүлэгч'), to: '/app' }, { label: t('Үр дүн') }]}
      title={t('Албан ёсны үр дүн шалгах')}
      subtitle={t('Визийн шийдвэрийг эрх бүхий байгууллага гаргана; хариуг албан ёсны порталаас шалгана')}
    >
      <ErrorBox error={error || visas.error} onRetry={error ? reload : visas.reload} />
      {loading ? (
        <Skeleton rows={4} />
      ) : (
        data && (
          <>
            <section className="op-check check-panel" aria-labelledby={`h${headId}`}>
              <h2 id={`h${headId}`} className="check-panel-title">
                <Icon name="check" size={20} />
                {t('Визийн хариу шалгах')}
              </h2>
              <p className="lead">
                {t(
                  'Визийнхээ хариуг эндээс шалгана уу. Мэдээллээ бэлдээд албан ёсны порталаар шалгана — хариуг эрх бүхий байгууллага гаргана.',
                )}
              </p>
              {(!kr || kr.problem) && <Alert tone="danger">{PROBLEM[kr?.problem]?.() || PROBLEM.MISSING()}</Alert>}
              <VisaResultCheck countries={countries} visas={visas.data?.visas || []} loading={visas.loading} />
            </section>
            <MyApplications data={data} appParam={appParam} onChoose={choose} />
          </>
        )
      )}
    </Page>
  );
}
