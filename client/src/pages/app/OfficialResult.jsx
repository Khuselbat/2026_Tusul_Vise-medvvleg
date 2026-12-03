import { useEffect, useState } from 'react';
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
import { resultNotice, ResultNotes, usePortal } from '../../components/officialPortal.jsx';
import { t } from '../../i18n.js';

// Зураг 57 / UC-05 Албан хариуг удирдах (FR-09, BR-08, BR-09) — статик заавар + Korea Visa Portal-ын холбоос.
// Систем визийн хариуг татахгүй, шийдвэр харуулахгүй; хувийн мэдээллийг URL-д дамжуулахгүй.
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
        htmlFor="refnote"
        error={err}
        hint={t('Зөвхөн танд харагдана. Систем шалгахгүй, порталд дамжуулахгүй. Дотоод дугаартай холихгүй.')}
      >
        <input id="refnote" value={v} maxLength={50} autoComplete="off" onChange={(e) => setV(e.target.value)} />
      </Field>
      <div>
        <Button type="submit" variant="ghost" loading={busy}>
          {t('Тэмдэглэл хадгалах')}
        </Button>
      </div>
    </form>
  );
}

export default function OfficialResult() {
  const [sp, setSp] = useSearchParams();
  const appParam = sp.get('app') || undefined;
  const { data, error, loading, reload } = useResultCheck(appParam);
  const portal = usePortal();
  const [notes, setNotes] = useState({});
  const apps = data?.applications || [];
  const selRef = data?.selected || (appParam && !data?.notFound ? appParam : null) || apps[0]?.internalRef || '';
  const sel = apps.find((a) => a.internalRef === selRef);
  const selNote = sel ? (sel.internalRef in notes ? notes[sel.internalRef] : sel.myOfficialRefNote) : null;
  const choose = (ref) => {
    const n = new URLSearchParams(sp);
    n.set('app', ref);
    setSp(n, { replace: true });
  };
  const kr = data?.portals.find((p) => p.status === 'ACTIVE');
  const others = (data?.portals || []).filter((p) => p !== kr);

  return (
    <Page
      crumb={[{ label: t('Мэдүүлэгч'), to: '/app' }, { label: t('Үр дүн') }]}
      title={t('Албан ёсны үр дүн шалгах')}
      subtitle={t('Визийн шийдвэрийг эрх бүхий байгууллага гаргана; хариуг албан ёсны порталаас шалгана')}
    >
      <Alert tone="info">
        {t('Энэ систем виз олгохгүй, визийн шийдвэр гаргахгүй. Албан ёсны хариуг зөвхөн Korea Visa Portal дээрээс шалгана.')}
      </Alert>
      <ErrorBox error={error} onRetry={reload} />
      {loading ? (
        <Skeleton rows={4} />
      ) : (
        data && (
          <>
            <div className="grid grid-2">
              <Card>
                <h2 id="steps-h">{t('Хэрхэн шалгах вэ')}</h2>
                <ol className="howto" aria-labelledby="steps-h">
                  <li>
                    {t(
                      'Бэлдэх: гадаад паспортын дугаар, төрсөн огноо, БНСУ-ын эрх бүхий байгууллагаас (ЭСЯ/KVAC) олгосон албан ёсны мэдүүлгийн дугаар — хүлээн авсан баримт дээр бий.',
                    )}
                  </li>
                  <li>{t('«Албан ёсны порталд шалгах» товчоор Korea Visa Portal-ын хариу шалгах хуудсыг шинэ цонхонд нээнэ.')}</li>
                  <li>{t('Порталд мэдүүлгийн төрлөө сонгоод мэдээллээ паспорт дээрх бичлэгтэй яг ижлээр (латинаар) оруулна.')}</li>
                  <li>{t('Хариуг порталаас уншина. Энэ систем хариуг татахгүй, хадгалахгүй.')}</li>
                </ol>
                <p className="small muted mb0">{resultNotice()}</p>
              </Card>

              <Card>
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
                    <Field label={t('Мэдүүлэг сонгох')} htmlFor="app">
                      <select id="app" value={selRef} onChange={(e) => choose(e.target.value)}>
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
                          {t(
                            'Порталд БНСУ-ын байгууллагаас олгосон дугаараа оруулна. «Бүрэн/Дутуу» нь материалын бүрдэл — визийн шийдвэр биш.',
                          )}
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
            </div>

            <Card className="mt">
              <h2>{t('Албан ёсны портал')}</h2>
              {kr ? (
                <div className="stack">
                  <p className="mb0">
                    <strong>{kr.name}</strong> — Korea Visa Portal{' '}
                    {kr.url && <span className="small muted">({new URL(kr.url).hostname})</span>}
                  </p>
                  {kr.problem && <Alert tone="danger">{PROBLEM[kr.problem]?.() || PROBLEM.INVALID()}</Alert>}
                  {portal.error}
                  <div>
                    <Button disabled={!kr.url} aria-describedby={kr.problem ? undefined : 'portal-note'} onClick={() => portal.ask(kr)}>
                      {t('Албан ёсны порталд шалгах ↗')}
                    </Button>
                  </div>
                  <p id="portal-note" className="small muted mb0">
                    {t('Шинэ цонхонд нээгдэнэ. Паспорт, анкет, файлын мэдээллийг холбоосоор дамжуулахгүй.')}
                  </p>
                </div>
              ) : (
                <Alert tone="danger">{PROBLEM.MISSING()}</Alert>
              )}
              {others.length > 0 && (
                <ul className="plain-list mt" aria-label={t('Бусад улс')}>
                  {others.map((c) => (
                    <li key={c.iso}>
                      {c.name} <Badge tone="muted">{t('Тун удахгүй')}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="mt">
              <h2>{t('Анхаарах')}</h2>
              <ResultNotes />
            </Card>
          </>
        )
      )}
      {portal.dialog}
    </Page>
  );
}
