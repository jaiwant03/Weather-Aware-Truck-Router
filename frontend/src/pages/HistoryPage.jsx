import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, ExternalLink, Plus } from 'lucide-react';
import AppShell from '../components/Layout/AppShell';
import { deleteJourney, extractApiError, listJourneys } from '../api/client';
import { formatDateTime } from '../utils/risk';
import styles from './HistoryPage.module.css';

export default function HistoryPage() {
  const [journeys, setJourneys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = () => {
    setLoading(true);
    setError(null);
    listJourneys(50)
      .then((data) => setJourneys(data))
      .catch((err) => setError(extractApiError(err, 'Unable to load journey history.')))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    try {
      await deleteJourney(confirmTarget.id);
      setJourneys((prev) => prev.filter((j) => j.id !== confirmTarget.id));
      setConfirmTarget(null);
    } catch (err) {
      setError(extractApiError(err, 'Failed to delete journey.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell
      title="Journey History"
      subtitle="Persisted MongoDB route analyses and safety recommendations"
    >
      <div className={styles.card}>
        <div className={styles.header}>
          <h2 className={styles.title}>Saved Route Analyses ({journeys.length})</h2>
          <Link to="/planner" className={styles.newBtn}>
            <Plus size={15} />
            <span>New Route Analysis</span>
          </Link>
        </div>

        {error && (
          <div className={styles.errorBox} role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className={styles.skeletonList}>
            <div className={`skeleton ${styles.skeletonRow}`} />
            <div className={`skeleton ${styles.skeletonRow}`} />
            <div className={`skeleton ${styles.skeletonRow}`} />
          </div>
        ) : journeys.length === 0 ? (
          <div className={styles.emptyState}>
            <p>No saved journeys found in MongoDB.</p>
            <Link to="/planner" className={styles.emptyLink}>
              Plan your first weather-aware route
            </Link>
          </div>
        ) : (
          <div className={styles.tableScroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Corridor</th>
                  <th>Departure</th>
                  <th>Load</th>
                  <th>Interval</th>
                  <th>Safety Status</th>
                  <th>Distance / ETA</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {journeys.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <div className={styles.corridor}>
                        {j.origin_name} → {j.destination_name}
                      </div>
                      <div className={styles.created}>Saved {formatDateTime(j.created_at)}</div>
                    </td>
                    <td>{formatDateTime(j.departure_time)}</td>
                    <td className="mono">{Number(j.load_weight_lb).toLocaleString()} lb</td>
                    <td className="mono">{j.sampling_interval_miles} mi</td>
                    <td>
                      <span
                        className={`${styles.pill} ${
                          j.safe_route_available ? styles.pillSafe : styles.pillDanger
                        }`}
                      >
                        {j.safe_route_available ? 'Safe Route' : 'No-Travel Risk'}
                      </span>
                    </td>
                    <td className="mono">
                      {j.primary_distance_miles ? `${j.primary_distance_miles} mi` : '—'} ·{' '}
                      {j.primary_duration_display || '—'}
                    </td>
                    <td>
                      <div className={styles.actions}>
                        <Link
                          to={`/journeys/${j.id}`}
                          className={styles.openBtn}
                          aria-label={`Open journey ${j.origin_name} to ${j.destination_name}`}
                        >
                          <ExternalLink size={14} />
                          <span>Open</span>
                        </Link>
                        <button
                          type="button"
                          className={styles.deleteBtn}
                          onClick={() => setConfirmTarget(j)}
                          aria-label={`Delete journey ${j.origin_name} to ${j.destination_name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirmTarget && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="del-title">
          <div className={styles.modal}>
            <h3 id="del-title">Delete Saved Journey?</h3>
            <p>
              This will permanently remove the analysis for{' '}
              <strong>
                {confirmTarget.origin_name} → {confirmTarget.destination_name}
              </strong>{' '}
              from MongoDB.
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.cancelBtn}
                onClick={() => setConfirmTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className={styles.confirmDeleteBtn}
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Delete Journey'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
