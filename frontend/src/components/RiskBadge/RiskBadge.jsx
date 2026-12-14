import React from 'react';
import { getRiskMeta } from '../../utils/risk';
import styles from './RiskBadge.module.css';

export default function RiskBadge({ level, size = 'md' }) {
  const meta = getRiskMeta(level);
  const key = (level || 'UNKNOWN').toLowerCase();
  return (
    <span className={`${styles.badge} ${styles[key] || styles.unknown} ${styles[size]}`}>
      <span className={styles.dot} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
