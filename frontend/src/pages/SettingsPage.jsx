import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppShell from '../components/Layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { extractApiError, fetchHealth } from '../api/client';
import styles from './SettingsPages.module.css';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, updateProfile, logout } = useAuth();

  const [intervalMiles, setIntervalMiles] = useState(user?.default_interval_miles || 25);
  const [loadWeight, setLoadWeight] = useState(user?.default_load_weight_lb || 35000);
  const [health, setHealth] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth({ status: 'offline' });
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (!isAuthenticated) {
      window.localStorage.setItem(
        'haulwise_prefs',
        JSON.stringify({ intervalMiles: Number(intervalMiles), loadWeight: Number(loadWeight) })
      );
      setMessage('Preferences saved locally for this browser.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        default_interval_miles: Number(intervalMiles),
        default_load_weight_lb: Number(loadWeight),
      });
      setMessage('Routing preferences saved to your MongoDB account.');
    } catch (err) {
      setError(extractApiError(err, 'Unable to save settings.'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    navigate('/', { replace: true });
    await logout();
  };

  const weightNum = Number(loadWeight) || 0;
  const loadRuleSummary =
    weightNum > 40000
      ? 'Active Load Rules: 35–44 mph wind escalates to SEVERE; 45–54 mph wind escalates to NO_TRAVEL.'
      : weightNum > 30000
      ? 'Active Load Rule: 45–54 mph wind escalates to NO_TRAVEL (35–44 mph remains HIGH).'
      : 'Standard Wind Thresholds: Load is <= 30,000 lb (only >= 55 mph wind triggers NO_TRAVEL).';

  return (
    <AppShell title="Settings" subtitle="Configure default checkpoint sampling and freight preferences">
      <div className={styles.pageWrap}>
        <div className={styles.grid}>
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <div>
                <h2>Routing Preferences</h2>
                <p className={styles.sub}>Set default values used when opening the Route Planner.</p>
              </div>
              <span className={styles.badgeTeal}>{intervalMiles} mi / {weightNum.toLocaleString()} lb</span>
            </div>

            <form className={styles.form} onSubmit={handleSave}>
              <div className={styles.field}>
                <label htmlFor="pref-interval">Default Checkpoint Sampling Interval</label>
                <select
                  id="pref-interval"
                  className={styles.input}
                  value={intervalMiles}
                  onChange={(e) => setIntervalMiles(Number(e.target.value))}
                >
                  <option value={10}>10 miles (High detail)</option>
                  <option value={25}>25 miles (Standard)</option>
                  <option value={50}>50 miles (Long-haul)</option>
                </select>
              </div>

              <div className={styles.field}>
                <label htmlFor="pref-weight">Default Truck Load Weight (lb)</label>
                <input
                  id="pref-weight"
                  type="number"
                  min="1000"
                  max="160000"
                  step="500"
                  className={styles.input}
                  value={loadWeight}
                  onChange={(e) => setLoadWeight(Number(e.target.value))}
                />
              </div>

              <div className={styles.rulePreview}>{loadRuleSummary}</div>

              {message && <div className={styles.successMsg}>{message}</div>}
              {error && <div className={styles.errorMsg}>{error}</div>}

              <div className={styles.cardActions}>
                <button type="submit" className={styles.saveBtn} disabled={saving}>
                  {saving ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </form>
          </section>

          <section className={styles.card}>
            <div className={styles.cardHead}>
              <div>
                <h2>Session &amp; System Status</h2>
                <p className={styles.sub}>Account identity and live service connectivity.</p>
              </div>
            </div>

            <div className={styles.infoList}>
              <div className={styles.infoRow}>
                <span>Account</span>
                <strong>{isAuthenticated ? user?.email : 'Guest Session'}</strong>
              </div>
              <div className={styles.infoRow}>
                <span>Database (MongoDB Atlas)</span>
                <strong>{health?.database?.connected ? 'Connected' : 'Checking / Offline'}</strong>
              </div>
              <div className={styles.infoRow}>
                <span>Routing Provider</span>
                <strong>{health?.services?.mapbox_configured ? 'Mapbox Configured' : 'Missing Token'}</strong>
              </div>
              <div className={styles.infoRow}>
                <span>Weather Provider</span>
                <strong>Open-Meteo (0–48h)</strong>
              </div>
            </div>

            <div className={styles.cardActions}>
              {isAuthenticated ? (
                <>
                  <Link to="/profile" className={styles.secondaryBtn}>
                    Edit Profile
                  </Link>
                  <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
                    Sign Out
                  </button>
                </>
              ) : (
                <Link to="/login" className={styles.saveBtn}>
                  Sign In
                </Link>
              )}
            </div>
          </section>
        </div>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <div>
              <h2>Active Safety Thresholds &amp; Units</h2>
              <p className={styles.sub}>
                Standardized HaulWise risk boundaries applied across all route evaluations.
              </p>
            </div>
          </div>

          <div className={styles.refGrid}>
            <div className={styles.refBox}>
              <h3>Wind Speed (mph)</h3>
              <p>
                &lt; 25 Low · 25–34 Moderate · 35–44 High (Severe if &gt;40k lb) · 45–54 Severe
                (No Travel if &gt;30k lb) · ≥ 55 No Travel.
              </p>
            </div>
            <div className={styles.refBox}>
              <h3>Rainfall (in/hr)</h3>
              <p>
                &lt; 0.10 Low · 0.10–0.24 Moderate · 0.25–0.49 High · 0.50–1.00 Severe · &gt; 1.00
                No Travel.
              </p>
            </div>
            <div className={styles.refBox}>
              <h3>Snowfall (in/hr)</h3>
              <p>
                &lt; 0.5 Low · 0.5–0.99 Moderate · 1.0–1.99 High · 2.0–3.0 Severe · &gt; 3.0 No
                Travel.
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
