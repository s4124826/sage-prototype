import { useEffect, useState } from 'react';
import {
  Workflow, UploadCloud, ShieldCheck, SlidersHorizontal, Layers, LayoutDashboard, Activity, BellRing, Bell,
  LogOut, ChevronRight, Sun, Moon, Contrast, Keyboard, FlaskConical, RotateCcw, Mail, AlertTriangle, CheckCircle2, Info, XCircle, Lock,
} from 'lucide-react';
import { store } from '../../data/dataStore.js';
import { authService, authorisedCourses } from '../../iam/accessControl.js';
import { useStore, Drawer, Modal, Switch, fmtAgo, initials, fmtDateTime, LAYERS } from '../components/ui.jsx';
import { navigate, useRoute } from '../router.js';
import { BrandMark } from './BrandMark.jsx';
import { COURSES, USERS } from '../../data/seed.js';

// Sections and their sub-pages. Hovering a section shows its sub-pages; each opens a separate view.
export const NAV = {
  admin: [
    { page: 'pipeline', label: 'Weekly progress', icon: Workflow, uc: 'UC-03', children: [
      { view: 'progress', label: 'Progress by course', hint: 'Where each course is this week' },
      { view: 'combine', label: 'Combine files', hint: 'Join the five checked files' },
      { view: 'publish', label: 'Publish update', hint: 'Send data to lecturers' },
    ] },
    { page: 'library', label: 'Upload data', icon: UploadCloud, uc: 'UC-01', children: [
      { view: 'upload', label: 'New upload', hint: 'Add this week’s exports' },
      { view: 'files', label: 'Uploaded files', hint: 'All files and their status' },
    ] },
    { page: 'validation', label: 'Check data', icon: ShieldCheck, uc: 'UC-02' },
    { page: 'governance', label: 'Settings', icon: SlidersHorizontal, uc: 'Admin', children: [
      { view: 'criteria', label: 'Risk thresholds', hint: 'When a student is flagged' },
      { view: 'model', label: 'Prediction model', hint: 'Quality of the risk model' },
      { view: 'audit', label: 'Activity log', hint: 'Who changed what, and when' },
    ] },
    { page: 'architecture', label: 'Architecture', icon: Layers, uc: 'A2' },
  ],
  lecturer: [
    { page: 'overview', label: 'My course', icon: LayoutDashboard, uc: 'UC-04', children: [
      { view: 'dashboard', label: 'Dashboard', hint: 'All the key charts on one screen' },
      { view: 'week', label: 'This week', hint: 'Who may need support now' },
      { view: 'performance', label: 'Class performance', hint: 'Marks and activity over time' },
      { view: 'students', label: 'Student list', hint: 'Find, filter and sort students' },
    ] },
    { page: 'risk', label: 'Risk check', icon: Activity, uc: 'UC-05', children: [
      { view: 'groups', label: 'Risk groups', hint: 'Students by result' },
      { view: 'spread', label: 'How results are spread', hint: 'The whole class at a glance' },
    ] },
    { page: 'alerts', label: 'Alerts', icon: BellRing, uc: 'UC-06', children: [
      { view: 'alert', label: 'My alert', hint: 'Get told when numbers go up' },
      { view: 'email', label: 'Daily email', hint: 'The student list in your inbox' },
      { view: 'inbox', label: 'Messages', hint: 'Alerts and emails you received' },
    ] },
  ],
};

/** The sub-page currently shown for a section (first child by default). */
export function useView(page) {
  const { params } = useRoute();
  const role = store.state.session?.user.role;
  const item = role && NAV[role].find((n) => n.page === page);
  const kids = item?.children || [];
  return kids.some((c) => c.view === params.view) ? params.view : kids[0]?.view;
}

const THEMES = [
  { key: 'light', label: 'Light', icon: Sun },
  { key: 'dark', label: 'Dark', icon: Moon },
  { key: 'contrast', label: 'High contrast', icon: Contrast },
];

export function AppShell({ children, title, crumbs, actions }) {
  const s = useStore();
  const { page, params } = useRoute();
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
    <div className={`app ${s.blueprint ? 'bp-on' : ''}`}>
      <a href="#main" className="skip-link">Skip to report content</a>
      <nav className="rail" aria-label="Report pages">
        <a className="brand" href={`#/${nav[0].page}`} aria-label="SAGE home">
          <BrandMark className="brand-mark" />
          <div>
            <div className="brand-name">SAGE</div>
            <div className="brand-sub">{user.role === 'admin' ? 'Data management' : 'Student insights'}</div>
          </div>
        </a>
        <div className="nav">
          {nav.map((n) => {
            const active = page === n.page || (page === 'student' && n.page === 'overview');
            const go = (view) => navigate(n.page, { course: params.course, view });
            const current = active && (n.children?.some((c) => c.view === params.view) ? params.view : n.children?.[0].view);
            return (
              <div key={n.page} className={`nav-group ${active ? 'open' : ''}`}>
                <button className="nav-item" aria-current={active ? 'page' : undefined} aria-haspopup={n.children ? 'true' : undefined} onClick={() => go(n.children?.[0].view)}>
                  <n.icon size={18} aria-hidden />
                  <span>{n.label}</span>
                  {s.blueprint && <span className="uc">{n.uc}</span>}
                  {n.children && <ChevronRight size={15} aria-hidden className="nav-caret" />}
                </button>
                {n.children && active && (
                  <div className="nav-sub" role="group" aria-label={`${n.label} pages`}>
                    {n.children.map((c) => (
                      <button key={c.view} className="nav-subitem" aria-current={page === n.page && current === c.view ? 'true' : undefined} onClick={() => go(c.view)}>{c.label}</button>
                    ))}
                  </div>
                )}
                {n.children && !active && (
                  <div className="flyout" role="group" aria-label={`${n.label} pages`}>
                    <div className="flyout-title">{n.label}</div>
                    {n.children.map((c) => (
                      <button key={c.view} className="flyout-item" onClick={() => go(c.view)}>
                        <strong>{c.label}</strong>
                        <span>{c.hint}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="rail-foot">
          <button className="rail-btn wide demo-btn" onClick={() => setDemoOpen(true)}>
            <FlaskConical size={15} aria-hidden /> Demo tools
          </button>
          <div className="persona">
            <div className="avatar" aria-hidden>{initials(user.name)}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="persona-name">{user.name}</div>
              <div className="persona-role">{user.role === 'admin' ? 'Data administrator' : 'Lecturer'}</div>
            </div>
            <button className="rail-btn" onClick={() => store.update((st) => { st.theme = THEMES[(themeIdx + 1) % THEMES.length].key; })} aria-label={`Display: ${THEMES[themeIdx].label}. Change`} title={`Display: ${THEMES[themeIdx].label}`}>
              <ThemeIcon size={15} aria-hidden />
            </button>
            <button className="rail-btn" onClick={() => { authService.signOut(); navigate(''); }} aria-label="Sign out" title="Sign out"><LogOut size={15} aria-hidden /></button>
          </div>
        </div>
      </nav>

      <div className="main">
        <header className="topbar">
          <div style={{ minWidth: 0 }}>
            <h1 className="page-title">{title}</h1>
            {crumbs && <div className="crumbs">{crumbs}</div>}
          </div>
          <div className="topbar-right">
            <span className="status-text hide-sm" title={live ? `Version ${s.liveVersion}, published ${fmtDateTime(live.publishedAt)}` : ''}>
              Data updated {live ? fmtAgo(live.publishedAt) : '—'}
            </span>
            {actions}
            {user.role === 'lecturer' && (
              <button className="icon-btn" onClick={() => setNotifOpen(true)} aria-label={`Notifications, ${unread} unread`}>
                <Bell size={18} aria-hidden />
                {unread > 0 && <span className="badge-dot">{unread}</span>}
              </button>
            )}
          </div>
        </header>
        {(() => {
          // On phones the side menu becomes a bottom bar, so show the sub-pages as tabs at the top.
          const sec = nav.find((n) => n.page === page);
          if (!sec?.children) return null;
          const cur = sec.children.some((c) => c.view === params.view) ? params.view : sec.children[0].view;
          return (
            <div className="subtabs" role="tablist" aria-label={`${sec.label} pages`}>
              {sec.children.map((c) => (
                <button key={c.view} role="tab" aria-selected={cur === c.view} onClick={() => navigate(page, { course: params.course, view: c.view })}>{c.label}</button>
              ))}
            </div>
          );
        })()}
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
        Alerts and emails for your courses.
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
                <button className="btn sm" onClick={() => { onClose(); navigate(n.channel === 'alert' ? 'overview' : 'alerts', { course: n.courseId, ...(n.channel === 'alert' ? { view: 'students', filter: 'atrisk' } : { view: 'inbox', preview: n.id }) }); }}>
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
    ['uploadDrop', 'Upload connection drops', 'Upload data'],
    ['validationInterrupt', 'Check is interrupted', 'Check data'],
    ['consolidationFail', 'Combining files fails', 'Data pipeline'],
    ['refreshFail', 'Publishing fails', 'Previous version stays live'],
    ['modelBelow', 'Model below quality target', 'Results marked Indicative only'],
    ['noRiskResults', 'No risk results this week', 'Lecturer pages show “not available”'],
  ];
  const adminNoPerm = s.session.user.canUpload === false;
  return (
    <Drawer title="Demo scenarios" icon={<FlaskConical size={18} aria-hidden />} onClose={onClose}>
      <div className="banner warn" style={{ marginBottom: 12 }}>
        <AlertTriangle size={18} aria-hidden />
        <div><strong>Prototype controls — not part of SAGE</strong><div className="act">Use these to show alternative flows and error states during the demo or for report screenshots.</div></div>
      </div>
      <div className="eyebrow" style={{ margin: '8px 0' }}>Presentation</div>
      <div className="demo-row">
        <div><div style={{ fontWeight: 600 }}>Blueprint mode</div><div className="tiny muted">Show layer, Power BI feature and requirement IDs on every element (key B)</div></div>
        <Switch checked={s.blueprint} onChange={(v) => store.update((st) => { st.blueprint = v; })} label={<span className="sr-only">Blueprint mode</span>} />
      </div>
      <div className="row" style={{ margin: '10px 0 4px' }}>
        <button className="btn sm" onClick={() => { navigate('architecture'); onClose(); }}><Layers size={14} aria-hidden /> Architecture page</button>
        <button className="btn sm" onClick={() => { onClose(); setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' })), 0); }}><Keyboard size={14} aria-hidden /> Shortcuts</button>
      </div>
      <div className="eyebrow" style={{ margin: '18px 0 8px' }}>Switch persona</div>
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
