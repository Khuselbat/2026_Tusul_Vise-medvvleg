import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../i18n.js';

// Нээлтийн intro видео (D-104). Видео өөрийн серверээс (/intro/intro.mp4, CSP media-src 'self'), дуугүй; poster-гүй — бараан фон.
// Гарах нөхцөл: ?intro=1 → заавал; ?intro=0, prefers-reduced-motion, navigator.webdriver (E2E), / биш хуудас,
// энэ session-д аль хэдийн үзсэн → гарахгүй. Ачаалагдахгүй/3 сек-д эхлэхгүй бол шууд апп руу; 12 сек-ээс урт бол дуусгана.

const SEEN_KEY = 'civiz.introSeen';
const START_TIMEOUT_MS = 3000;
const MAX_MS = 12000;
const FADE_MS = 500;

export function shouldShowIntro(win = typeof window === 'undefined' ? null : window) {
  if (!win) return false;
  const p = new URLSearchParams(win.location.search).get('intro');
  if (p === '1') return true;
  if (p === '0') return false;
  if (win.location.pathname !== '/') return false;
  if (win.navigator?.webdriver) return false;
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  try {
    if (win.sessionStorage.getItem(SEEN_KEY)) return false;
  } catch {
    /* хувийн горим — sessionStorage байхгүй: үзүүлнэ */
  }
  return true;
}

function markSeen() {
  try {
    window.sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* хувийн горим */
  }
}

export default function VideoIntro() {
  const [phase, setPhase] = useState(() => (shouldShowIntro() ? 'play' : 'done'));
  const videoRef = useRef(null);
  const skipRef = useRef(null);
  const started = useRef(false);

  // fade=false — алдаа/эхлээгүй үед бүдгэрэлгүйгээр шууд
  const finish = useCallback((fade = true) => {
    markSeen();
    setPhase((p) => (p === 'done' ? p : fade ? 'fade' : 'done'));
  }, []);

  useEffect(() => {
    if (phase !== 'fade') return undefined;
    const id = setTimeout(() => setPhase('done'), FADE_MS);
    return () => clearTimeout(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'play') return undefined;
    markSeen();
    skipRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    const startTimer = setTimeout(() => {
      if (!started.current) finish(false);
    }, START_TIMEOUT_MS);
    // autoplay хориглогдвол (play() reject) апп руу шууд
    const pr = videoRef.current?.play?.();
    if (pr?.catch) pr.catch(() => finish(false));
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(startTimer);
      document.body.style.overflow = prevOverflow;
    };
    // зөвхөн эхлэхэд нэг удаа
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPlaying = () => {
    if (started.current) return;
    started.current = true;
    setTimeout(() => finish(), MAX_MS);
  };

  if (phase === 'done') return null;
  return (
    <div
      className={`video-intro${phase === 'fade' ? ' is-fading' : ''}`}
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
