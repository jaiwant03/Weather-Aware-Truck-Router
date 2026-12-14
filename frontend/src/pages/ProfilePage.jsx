import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/Layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { extractApiError, listJourneys } from '../api/client';
import { formatDateTime } from '../utils/risk';
import styles from './SettingsPages.module.css';

export default function ProfilePage() {
  const { user, isAuthenticated, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [companyName, setCompanyName] = useState(user?.company_name || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);
  const [recentJourneys, setRecentJourneys] = useState([]);

  useEffect(() => {
    let active = true;
    listJourneys(6)
      .then((data) => {
        if (active) setRecentJourneys(data);
      })
      .catch(() => {
        if (active) setRecentJourneys([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    setSaving(true);
    try {
      await updateProfile({ full_name: fullName.trim(), company_name: companyName.trim() });
      setMessage('Profile updated in MongoDB.');
    } catch (err) {
      setError(extractApiError(err, 'Unable to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  const safeCount = recentJourneys.filter((j) => j.safe_route_available).length;
  const blockedCount = recentJourneys.filter((j) => !j.safe_route_available).length;

  return (
    <AppShell title="Profile" subtitle="Manage your HaulWise driver or fleet operator identity">
      <div className={styles.pageWrap}>
        <div className={styles.grid}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <div>
                <h2>Account Information</h2>
                <p className={styles.sub}>Update your display name and fleet organization.</p>
              </div>
            </div>

            {!isAuthenticated ? (
              <>
                <p className={styles.sub}>
                  Sign in or create a HaulWise account to manage your profile.
                </p>
                <div className={styles.cardActions}>
                  <Link to="/login" className={styles.saveBtn}>
                    Sign In
                  </Link>
                </div>
              </>
            ) : (
              <form className={styles.form} onSubmit={handleSubmit}>
                <div className={styles.field}>
                  <label htmlFor="profile-name">Full Name</label>
                  <input
                    id="profile-name"
                    type="text"
                    className={styles.input}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="profile-email">Email</label>
                  <input
                    id="profile-email"
                    type="email"
                    className={styles.input}
                    value={user?.email || ''}
                    disabled
                  />
                </div>

                <div className={styles.field}>
                  <label htmlFor="profile-company">Fleet / Company Name</label>
                  <input
                    id="profile-company"
                    type="text"
                    className={styles.input}
                    placeholder="Optional"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>

                {message && <div className={styles.successMsg}>{message}</div>}
                {error && <div className={styles.errorMsg}>{error}</div>}

                <div className={styles.cardActions}>
                  <button type="submit" className={styles.saveBtn} disabled={saving}>
                    {saving ? 'Updating...' : 'Save Profile'}
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <div>
                <h2>Fleet Defaults Summary</h2>
                <p className={styles.sub}>Synced preferences from your HaulWise account.</p>
              </div>
            </div>

            <div className={styles.infoList}>
              <div className={styles.infoRow}>
                <span>Default Interval</span>
                <strong className="mono">{user?.default_interval_miles || 25} miles</strong>
              </div>
              <div className={styles.infoRow}>
                <span>Default Load Weight</span>
                <strong className="mono">
                  {Number(user?.default_load_weight_lb || 35000).toLocaleString()} lb
                </strong>
              </div>
              <div className={styles.infoRow}>
                <span>Member Since</span>
                <strong>{user?.created_at ? formatDateTime(user.created_at) : '—'}</strong>
              </div>
            </div>

            <div className={styles.cardActions}>
              <Link to="/settings" className={styles.secondaryBtn}>
                Configure Preferences
              </Link>
              <Link to="/planner" className={styles.saveBtn}>
                Open Route Planner
              </Link>
            </div>
          </section>
        </div>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Dispatch Activity &amp; Recent Corridors</h2>
              <p className={styles.sub}>
                Real-time summary of your saved MongoDB route analyses.
              </p>
            </div>
            <Link to="/history" className={styles.secondaryBtn}>
              View Full History
            </Link>
          </div>

          <div className={styles.refGrid}>
            <div className={styles.refBox}>
              <h3>Saved Journeys</h3>
              <p>
                <strong className="mono">{recentJourneys.length}</strong> recent route analyses
                stored in MongoDB Atlas.
              </p>
            </div>
            <div className={styles.refBox}>
              <h3>Safe Routes Cleared</h3>
              <p>
                <strong className="mono">{safeCount}</strong> corridors met all weather and
                load-weight safety criteria.
              </p>
            </div>
            <div className={styles.refBox}>
              <h3>No-Travel Alerts</h3>
              <p>
                <strong className="mono">{blockedCount}</strong> corridors flagged with extreme
                wind or precipitation hazards.
              </p>
            </div>
          </div>

          {recentJourneys.length > 0 && (
            <div className={styles.infoList}>
              {recentJourneys.slice(0, 3).map((j) => (
                <Link key={j.id} to={`/journeys/${j.id}`} className={styles.infoRow}>
                  <span>
                    {j.origin_name} → {j.destination_name}
                  </span>
                  <strong>
                    {j.primary_distance_miles ? `${j.primary_distance_miles} mi` : '—'} ·{' '}
                    {j.safe_route_available ? 'Safe Route' : 'No-Travel'}
                  </strong>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
