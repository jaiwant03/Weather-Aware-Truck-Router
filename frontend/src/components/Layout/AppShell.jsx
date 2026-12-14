import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Route as RouteIcon,
  CloudSun,
  History,
  Settings,
  User,
  Menu,
  X,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import BrandLogo from '../BrandLogo/BrandLogo';
import { useAuth } from '../../context/AuthContext';
import styles from './AppShell.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/planner', label: 'Route Planner', icon: RouteIcon },
  { to: '/weather', label: 'Weather Intelligence', icon: CloudSun },
  { to: '/history', label: 'Journey History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/profile', label: 'Profile', icon: User },
];

export default function AppShell({ children, title, subtitle }) {
  const navigate = useNavigate();
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    navigate('/', { replace: true });
    await logout();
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
          <div className={styles.sidebarBrandCard}>
            <div className={styles.sidebarBrandTop}>
              <BrandLogo size="sm" iconOnly />
              <div>
                <strong>HaulWise Dispatch</strong>
                <span>Every Mile. Smarter. Safer.</span>
              </div>
            </div>
            <div className={styles.sidebarBrandBadge}>
              <ShieldCheck size={14} />
              <span>Safety-First Weather Routing</span>
            </div>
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
