import React from 'react';
import styles from './BrandLogo.module.css';

export default function BrandLogo({
  variant = 'light',
  size = 'md',
  showTagline = false,
  iconOnly = false,
}) {
  const isDark = variant === 'dark';

  return (
    <div className={`${styles.brand} ${styles[size]}`}>
      <svg
        className={styles.mark}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect
          width="48"
          height="48"
          rx="14"
          fill={isDark ? 'rgba(250, 251, 248, 0.14)' : '#087F78'}
        />
        <path
          d="M24 8L37 14V24C37 32.5 31.4 39.2 24 41.8C16.6 39.2 11 32.5 11 24V14L24 8Z"
          fill={isDark ? '#087F78' : '#065E59'}
          stroke="#9BCB55"
          strokeWidth="2"
        />
        <path
          d="M17.5 32C17.5 26 22.5 24.5 24 20.5C25.5 16.5 30.5 16.5 30.5 15"
          stroke="#FAFBF8"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <circle cx="30.5" cy="15" r="2.7" fill="#9BCB55" />
        <circle cx="17.5" cy="32" r="2.5" fill="#FAFBF8" />
      </svg>

      {!iconOnly && (
        <div className={styles.textWrap}>
          <span className={`${styles.wordmark} ${isDark ? styles.wordmarkDark : ''}`}>
            Haul<span className={styles.wordmarkAccent}>Wise</span>
          </span>
          {showTagline && (
            <span className={`${styles.tagline} ${isDark ? styles.taglineDark : ''}`}>
              Every Mile. Smarter. Safer.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
