import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import AppShell from '../components/Layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../api/client';
import styles from './SettingsPages.module.css';

export default function ProfilePage() {
  const { user, isAuthenticated, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [companyName, setCompanyName] = useState(user?.company_name || '');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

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

  return (
    <AppShell title="Profile" subtitle="Manage your HaulWise driver or fleet operator identity">
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>Account Information</h2>
          {!isAuthenticated ? (
            <>
              <p className={styles.sub}>
                Sign in or create a HaulWise account to manage your profile.
              </p>
              <Link to="/login" className={styles.saveBtn}>
                Sign In
              </Link>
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

              <button type="submit" className={styles.saveBtn} disabled={saving}>
                {saving ? 'Updating...' : 'Save Profile'}
              </button>
            </form>
          )}
        </section>
      </div>
    </AppShell>
  );
}
