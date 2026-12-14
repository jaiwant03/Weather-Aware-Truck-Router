import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, User, ArrowRight } from 'lucide-react';
import BrandLogo from '../components/BrandLogo/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../api/client';
import authImg from '../assets/auth-logistics.jpg';
import styles from './AuthPages.module.css';

function passwordStrength(pw) {
  if (!pw) return { label: 'Enter password', pct: 0, color: '#E8EDE7' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Weak', pct: 25, color: '#DE5959' };
  if (score === 2) return { label: 'Fair', pct: 50, color: '#E5B443' };
  if (score === 3) return { label: 'Good', pct: 75, color: '#087F78' };
  return { label: 'Strong', pct: 100, color: '#269B68' };
}

export default function SignupPage() {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const strength = useMemo(() => passwordStrength(password), [password]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!email.trim()) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the terms of service to continue.');
      return;
    }

    setLoading(true);
    try {
      await signup({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        confirm_password: confirmPassword,
        accepted_terms: acceptedTerms,
      });
      navigate('/dashboard');
    } catch (err) {
      setError(extractApiError(err, 'Unable to create account.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.authPage}>
      <aside className={styles.leftPanel}>
        <Link to="/" aria-label="Back to HaulWise Home">
          <BrandLogo variant="dark" showTagline />
        </Link>

        <div className={styles.leftContent}>
          <div className={styles.leftImageWrap}>
            <img
              src={authImg}
              alt="HaulWise commercial freight route protection"
              className={styles.leftImage}
            />
          </div>
          <h2 className={styles.leftTitle}>Join Safety-First Fleet Routing.</h2>
          <p className={styles.leftDesc}>
            Create your HaulWise account to save route analyses, track 48-hour corridor forecasts,
            and enforce load-dependent safety thresholds.
          </p>
        </div>

        <div className={styles.leftFooter}>
          HaulWise Fleet Weather Intelligence
        </div>
      </aside>

      <main className={styles.rightPanel}>
        <div className={styles.formBox}>
          <div className={styles.formHeader}>
            <h1>Create Account</h1>
            <p>Start planning safer commercial truck journeys.</p>
          </div>

          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <div className={styles.field}>
              <label htmlFor="signup-name">Full Name</label>
              <div className={styles.inputWrap}>
                <User size={16} className={styles.inputIcon} />
                <input
                  id="signup-name"
                  type="text"
                  className={styles.input}
                  placeholder="Alex Rivera"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="signup-email">Email</label>
              <div className={styles.inputWrap}>
                <Mail size={16} className={styles.inputIcon} />
                <input
                  id="signup-email"
                  type="email"
                  className={styles.input}
                  placeholder="driver@haulwise.io"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="signup-password">Password</label>
              <div className={styles.inputWrap}>
                <Lock size={16} className={styles.inputIcon} />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  className={styles.input}
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  className={styles.eyeBtn}
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className={styles.strengthWrap}>
                <div className={styles.strengthBar}>
                  <div
                    className={styles.strengthFill}
                    style={{ width: `${strength.pct}%`, backgroundColor: strength.color }}
                  />
                </div>
                <span>{strength.label}</span>
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="signup-confirm">Confirm Password</label>
              <div className={styles.inputWrap}>
                <Lock size={16} className={styles.inputIcon} />
                <input
                  id="signup-confirm"
                  type={showPassword ? 'text' : 'password'}
                  className={styles.input}
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
              />
              <span>I accept the HaulWise safety &amp; service terms</span>
            </label>

            {error && (
              <div className={styles.errorBanner} role="alert">
                {error}
              </div>
            )}

            <button type="submit" className={styles.submitBtn} disabled={loading}>
              <span>{loading ? 'Creating Account...' : 'Create Account'}</span>
              <ArrowRight size={16} />
            </button>
          </form>

          <p className={styles.switchPrompt}>
            Already have an account? <Link to="/login">Sign In</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
