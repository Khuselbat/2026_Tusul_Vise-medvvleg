import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n.js';

// Нээлтийн intro видео (D-104, D-105). Видео өөрийн серверээс (/intro/intro.mp4, CSP media-src 'self'), дуугүй; poster-гүй.
// Зөвхөн 2 тохиолдолд: header-ийн лого дээр дарах, амжилттай нэвтрэх (2FA-ийн дараа) — useIntro().play(onDone).
// Сайт ачаалахад автоматаар гарахгүй. ?intro=0, navigator.webdriver (E2E), prefers-reduced-motion → тоглуулахгүй, onDone шууд.
// ?intro=1 — зөвхөн хөгжүүлэлтэд (vite dev) хуудас ачаалахад шалгах зорилгоор.
// Ачаалагдахгүй / 3 сек-д эхлэхгүй / autoplay хориглогдвол шууд; 12 сек-ээс урт бол дуусгана.

const START_TIMEOUT_MS = 3000;
const MAX_MS = 12000;
const FADE_MS = 500;

export function introDisabled(win = typeof window === 'undefined' ? null : window) {
  if (!win) return true;
  if (new URLSearchParams(win.location.search).get('intro') === '0') return true;
  if (win.navigator?.webdriver) return true;
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
  return false;
}

const IntroCtx = createContext({ play: (onDone) => onDone?.() });
export const useIntro = () => useContext(IntroCtx);

export function IntroProvider({ children }) {
  const [runId, setRunId] = useState(0); // 0 — тоглохгүй
  const active = useRef(false);
  const pending = useRef(null);

  const start = useCallback((onDone) => {
    active.current = true;
    pending.current = onDone || null;
    setRunId((n) => n + 1);
  }, []);

  const play = useCallback(
    (onDone) => {
      if (active.current) return; // давхар гаргахгүй (тоглож/бүдгэрч байхад дахин дарсныг үл тооно)
      if (introDisabled()) {
        onDone?.();
        return;
      }
      start(onDone);
    },
    [start],
  );

  // Бүдгэрч эхлэхэд шилжинэ — шинэ хуудас давхаргын доор бэлэн болно
  const onFinish = useCallback(() => {
    const fn = pending.current;
    pending.current = null;
    fn?.();
  }, []);
  const onClosed = useCallback(() => {
    active.current = false;
    setRunId(0);
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get('intro') === '1') start(null);
  }, [start]);

  const value = useMemo(() => ({ play }), [play]);
  return (
    <IntroCtx.Provider value={value}>
      {children}
      {runId > 0 && <VideoIntro key={runId} onFinish={onFinish} onClosed={onClosed} />}
    </IntroCtx.Provider>
  );
}

function VideoIntro({ onFinish, onClosed }) {
  const [fading, setFading] = useState(false);
  const videoRef = useRef(null);
  const skipRef = useRef(null);
  const started = useRef(false);
  const finished = useRef(false);
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  // fade=false — алдаа/эхлээгүй үед бүдгэрэлгүйгээр шууд
  const finish = useCallback(
    (fade = true) => {
      if (finished.current) return;
      finished.current = true;
      onFinish();
      if (fade) {
        setFading(true);
        later(onClosed, FADE_MS);
      } else onClosed();
    },
    [onFinish, onClosed],
  );

  useEffect(() => {
    skipRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    later(() => {
      if (!started.current) finish(false);
    }, START_TIMEOUT_MS);
    // autoplay хориглогдвол (play() reject) шууд
    const pr = videoRef.current?.play?.();
    if (pr?.catch) pr.catch(() => finish(false));
    const list = timers.current;
    return () => {
      window.removeEventListener('keydown', onKey);
      list.forEach(clearTimeout);
      document.body.style.overflow = prevOverflow;
    };
  }, [finish]);

  const onPlaying = () => {
    if (started.current) return;
    started.current = true;
    later(() => finish(), MAX_MS);
  };

  return (
    <div
      className={`video-intro${fading ? ' is-fading' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={t('Танилцуулга видео')}
      data-testid="video-intro"
    >
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        preload="auto"
        onPlaying={onPlaying}
        onEnded={() => finish()}
        onError={() => finish(false)}
      >
        {/* source-ийн алдаа <video>-д хүрдэггүй тул энд барина */}
        <source src="/intro/intro.mp4" type="video/mp4" onError={() => finish(false)} />
      </video>
      <button ref={skipRef} type="button" className="video-intro-skip" onClick={() => finish()}>
        {t('Алгасах')}
      </button>
    </div>
  );
}
