import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppShell from '../components/Layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../api/client';
import styles from './SettingsPages.module.css';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, updateProfile, logout } = useAuth();

  const [intervalMiles, setIntervalMiles] = useState(user?.default_interval_miles || 25);
  const [loadWeight, setLoadWeight] = useState(user?.default_load_weight_lb || 35000);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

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
    await logout();
    navigate('/login');
  };

  return (
    <AppShell title="Settings" subtitle="Configure default checkpoint sampling and freight preferences">
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Routing Preferences</h2>
          <p className={styles.sub}>
            Set default values used when opening the Route Planner.
          </p>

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

            {message && <div className={styles.successMsg}>{message}</div>}
            {error && <div className={styles.errorMsg}>{error}</div>}

            <button type="submit" className={styles.saveBtn} disabled={saving}>
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </form>
        </section>

        <section className={styles.card}>
          <h2>Session &amp; Account</h2>
          {isAuthenticated ? (
            <>
              <p className={styles.sub}>
                Signed in as <strong>{user?.email}</strong>.
              </p>
              <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
                Sign Out
              </button>
            </>
          ) : (
            <>
              <p className={styles.sub}>
                You are currently browsing without an account. Sign in to sync your preferences
                across devices.
              </p>
              <Link to="/login" className={styles.saveBtn}>
                Sign In
              </Link>
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
