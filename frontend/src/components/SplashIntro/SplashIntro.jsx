import React, { useEffect, useState } from 'react';
import styles from './SplashIntro.module.css';

// Plays once per page load/refresh, not on internal React Router navigation
let hasPlayedThisLoad = false;

export default function SplashIntro() {
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || hasPlayedThisLoad) return false;
    hasPlayedThisLoad = true;
    return true;
  });
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) return undefined;
    const exitTimer = setTimeout(() => setExiting(true), 4500);
    const hideTimer = setTimeout(() => {
      setVisible(false);
      window.dispatchEvent(new Event('haulwise:intro-done'));
    }, 5000);
    return () => {
      clearTimeout(exitTimer);
      clearTimeout(hideTimer);
    };
  }, [visible]);

  const handleSkip = () => {
    setExiting(true);
    setTimeout(() => {
      setVisible(false);
      window.dispatchEvent(new Event('haulwise:intro-done'));
    }, 300);
  };

  if (!visible) return null;

  return (
    <div
      className={`${styles.overlay} ${exiting ? styles.overlayExit : ''}`}
      role="status"
      aria-label="HaulWise brand introduction"
    >
      <div className={styles.center}>
        <div className={styles.emblemWrap}>
          <svg
            className={styles.emblemSvg}
            viewBox="0 0 120 120"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <circle
              className={styles.pulseRing}
              cx="60"
              cy="60"
              r="52"
              stroke="rgba(155, 203, 85, 0.35)"
              strokeWidth="1.5"
            />
            <path
              className={styles.shieldPath}
              d="M60 18L92 32V56C92 76.5 78.4 92.8 60 99C41.6 92.8 28 76.5 28 56V32L60 18Z"
              fill="rgba(6, 94, 89, 0.65)"
              stroke="#9BCB55"
              strokeWidth="2.8"
            />
            <path
              className={styles.roadPath}
              d="M44 76C44 62 56 59 60 49C64 39 76 39 76 34"
              stroke="#FAFBF8"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <circle className={styles.nodeStart} cx="44" cy="76" r="4" fill="#FAFBF8" />
            <circle className={styles.nodeEnd} cx="76" cy="34" r="4.5" fill="#9BCB55" />
          </svg>
        </div>

        <h1 className={styles.wordmark}>
          Haul<span>Wise</span>
        </h1>
        <p className={styles.tagline}>Every Mile. Smarter. Safer.</p>
        <div className={styles.progressTrack}>
          <div className={styles.progressBar} />
        </div>
      </div>

      <button type="button" className={styles.skipBtn} onClick={handleSkip}>
        Skip Intro →
      </button>
    </div>
  );
}
