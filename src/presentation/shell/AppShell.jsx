import { useEffect, useState } from 'react';
import {
  Workflow, UploadCloud, ShieldCheck, SlidersHorizontal, Layers, LayoutDashboard, Activity, BellRing, Bell,
  LogOut, Sun, Moon, Contrast, Keyboard, FlaskConical, RotateCcw, Mail, AlertTriangle, CheckCircle2, Info, XCircle, Lock,
} from 'lucide-react';
import { store } from '../../data/dataStore.js';
import { authService, authorisedCourses } from '../../iam/accessControl.js';
import { useStore, Drawer, Modal, Switch, fmtAgo, initials, fmtDateTime, LAYERS } from '../components/ui.jsx';
import { navigate, useRoute } from '../router.js';
import { BrandMark } from './BrandMark.jsx';
import { COURSES, USERS } from '../../data/seed.js';

export const NAV = {
  admin: [
    { page: 'pipeline', label: 'Data pipeline', icon: Workflow, uc: 'UC-03', title: 'Data pipeline' },
    { page: 'library', label: 'Data library', icon: UploadCloud, uc: 'UC-01', title: 'Upload student data' },
    { page: 'validation', label: 'Validation', icon: ShieldCheck, uc: 'UC-02', title: 'Validate student data quality' },
    { page: 'governance', label: 'Governance', icon: SlidersHorizontal, uc: 'Admin', title: 'Risk criteria, model & audit' },
    { page: 'architecture', label: 'Architecture', icon: Layers, uc: 'A2', title: 'SAGE layered architecture' },
  ],
  lecturer: [
    { page: 'overview', label: 'Course dashboard', icon: LayoutDashboard, uc: 'UC-04', title: 'Academic performance & engagement' },
    { page: 'risk', label: 'Predictive risk', icon: Activity, uc: 'UC-05', title: 'Predictive risk assessment' },
    { page: 'alerts', label: 'Alerts', icon: BellRing, uc: 'UC-06', title: 'Risk alerts & notifications' },
    { page: 'architecture', label: 'Architecture', icon: Layers, uc: 'A2', title: 'SAGE layered architecture' },
  ],
};

const THEMES = [
  { key: 'light', label: 'Light', icon: Sun },
  { key: 'dark', label: 'Dark', icon: Moon },
  { key: 'contrast', label: 'High contrast', icon: Contrast },
];

export function AppShell({ children, title, crumbs, actions }) {
  const s = useStore();
  const { page } = useRoute();
  const user = s.session.user;
  const nav = NAV[user.role];
  const [notifOpen, setNotifOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const unread = s.notifications.filter((n) => n.lecturerId === user.id && !n.read).length;
  const live = s.versions.find((v) => v.version === s.liveVersion);

  useEffect(() => {
    document.documentElement.dataset.theme = s.theme;
  }, [s.theme]);

  useEffect(() => {
    const onKey = (e) => {
      const tag = e.target.tagName;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'b' || e.key === 'B') store.update((st) => { st.blueprint = !st.blueprint; });
      if (e.key === '?') setHelpOpen(true);
      if (e.key === 'n' && user.role === 'lecturer') setNotifOpen(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user.role]);

  const themeIdx = THEMES.findIndex((t) => t.key === s.theme);
  const ThemeIcon = THEMES[themeIdx].icon;

  return (
    <div className={`app ${s.blueprint ? 'bp-on' : ''} ${s.toasts.length ? 'has-toast' : ''}`}>
      <a href="#main" className="skip-link">Skip to report content</a>
      <nav className="rail" aria-label="Report pages">
        <a className="brand" href={`#/${nav[0].page}`} aria-label="SAGE home">
          <BrandMark className="brand-mark" />
          <div>
            <div className="brand-name">SAGE</div>
            <div className="brand-sub">Student Analytics &amp; Guidance</div>
          </div>
        </a>
        <div className="persona">
          <div className="avatar" aria-hidden>{initials(user.name)}</div>
          <div style={{ minWidth: 0 }}>
            <div className="persona-name">{user.name}</div>
            <div className="persona-role">{user.title}</div>
          </div>
        </div>
        <div className="nav-label">{user.role === 'admin' ? 'Data management' : 'Report pages'}</div>
        <div className="nav">
          {nav.map((n) => (
            <button key={n.page} className="nav-item" aria-current={page === n.page || (page === 'student' && n.page === 'overview') ? 'page' : undefined} onClick={() => navigate(n.page)}>
              <n.icon size={18} aria-hidden />
              <span>{n.label}</span>
              <span className="uc">{n.uc}</span>
            </button>
          ))}
        </div>
        <div className="rail-foot">
          <button className="rail-btn" onClick={() => store.update((st) => { st.blueprint = !st.blueprint; })} aria-pressed={s.blueprint}>
            <Layers size={15} aria-hidden /> Blueprint mode <span className="spacer" /> <span className="kbd">B</span>
          </button>
          <button className="rail-btn" onClick={() => store.update((st) => { st.theme = THEMES[(themeIdx + 1) % THEMES.length].key; })}>
            <ThemeIcon size={15} aria-hidden /> Theme: {THEMES[themeIdx].label}
          </button>
          <div className="row" style={{ gap: 6 }}>
            <button className="rail-btn" style={{ flex: 1 }} onClick={() => setHelpOpen(true)}><Keyboard size={15} aria-hidden /> Shortcuts</button>
            <button className="rail-btn" onClick={() => { authService.signOut(); navigate(''); }} aria-label="Sign out"><LogOut size={15} aria-hidden /></button>
          </div>
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <div style={{ minWidth: 0 }}>
            <div className="crumbs">SAGE report{crumbs ? ` › ${crumbs}` : ''}</div>
            <h1 className="page-title">{title}</h1>
          </div>
          <div className="topbar-right">
            <span className="pill live hide-sm" title={live ? `Published ${fmtDateTime(live.publishedAt)}` : ''}>
              Live version {s.liveVersion} · refreshed {live ? fmtAgo(live.publishedAt) : '—'}
            </span>
            {user.role === 'lecturer' && (
              <span className="pill hide-sm" title="Row-level security limits this report to courses assigned to you (NFR-06)">
                <Lock size={13} aria-hidden /> RLS: {authorisedCourses(user).length} of {COURSES.length} courses
              </span>
            )}
            {actions}
            {user.role === 'lecturer' && (
              <button className="icon-btn" onClick={() => setNotifOpen(true)} aria-label={`Notification centre, ${unread} unread`}>
                <Bell size={18} aria-hidden />
                {unread > 0 && <span className="badge-dot">{unread}</span>}
              </button>
            )}
          </div>
        </header>
        <main id="main" className="content" tabIndex={-1}>{children}</main>
      </div>

      {s.blueprint && (
        <div className="bp-legend" role="note" aria-label="Blueprint legend">
          <strong>Blueprint</strong>
          {Object.entries(LAYERS).map(([k, m]) => (
            <span key={k}><span className="sw" style={{ background: m.color }} />{m.label}</span>
          ))}
          <span className="muted" style={{ color: '#9fb5b6' }}>Hover a tag for details · press B to exit</span>
        </div>
      )}

      {notifOpen && <NotificationCentre onClose={() => setNotifOpen(false)} />}
      {helpOpen && <ShortcutHelp onClose={() => setHelpOpen(false)} />}
      {demoOpen && <DemoControls onClose={() => setDemoOpen(false)} />}
      {!demoOpen && !s.blueprint && (
        <button className="demo-fab" onClick={() => setDemoOpen(true)}>
          <FlaskConical size={16} aria-hidden /> Demo scenarios
        </button>
      )}
      <Toasts />
    </div>
  );
}

function Toasts() {
  const { toasts } = useStore();
  const icons = { success: CheckCircle2, error: XCircle, info: Info, warn: AlertTriangle };
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => {
        const I = icons[t.kind] || Info;
        return (
          <div className="toast" key={t.id} role="status">
            <I size={18} aria-hidden style={{ flex: 'none', marginTop: 1 }} />
            <div><div className="t-title">{t.title}</div>{t.body && <div className="t-body">{t.body}</div>}</div>
          </div>
        );
      })}
    </div>
  );
}

export function NotificationCentre({ onClose }) {
  const s = useStore();
  const mine = s.notifications.filter((n) => n.lecturerId === s.session.user.id).sort((a, b) => b.createdAt - a.createdAt);
  useEffect(() => {
    const t = setTimeout(() => store.update((st) => st.notifications.forEach((n) => { if (n.lecturerId === st.session.user.id) n.read = true; })), 1500);
    return () => clearTimeout(t);
  }, []);
  return (
    <Drawer title="Notification centre" icon={<Bell size={18} aria-hidden />} onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>
        Data alerts and subscription deliveries for your assigned courses only (row-level security). SAGE uses the Power BI Notification centre and university email — not Teams (C-04).
      </p>
      <div className="stack" style={{ gap: 10 }}>
        {mine.length === 0 && <p className="muted">No notifications yet.</p>}
        {mine.map((n) => (
          <div key={n.id} className={`notif ${n.read ? '' : 'unread'}`}>
            <div className={`notif-ico ${n.channel === 'alert' ? 'tone-concern' : 'tone-primary'}`}>
              {n.channel === 'alert' ? <BellRing size={17} aria-hidden /> : <Mail size={17} aria-hidden />}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{n.title}</div>
              <div className="small muted">{n.body}</div>
              <div className="row" style={{ marginTop: 6 }}>
                <span className="tiny muted">{fmtAgo(n.createdAt)} · {n.channel === 'alert' ? 'Data alert' : 'Email subscription'}</span>
                <span className="spacer" />
                <button className="btn sm" onClick={() => { onClose(); navigate(n.channel === 'alert' ? 'overview' : 'alerts', { course: n.courseId, ...(n.channel === 'alert' ? { filter: 'atrisk' } : { preview: n.id }) }); }}>
                  {n.channel === 'alert' ? 'Review students' : 'View email'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Drawer>
  );
}

function ShortcutHelp({ onClose }) {
  const rows = [
    ['B', 'Toggle Blueprint mode (architecture layer, Power BI feature and requirement IDs on every element)'],
    ['N', 'Open the Notification centre (lecturer)'],
    ['?', 'Show this help'],
    ['Tab / Shift+Tab', 'Move between controls; every control has a visible focus ring'],
    ['Enter / Space', 'Activate buttons, sort table columns, open a student'],
    ['Esc', 'Close dialogs and panels'],
  ];
  return (
    <Modal title="Keyboard shortcuts & accessibility" onClose={onClose}>
      <table className="data">
        <tbody>
          {rows.map(([k, d]) => (
            <tr key={k}><td style={{ width: 130 }}><span className="chip tone-primary mono">{k}</span></td><td>{d}</td></tr>
          ))}
        </tbody>
      </table>
      <hr className="divider" />
      <p className="small muted" style={{ margin: 0 }}>
        Designed to WCAG 2.2 AA: text contrast ≥ 4.5:1, status always shown with icon + text (never colour alone), targets ≥ 24 px,
        keyboard reachable controls, reduced-motion support, and Light / Dark / High-contrast themes.
      </p>
    </Modal>
  );
}

function DemoControls({ onClose }) {
  const s = useStore();
  const set = (k) => (v) => store.update((st) => { st.demo[k] = v; });
  const switchPersona = (persona) => {
    authService.signIn(persona);
    navigate(persona === 'lecturer' ? 'overview' : 'pipeline');
    onClose();
  };
  const rows = [
    ['uploadDrop', 'Drop connection during upload', 'UC-01 · AF-01.3'],
    ['validationInterrupt', 'Interrupt validation', 'UC-02 · AF-02.2'],
    ['consolidationFail', 'Fail consolidation', 'UC-03 · AF-03.3'],
    ['refreshFail', 'Fail the dataset refresh', 'NFR-15 · previous version stays live'],
    ['modelBelow', 'Model below NFR-19 thresholds', 'UC-05 · AF-05.4 "Indicative only"'],
    ['noRiskResults', 'No usable predictive results', 'UC-05 · AF-05.2 / UC-04 unavailable list'],
  ];
  const adminNoPerm = s.session.user.canUpload === false;
  return (
    <Drawer title="Demo scenarios" icon={<FlaskConical size={18} aria-hidden />} onClose={onClose}>
      <div className="banner warn" style={{ marginBottom: 12 }}>
        <AlertTriangle size={18} aria-hidden />
        <div><strong>Prototype controls — not part of SAGE</strong><div className="act">Use these to show alternative flows and error states during the demo or for report screenshots.</div></div>
      </div>
      <div className="eyebrow" style={{ margin: '8px 0' }}>Switch persona</div>
      <div className="row">
        <button className="btn sm" onClick={() => switchPersona('admin')}>IT / Data Administrator</button>
        <button className="btn sm" onClick={() => switchPersona('lecturer')}>Lecturer</button>
        <button className="btn sm" onClick={() => {
          store.update((st) => { st.session = { user: adminNoPerm ? USERS.admin : USERS.adminNoPermission, persona: 'admin', signedInAt: Date.now() }; });
          navigate('library');
          onClose();
        }}>{adminNoPerm ? 'Back to authorised admin' : 'Admin without upload permission'}</button>
      </div>
      <div className="eyebrow" style={{ margin: '18px 0 4px' }}>Alternative flows</div>
      {rows.map(([k, label, trace]) => (
        <div className="demo-row" key={k}>
          <div><div style={{ fontWeight: 600 }}>{label}</div><div className="tiny muted">{trace}</div></div>
          <Switch checked={s.demo[k]} onChange={set(k)} label={<span className="sr-only">{label}</span>} />
        </div>
      ))}
      <hr className="divider" />
      <button className="btn danger" onClick={() => { store.reset(); store.toast('info', 'Demo data reset', 'All uploads, refreshes and notifications are back to the starting scenario.'); onClose(); }}>
        <RotateCcw size={15} aria-hidden /> Reset demo data
      </button>
    </Drawer>
  );
}
