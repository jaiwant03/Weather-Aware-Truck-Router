import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Route as RouteIcon,
  BarChart3,
  CloudSun,
  History,
  Settings,
  User,
  Menu,
  X,
  LogOut,
} from 'lucide-react';
import BrandLogo from '../BrandLogo/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import { fetchHealth } from '../../api/client';
import styles from './AppShell.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/planner', label: 'Route Planner', icon: RouteIcon },
  { to: '/analysis', label: 'Route Analysis', icon: BarChart3 },
  { to: '/weather', label: 'Weather Intelligence', icon: CloudSun },
  { to: '/history', label: 'Journey History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/profile', label: 'Profile', icon: User },
];

export default function AppShell({ children, title, subtitle }) {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState(null);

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

  const isHealthy = health?.status === 'healthy';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className={styles.shell}>
      {mobileOpen && (
        <div
          className={styles.backdrop}
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.brandRow}>
          <Link to="/" onClick={() => setMobileOpen(false)} aria-label="HaulWise Landing Page">
            <BrandLogo size="sm" showTagline />
          </Link>
          <button
            type="button"
            className={styles.closeBtn}
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className={styles.nav} aria-label="Workspace Navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `${styles.navLink} ${isActive ? styles.navLinkActive : ''}`
              }
            >
              <Icon size={18} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.statusPill}>
            <span
              className={`${styles.statusDot} ${
                isHealthy ? styles.statusOnline : styles.statusDegraded
              }`}
            />
            <span>
              {health === null
                ? 'Checking API...'
                : isHealthy
                ? 'API & MongoDB Online'
                : 'API Degraded / Offline'}
            </span>
          </div>

          {isAuthenticated ? (
            <button type="button" className={styles.logoutBtn} onClick={handleLogout}>
              <LogOut size={15} />
              <span>Sign Out</span>
            </button>
          ) : (
            <Link to="/login" className={styles.signInLink}>
              Sign In / Create Account →
            </Link>
          )}
        </div>
      </aside>

      <div className={styles.mainWrapper}>
        <header className={styles.topbar}>
          <button
            type="button"
            className={styles.menuBtn}
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
          >
            <Menu size={20} />
          </button>

          <div className={styles.headerText}>
            <h1 className={styles.pageTitle}>{title}</h1>
            {subtitle && <p className={styles.pageSubtitle}>{subtitle}</p>}
          </div>

          <div className={styles.headerRight}>
            {isAuthenticated ? (
              <Link to="/profile" className={styles.profileChip}>
                <span className={styles.avatar}>
                  {(user?.full_name || 'H').charAt(0).toUpperCase()}
                </span>
                <span className={styles.profileName}>{user?.full_name}</span>
              </Link>
            ) : (
              <Link to="/login" className={styles.headerSignIn}>
                Sign In
              </Link>
            )}
          </div>
        </header>

        <main className={`${styles.content} pageEnter`}>{children}</main>
      </div>
    </div>
  );
}
