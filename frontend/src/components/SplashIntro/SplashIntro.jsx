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

  const handleContinue = () => {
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
        <div className={styles.iconHalo}>
          <div className={styles.iconTile}>
            <svg
              className={styles.emblemSvg}
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                className={styles.shieldPath}
                d="M32 9L51 17.5V31C51 43 43 52.5 32 56C21 52.5 13 43 13 31V17.5L32 9Z"
                fill="#087F78"
                stroke="#9BCB55"
                strokeWidth="2.4"
              />
              <path
                className={styles.roadPath}
                d="M22 42C22 33 29.5 31 32 25C34.5 19 42 19 42 17"
                stroke="#FAFBF8"
                strokeWidth="3.6"
                strokeLinecap="round"
              />
              <circle className={styles.nodeStart} cx="22" cy="42" r="3.2" fill="#FAFBF8" />
              <circle className={styles.nodeEnd} cx="42" cy="17" r="3.6" fill="#9BCB55" />
            </svg>
          </div>
        </div>

        <h1 className={styles.wordmark}>HAULWISE</h1>
        <p className={styles.tagline}>Every Mile. Smarter. Safer.</p>

        {/* Animated route telemetry pulse line */}
        <svg
          className={styles.pulseLineSvg}
          viewBox="0 0 180 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            className={styles.pulseLinePath}
            d="M4 22H52L64 28L76 8L90 34L102 18L112 22H176"
            stroke="#FAFBF8"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div className={styles.progressTrack}>
          <div className={styles.progressBar} />
        </div>

        <button type="button" className={styles.continueBtn} onClick={handleContinue}>
          Continue to HAULWISE
        </button>
      </div>
    </div>
  );
}
