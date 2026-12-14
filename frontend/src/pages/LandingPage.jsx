import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Compass,
  Layers,
  MapPin,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Truck,
  Wind,
  X,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo/BrandLogo';
import { useAuth } from '../context/AuthContext';
import heroTruckImg from '../assets/hero-truck.jpg';
import featureRoutesImg from '../assets/feature-routes.jpg';
import featureWeatherImg from '../assets/feature-weather.jpg';
import authLogisticsImg from '../assets/auth-logistics.jpg';
import styles from './LandingPage.module.css';

function CountUp({ end, decimals = 0, duration = 1100, padZero = 0, comma = false }) {
  const [val, setVal] = useState(0);
  const elRef = useRef(null);

  useEffect(() => {
    const node = elRef.current;
    if (!node) return undefined;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setVal(end);
      return undefined;
    }

    let rafId = null;

    const runAnimation = () => {
      if (rafId) cancelAnimationFrame(rafId);
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setVal(end * eased);
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setVal(end);
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    if (typeof IntersectionObserver === 'undefined') {
      runAnimation();
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
      };
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            runAnimation();
          }
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [end, duration]);

  let formatted;
  if (decimals > 0) {
    formatted = val.toFixed(decimals);
  } else if (comma) {
    formatted = Math.round(val).toLocaleString();
  } else {
    formatted = String(Math.round(val)).padStart(padZero, '0');
  }

  return (
    <span
      ref={elRef}
      style={{ fontSize: 'inherit', fontWeight: 'inherit', color: 'inherit' }}
    >
      {formatted}
    </span>
  );
}

const CAPABILITIES = [
  {
    icon: Compass,
    title: 'Intelligent Route Alternatives',
    desc: 'Up to three genuine highway corridors compared side by side.',
  },
  {
    icon: CloudRain,
    title: 'Weather Forecast Intelligence',
    desc: '0–48 hour hourly wind, rain, and snowfall corridor modeling.',
  },
  {
    icon: Truck,
    title: 'Load-Aware Safety Analysis',
    desc: 'Automatic wind-risk escalation for heavy freight loads.',
  },
  {
    icon: MapPin,
    title: 'Predictive Checkpoint Monitoring',
    desc: '10, 25, or 50-mile road checkpoints matched to exact ETAs.',
  },
];

const STEPS = [
  {
    num: '01',
    icon: MapPin,
    tag: 'Origin · Load · Interval',
    title: 'Enter Your Journey',
    desc: 'Select origin, destination, departure time, load weight, and sampling interval.',
  },
  {
    num: '02',
    icon: Compass,
    tag: 'Up to 3 Corridors',
    title: 'Generate Alternative Routes',
    desc: 'Fetch up to three distinct driving corridors with real road geometry.',
  },
  {
    num: '03',
    icon: CloudRain,
    tag: '0–48h ETA Match',
    title: 'Analyze Weather Conditions',
    desc: 'Match Open-Meteo wind, rain, and snow forecasts to each checkpoint ETA.',
  },
  {
    num: '04',
    icon: ShieldAlert,
    tag: 'Wind · Rain · Snow',
    title: 'Evaluate Safety Risks',
    desc: 'Apply exact weather thresholds and load-dependent wind overrides.',
  },
  {
    num: '05',
    icon: ShieldCheck,
    tag: 'Safety-First Rank',
    title: 'Discover the Recommended Route',
    desc: 'Select the safest corridor prioritized over raw travel speed.',
  },
];

export default function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('home');
  const [heroActive, setHeroActive] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !document.querySelector('[aria-label="HaulWise brand introduction"]');
  });

  useEffect(() => {
    const sectionIds = ['home', 'features', 'how-it-works', 'safety-intelligence', 'about'];
    const handleScroll = () => {
      const offset = 130;
      let current = 'home';
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el) {
          const top = el.getBoundingClientRect().top;
          if (top <= offset) {
            current = id;
          }
        }
      }
      setActiveSection(current);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (heroActive) return undefined;
    const onDone = () => setHeroActive(true);
    window.addEventListener('haulwise:intro-done', onDone);
    const fallback = setTimeout(() => setHeroActive(true), 5200);
    return () => {
      window.removeEventListener('haulwise:intro-done', onDone);
      clearTimeout(fallback);
    };
  }, [heroActive]);

  return (
    <div className={styles.page}>
      {/* Sticky Navbar */}
      <header className={styles.navbar}>
        <div className={styles.navInner}>
          <a href="#home" aria-label="HaulWise Home">
            <BrandLogo size="md" />
          </a>

          <nav className={styles.navLinks} aria-label="Landing Navigation">
            {[
              { id: 'home', label: 'Home' },
              { id: 'features', label: 'Features' },
              { id: 'how-it-works', label: 'How It Works' },
              { id: 'safety-intelligence', label: 'Safety Intelligence' },
              { id: 'about', label: 'About' },
            ].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={() => setActiveSection(item.id)}
                className={activeSection === item.id ? styles.navLinkActive : ''}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className={styles.navActions}>
            {isAuthenticated ? (
              <Link to="/dashboard" className={styles.primaryBtn}>
                Open Dashboard
                <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link to="/login" className={styles.ghostBtn}>
                  Sign In
                </Link>
                <Link to="/signup" className={styles.primaryBtn}>
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className={styles.mobileMenuBtn}
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>

        {menuOpen && (
          <div className={styles.mobileDrawer}>
            <a href="#home" onClick={() => setMenuOpen(false)}>Home</a>
            <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
            <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How It Works</a>
            <a href="#safety-intelligence" onClick={() => setMenuOpen(false)}>Safety Intelligence</a>
            <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
            <div className={styles.mobileDrawerActions}>
              <Link to="/login" className={styles.ghostBtn} onClick={() => setMenuOpen(false)}>
                Sign In
              </Link>
              <Link to="/planner" className={styles.primaryBtn} onClick={() => setMenuOpen(false)}>
                Plan Your Journey
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Full-Viewport Hero Section */}
      <section id="home" className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <div className={styles.heroPill}>
              <ShieldCheck size={15} />
              <span>Commercial Fleet Weather Intelligence</span>
            </div>

            <h1 className={`${styles.heroTitle} ${heroActive ? styles.heroAnimate : ''}`}>
              <span className={`${styles.heroLine} ${styles.line1}`}>Every Journey</span>
              <span className={`${styles.heroLine} ${styles.line2}`}>
                Deserves a <span className={styles.heroAccent}>Safer</span>
              </span>
              <span className={`${styles.heroLine} ${styles.line3}`}>
                <span className={styles.heroAccent}>Route.</span>
              </span>
            </h1>

            <p className={`${styles.heroDesc} ${heroActive ? styles.heroDescAnimate : ''}`}>
              Plan smarter truck journeys with intelligent weather analysis, predictive route risks
              and real-time safety insights.
            </p>

            <div className={`${styles.heroCtas} ${heroActive ? styles.heroCtasAnimate : ''}`}>
              <Link to="/planner" className={styles.heroPrimaryCta}>
                <span>Plan Your Journey</span>
                <ArrowRight size={17} />
              </Link>
              <a href="#how-it-works" className={styles.heroSecondaryCta}>
                Explore How It Works
              </a>
            </div>

            <div className={styles.heroStats}>
              <div>
                <strong>
                  Up to <CountUp end={3} duration={900} />
                </strong>
                <span>Real Highway Corridors</span>
              </div>
              <div>
                <strong>
                  0–<CountUp end={48} duration={1100} /> hr
                </strong>
                <span>Forecast Timeline</span>
              </div>
              <div>
                <strong>
                  <CountUp end={10} duration={900} /> / <CountUp end={25} duration={1000} /> /{' '}
                  <CountUp end={50} duration={1100} /> mi
                </strong>
                <span>Checkpoint Sampling</span>
              </div>
            </div>
          </div>

          <div className={styles.heroVisual}>
            <div className={styles.heroImageFrame}>
              <img
                src={heroTruckImg}
                alt="Commercial semi-truck on a scenic highway with weather intelligence radar arcs"
                className={styles.heroImg}
              />
              <svg className={styles.heroRouteSvg} viewBox="0 0 400 120" fill="none" aria-hidden="true">
                <path
                  id="hero-route-path"
                  className={styles.heroRouteFlow}
                  d="M16 96C95 96 120 38 198 44C276 50 315 24 384 20"
                  stroke="#9BCB55"
                  strokeWidth="3.8"
                  strokeDasharray="8 6"
                  strokeLinecap="round"
                />
                <circle cx="16" cy="96" r="6" fill="#087F78" stroke="#FAFBF8" strokeWidth="2.5" />
                <circle
                  className={styles.heroNodePulse}
                  cx="198"
                  cy="44"
                  r="9"
                  fill="rgba(229, 180, 67, 0.35)"
                />
                <circle cx="198" cy="44" r="6" fill="#E5B443" stroke="#FAFBF8" strokeWidth="2.5" />
                <circle cx="384" cy="20" r="7" fill="#9BCB55" stroke="#172421" strokeWidth="2.5" />
                <circle r="4.5" fill="#FAFBF8" stroke="#087F78" strokeWidth="2.5">
                  <animateMotion dur="3.4s" repeatCount="indefinite">
                    <mpath href="#hero-route-path" />
                  </animateMotion>
                </circle>
              </svg>
            </div>

            <div className={`${styles.floatingBadge} ${styles.badgeTop}`}>
              <Wind size={16} className={styles.badgeTeal} />
              <div>
                <strong>Load-Aware Wind Check</strong>
                <span>
                  <CountUp end={35000} comma /> lb · Corridor Clear
                </span>
              </div>
            </div>

            <div className={`${styles.floatingBadge} ${styles.badgeBottom}`}>
              <CheckCircle2 size={16} className={styles.badgeGreen} />
              <div>
                <strong>Route 1 Recommended</strong>
                <span>0.0 Severe mi · 100% Coverage</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Strip */}
      <section className={styles.capabilities}>
        <div className={styles.container}>
          <div className={styles.capGrid}>
            {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
              <div key={title} className={styles.capItem}>
                <div className={styles.capIcon}>
                  <Icon size={20} />
                </div>
                <h3>{title}</h3>
                <p>{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Alternating Features */}
      <section id="features" className={styles.features}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <span className={styles.sectionEyebrow}>Capabilities</span>
            <h2>
              Built for <span className={styles.headingAccent}>Safety-First</span> Freight Dispatch
            </h2>
            <p>
              Every corridor is evaluated across real road geometry, arrival-matched weather, and
              commercial truck load physics.
            </p>
          </div>

          {/* Feature Split 1 */}
          <div className={styles.featureSplit}>
            <div className={styles.featureText}>
              <span className={styles.featureTag}>01 · Smart Route Discovery</span>
              <h3>
                Compare up to three <span className={styles.headingAccent}>genuine highway</span>{' '}
                alternatives
              </h3>
              <p>
                HaulWise queries Mapbox Directions for alternative routes and discovers distinct
                highway corridors when fewer alternatives are returned—never duplicating or
                fabricating routes.
              </p>
              <ul className={styles.featureBullets}>
                <li>Distinct Blue, Purple, and Orange route overlays</li>
                <li>Exact road distance, duration, and estimated arrival</li>
                <li>Geometry overlap deduplication</li>
              </ul>
            </div>
            <div className={styles.featureVisualWrap}>
              <img
                src={featureRoutesImg}
                alt="Three distinct highway corridors connecting origin and destination"
                className={styles.featureBlendedImg}
                loading="lazy"
              />
              <div className={styles.featureOverlayCard}>
                <div className={styles.mockRouteRow}>
                  <span className={styles.dotBlue} />
                  <strong>Route 1</strong>
                  <span className={styles.pillSafe}>Recommended</span>
                  <span className={styles.monoRight}>
                    <CountUp end={324.8} decimals={1} /> mi · <CountUp end={13} />h <CountUp end={7} />m
                  </span>
                </div>
                <div className={styles.mockRouteRow}>
                  <span className={styles.dotPurple} />
                  <strong>Route 2</strong>
                  <span className={styles.pillAlt}>Alternative</span>
                  <span className={styles.monoRight}>
                    <CountUp end={384.4} decimals={1} /> mi · <CountUp end={14} />h <CountUp end={15} />m
                  </span>
                </div>
                <div className={styles.mockRouteRow}>
                  <span className={styles.dotOrange} />
                  <strong>Route 3</strong>
                  <span className={styles.pillAlt}>Alternative</span>
                  <span className={styles.monoRight}>
                    <CountUp end={358.8} decimals={1} /> mi · <CountUp end={14} />h <CountUp end={10} />m
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Feature Split 2 (Reversed) */}
          <div className={`${styles.featureSplit} ${styles.featureReversed}`}>
            <div className={styles.featureText}>
              <span className={styles.featureTag}>02 &amp; 04 · Weather &amp; Checkpoint Forecasting</span>
              <h3>
                Arrival-matched weather at every{' '}
                <span className={styles.headingAccent}>10, 25, or 50 miles</span>
              </h3>
              <p>
                Instead of checking current weather at the origin, HaulWise computes each
                checkpoint’s cumulative travel duration and matches Open-Meteo hourly wind,
                rainfall, and snowfall to its exact ETA.
              </p>
              <ul className={styles.featureBullets}>
                <li>Segment-level duration annotations for realistic ETAs</li>
                <li>Wind (mph), Rain (in/hr), and Snow (in/hr) units</li>
                <li>Honest Unknown status when forecast data is unavailable</li>
              </ul>
            </div>
            <div className={styles.featureVisualWrap}>
              <img
                src={featureWeatherImg}
                alt="Commercial truck corridor with weather radar checkpoints and wind streamlines"
                className={styles.featureBlendedImg}
                loading="lazy"
              />
              <div className={styles.featureOverlayCard}>
                <div className={styles.cpStrip}>
                  <div className={styles.cpNode}>
                    <span className={styles.cpTime}>12:00 PM</span>
                    <strong className={styles.cpMile}>0 mi · Origin</strong>
                    <span className={styles.riskLow}>
                      <CountUp end={12} /> mph · Low
                    </span>
                  </div>
                  <div className={styles.cpNode}>
                    <span className={styles.cpTime}>02:45 PM</span>
                    <strong className={styles.cpMile}>
                      <CountUp end={150} /> mi · I-40
                    </strong>
                    <span className={styles.riskMod}>
                      <CountUp end={29} /> mph · Moderate
                    </span>
                  </div>
                  <div className={styles.cpNode}>
                    <span className={styles.cpTime}>05:20 PM</span>
                    <strong className={styles.cpMile}>
                      <CountUp end={310} /> mi · Dest
                    </strong>
                    <span className={styles.riskLow}>
                      <CountUp end={14} /> mph · Low
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Feature Split 3 */}
          <div className={styles.featureSplit}>
            <div className={styles.featureText}>
              <span className={styles.featureTag}>03, 05 &amp; 06 · Load-Aware Maps &amp; Recommendations</span>
              <h3>
                Interactive corridor heatmaps &amp;{' '}
                <span className={styles.headingAccent}>safety-first ranking</span>
              </h3>
              <p>
                Explore Wind, Rain, Snow, and Combined Risk layers across a 0–48 hour forecast
                slider. Heavy loads trigger stricter wind thresholds so unsafe routes are never
                recommended simply for being shorter.
              </p>
              <ul className={styles.featureBullets}>
                <li>Strict lexicographical ranking: Severe → High → Avg Risk → Time</li>
                <li>Automatic No-Travel exclusion for extreme conditions</li>
                <li>Interactive Mapbox checkpoint popups with full rationale</li>
              </ul>
            </div>
            <div className={styles.featureVisualWrap}>
              <img
                src={authLogisticsImg}
                alt="Freight truck protected by load-aware weather shield"
                className={styles.featureBlendedImg}
                loading="lazy"
              />
              <div className={styles.featureOverlayCard}>
                <div className={styles.recBox}>
                  <div className={styles.recHead}>
                    <ShieldCheck size={18} />
                    <strong>Lexicographical Safety Priority</strong>
                  </div>
                  <div className={styles.recSteps}>
                    <span>1. Exclude No-Travel &amp; Incomplete Coverage</span>
                    <span>2. Fewest Severe Miles → 3. Fewest High Miles</span>
                    <span>4. Lowest Avg Risk → 5. Shortest Travel Time</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className={styles.howItWorks}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <span className={styles.sectionEyebrow}>Workflow</span>
            <h2>
              How HaulWise Evaluates <span className={styles.headingAccent}>Every Mile</span>
            </h2>
          </div>

          <div className={styles.stepsTrackWrap}>
            <div className={styles.stepsConnector} aria-hidden="true" />
            <div className={styles.stepsTrack}>
              {STEPS.map(({ num, icon: Icon, tag, title, desc }, idx) => (
                <div
                  key={num}
                  className={`${styles.stepItem} ${idx === STEPS.length - 1 ? styles.stepFinal : ''}`}
                >
                  <div className={styles.stepTop}>
                    <div className={styles.stepNum}>
                      <CountUp end={Number(num)} padZero={2} duration={900} />
                    </div>
                    <div className={styles.stepIconWrap}>
                      <Icon size={17} />
                    </div>
                  </div>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                  <span className={styles.stepTag}>{tag}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Safety Intelligence */}
      <section id="safety-intelligence" className={styles.safetySection}>
        <div className={styles.container}>
          <div className={styles.sectionHead}>
            <span className={styles.sectionEyebrow}>Safety Rules</span>
            <h2>
              Precision Thresholds &amp;{' '}
              <span className={styles.headingAccent}>Load-Weight Overrides</span>
            </h2>
            <p>
              Weather risks are evaluated independently per hazard—never averaged together—and
              escalated when truck weight increases crosswind instability.
            </p>
          </div>

          <div className={styles.safetyGrid3}>
            {/* Wind Card */}
            <div className={styles.hazardCard}>
              <div className={styles.hazardHead}>
                <div className={styles.hazardIconTeal}>
                  <Wind size={20} />
                </div>
                <div>
                  <h3>Wind Speed</h3>
                  <span>Sustained mph · Load-sensitive</span>
                </div>
              </div>
              <div className={styles.spectrumBar} aria-hidden="true">
                <span className={styles.segLow} />
                <span className={styles.segMod} />
                <span className={styles.segHigh} />
                <span className={styles.segSev} />
                <span className={styles.segNt} />
              </div>
              <div className={styles.tierList}>
                <div className={styles.tierRow}><span>Low</span><strong className="mono">&lt; <CountUp end={25} /> mph</strong></div>
                <div className={styles.tierRow}><span>Moderate</span><strong className="mono"><CountUp end={25} />–<CountUp end={34} /> mph</strong></div>
                <div className={styles.tierRow}><span>High</span><strong className="mono"><CountUp end={35} />–<CountUp end={44} /> mph</strong></div>
                <div className={styles.tierRow}><span>Severe</span><strong className="mono"><CountUp end={45} />–<CountUp end={54} /> mph</strong></div>
                <div className={styles.tierRow}><span>No Travel</span><strong className="mono">≥ <CountUp end={55} /> mph</strong></div>
              </div>
            </div>

            {/* Rain Card */}
            <div className={styles.hazardCard}>
              <div className={styles.hazardHead}>
                <div className={styles.hazardIconBlue}>
                  <CloudRain size={20} />
                </div>
                <div>
                  <h3>Rainfall Intensity</h3>
                  <span>Hourly rate in in/hr</span>
                </div>
              </div>
              <div className={styles.spectrumBar} aria-hidden="true">
                <span className={styles.segLow} />
                <span className={styles.segMod} />
                <span className={styles.segHigh} />
                <span className={styles.segSev} />
                <span className={styles.segNt} />
              </div>
              <div className={styles.tierList}>
                <div className={styles.tierRow}><span>Low</span><strong className="mono">&lt; <CountUp end={0.1} decimals={2} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>Moderate</span><strong className="mono"><CountUp end={0.1} decimals={2} />–<CountUp end={0.24} decimals={2} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>High</span><strong className="mono"><CountUp end={0.25} decimals={2} />–<CountUp end={0.49} decimals={2} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>Severe</span><strong className="mono"><CountUp end={0.5} decimals={2} />–<CountUp end={1.0} decimals={2} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>No Travel</span><strong className="mono">&gt; <CountUp end={1.0} decimals={2} /> in/hr</strong></div>
              </div>
            </div>

            {/* Snow Card */}
            <div className={styles.hazardCard}>
              <div className={styles.hazardHead}>
                <div className={styles.hazardIconSlate}>
                  <Snowflake size={20} />
                </div>
                <div>
                  <h3>Snowfall Intensity</h3>
                  <span>Hourly depth in in/hr</span>
                </div>
              </div>
              <div className={styles.spectrumBar} aria-hidden="true">
                <span className={styles.segLow} />
                <span className={styles.segMod} />
                <span className={styles.segHigh} />
                <span className={styles.segSev} />
                <span className={styles.segNt} />
              </div>
              <div className={styles.tierList}>
                <div className={styles.tierRow}><span>Low</span><strong className="mono">&lt; <CountUp end={0.5} decimals={1} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>Moderate</span><strong className="mono"><CountUp end={0.5} decimals={1} />–<CountUp end={0.99} decimals={2} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>High</span><strong className="mono"><CountUp end={1.0} decimals={1} />–<CountUp end={1.99} decimals={2} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>Severe</span><strong className="mono"><CountUp end={2.0} decimals={1} />–<CountUp end={3.0} decimals={1} /> in/hr</strong></div>
                <div className={styles.tierRow}><span>No Travel</span><strong className="mono">&gt; <CountUp end={3.0} decimals={1} /> in/hr</strong></div>
              </div>
            </div>
          </div>

          {/* Load-Weight Rules + No-Travel Guardrail Banner */}
          <div className={styles.guardrailSplit}>
            <div className={styles.loadRulesCard}>
              <div className={styles.hazardHead}>
                <div className={styles.hazardIconTeal}>
                  <Truck size={20} />
                </div>
                <div>
                  <h3>Load-Weight Wind Overrides</h3>
                  <span>Strict greater-than freight stability rules</span>
                </div>
              </div>
              <div className={styles.overrideRows}>
                <div className={styles.overrideItem}>
                  <span>Wind <CountUp end={35} />–<CountUp end={44} /> mph &amp; Load &gt; <CountUp end={40000} comma /> lb</span>
                  <strong className={styles.pillSev}>Severe</strong>
                </div>
                <div className={styles.overrideItem}>
                  <span>Wind <CountUp end={45} />–<CountUp end={54} /> mph &amp; Load &gt; <CountUp end={30000} comma /> lb</span>
                  <strong className={styles.pillNt}>No Travel</strong>
                </div>
                <div className={styles.overrideItem}>
                  <span>Wind ≥ <CountUp end={55} /> mph (Any Load Weight)</span>
                  <strong className={styles.pillNt}>No Travel</strong>
                </div>
              </div>
            </div>

            <div className={styles.guardrailCard}>
              <div className={styles.guardrailHead}>
                <ShieldAlert size={22} />
                <h3>Hard No-Travel Guardrail</h3>
              </div>
              <p>
                Routes containing any No-Travel segment or incomplete weather coverage are
                automatically excluded from safe recommendations—ensuring speed never overrides
                driver and cargo safety.
              </p>
              <div className={styles.guardrailTags}>
                <span>Zero Silent Downgrades</span>
                <span>Missing Data = Unknown</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Product Preview */}
      <section id="about" className={styles.previewSection}>
        <div className={styles.container}>
          <div className={styles.previewCard}>
            <div className={styles.previewCopy}>
              <span className={styles.sectionEyebrow}>Live Workspace</span>
              <h2>Inside the HaulWise Dispatch Console</h2>
              <p>
                Intelligent weather-aware truck routing that helps drivers and fleet operators make
                safer journey decisions through real-time route analysis, weather intelligence, and
                predictive risk assessment.
              </p>
              <div className={styles.previewHighlights}>
                <span><Layers size={15} /> Interactive Mapbox corridor &amp; heatmap</span>
                <span><CheckCircle2 size={15} /> MongoDB Atlas journey history</span>
              </div>
              <Link to="/planner" className={styles.primaryBtn}>
                Launch Route Planner
                <ArrowRight size={15} />
              </Link>
            </div>

            <div className={styles.previewMock}>
              <div className={styles.previewTopBar}>
                <span className={styles.previewTitle}>
                  Corridor Analysis · <CountUp end={25} /> mi Checkpoints
                </span>
                <span className={styles.previewPill}>
                  <CountUp end={100} />% Coverage
                </span>
              </div>
              <div className={styles.previewMetrics}>
                <div><span>Severe</span><strong>0.0 mi</strong></div>
                <div><span>High</span><strong>0.0 mi</strong></div>
                <div><span>Moderate</span><strong><CountUp end={25.0} decimals={1} /> mi</strong></div>
                <div><span>Avg Risk</span><strong><CountUp end={1.12} decimals={2} /></strong></div>
              </div>
              <div className={styles.previewBars}>
                <div className={styles.barRow}>
                  <span>Route 1</span>
                  <div className={styles.barTrack}><div className={styles.barLow} style={{ width: '92%' }} /></div>
                  <small>Recommended</small>
                </div>
                <div className={styles.barRow}>
                  <span>Route 2</span>
                  <div className={styles.barTrack}><div className={styles.barMod} style={{ width: '68%' }} /></div>
                  <small>Alternative</small>
                </div>
                <div className={styles.barRow}>
                  <span>Route 3</span>
                  <div className={styles.barTrack}><div className={styles.barHigh} style={{ width: '54%' }} /></div>
                  <small>Alternative</small>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className={styles.finalCta}>
        <div className={styles.container}>
          <h2>
            Make Every Mile a <span className={styles.headingAccent}>Smarter Decision.</span>
          </h2>
          <p>Start planning safer journeys with weather-aware truck routing.</p>
          <Link to="/planner" className={styles.finalCtaBtn}>
            <span>Start Planning</span>
            <ArrowRight size={17} />
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div className={styles.footerBrand}>
            <BrandLogo variant="dark" showTagline />
            <p>
              Intelligent weather-aware truck routing that helps drivers and fleet operators make
              safer journey decisions through real-time route analysis, weather intelligence, and
              predictive risk assessment.
            </p>
          </div>
          <div className={styles.footerCol}>
            <h4>Platform</h4>
            <a href="#features">Features</a>
            <a href="#how-it-works">How It Works</a>
            <a href="#safety-intelligence">Safety Intelligence</a>
          </div>
          <div className={styles.footerCol}>
            <h4>Workspace</h4>
            <Link to="/dashboard">Dashboard</Link>
            <Link to="/planner">Route Planner</Link>
            <Link to="/history">Journey History</Link>
          </div>
          <div className={styles.footerCol}>
            <h4>Account</h4>
            <Link to="/login">Sign In</Link>
            <Link to="/signup">Create Account</Link>
          </div>
        </div>
        <div className={styles.footerBottom}>
          <span>© {new Date().getFullYear()} HaulWise. Every Mile. Smarter. Safer.</span>
        </div>
      </footer>
    </div>
  );
}
