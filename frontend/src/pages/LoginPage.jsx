import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, ArrowRight } from 'lucide-react';
import BrandLogo from '../components/BrandLogo/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../api/client';
import authImg from '../assets/auth-logistics.jpg';
import styles from './AuthPages.module.css';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [forgotInfo, setForgotInfo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    setLoading(true);
    try {
      await login({ email: email.trim(), password, rememberMe });
      navigate('/dashboard');
    } catch (err) {
      setError(extractApiError(err, 'Invalid email or password.'));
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
              alt="HaulWise freight truck protected by weather intelligence shield"
              className={styles.leftImage}
            />
          </div>
          <h2 className={styles.leftTitle}>Every Mile. Smarter. Safer.</h2>
          <p className={styles.leftDesc}>
            Intelligent weather-aware truck routing that helps drivers and fleet operators make
            safer journey decisions through real-time route analysis and predictive risk
            assessment.
          </p>
        </div>

        <div className={styles.leftFooter}>
          HaulWise Fleet Weather Intelligence
        </div>
      </aside>

      <main className={styles.rightPanel}>
        <div className={styles.formBox}>
          <div className={styles.formHeader}>
            <h1>Welcome Back</h1>
            <p>Sign in to access your fleet routes and weather intelligence.</p>
          </div>

          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <div className={styles.field}>
              <label htmlFor="login-email">Email</label>
              <div className={styles.inputWrap}>
                <Mail size={16} className={styles.inputIcon} />
                <input
                  id="login-email"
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
              <label htmlFor="login-password">Password</label>
              <div className={styles.inputWrap}>
                <Lock size={16} className={styles.inputIcon} />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className={styles.input}
                  placeholder="Enter your password"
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
            </div>

            <div className={styles.rowBetween}>
              <label className={styles.checkboxLabel}>
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>
              <button
                type="button"
                className={styles.linkBtn}
                onClick={() => setForgotInfo((v) => !v)}
              >
                Forgot password?
              </button>
            </div>

            {forgotInfo && (
              <div className={styles.infoBanner}>
                Contact your HaulWise fleet administrator or create a new account to reset access.
              </div>
            )}

            {error && (
              <div className={styles.errorBanner} role="alert">
                {error}
              </div>
            )}

            <button type="submit" className={styles.submitBtn} disabled={loading}>
              <span>{loading ? 'Signing In...' : 'Sign In'}</span>
              <ArrowRight size={16} />
            </button>
          </form>

          <p className={styles.switchPrompt}>
            Don&apos;t have an account? <Link to="/signup">Sign Up</Link>
          </p>
          <p className={styles.guestLink}>
            <Link to="/planner">Continue directly to Route Planner →</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
