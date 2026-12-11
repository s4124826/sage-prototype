import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock, HelpCircle, Info, X, ShieldAlert, Eye, CircleSlash } from 'lucide-react';
import { store } from '../../data/dataStore.js';
import { FileStatus, RiskBand, RESULT_UNAVAILABLE } from '../../data/models.js';

/** Subscribe a view to the Data layer. */
export function useStore() {
  useSyncExternalStore(store.subscribe, store.getSnapshot);
  return store.state;
}

// ---------- formatting ----------
export const fmtPct = (v, d = 0) => (v == null ? '—' : `${(v * 100).toFixed(d)}%`);
export const fmtNum = (v, d = 0) => (v == null ? '—' : Number(v).toFixed(d));
export function fmtAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return `${d} day${d > 1 ? 's' : ''} ago`;
}
export const fmtDateTime = (ts) => new Date(ts).toLocaleString('en-AU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
/** Risk score (0–1) shown as a plain percentage for non-technical readers. */
export const fmtRisk = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
export const firstName = (name) => name.replace(/^Dr\.\s*/, 'Dr. ').split(' ').slice(0, name.startsWith('Dr.') ? 2 : 1).join(' ');
/** Plain words for a change in online activity since the first weeks. */
export function activityWords(t) {
  if (t == null) return { text: 'Not enough data', tone: 'muted' };
  if (t <= -0.3) return { text: '↓ Much less active', tone: 'concern' };
  if (t <= -0.1) return { text: '↓ Less active', tone: 'watch' };
  if (t >= 0.1) return { text: '↑ More active', tone: 'good' };
  return { text: 'About the same', tone: 'muted' };
}
export const initials = (name) => name.replace(/^Dr\.\s*/, '').split(' ').filter(Boolean).slice(-2).map((p) => p[0]).join('').toUpperCase();

// ---------- Blueprint wrapper ----------
const LAYER_META = {
  ingestion: { label: 'Ingestion', color: 'var(--l-ingestion)' },
  processing: { label: 'Processing', color: 'var(--l-processing)' },
  data: { label: 'Data', color: 'var(--l-data)' },
  presentation: { label: 'Presentation', color: 'var(--l-presentation)' },
  iam: { label: 'Identity & access', color: 'var(--l-iam)' },
  external: { label: 'External (outside SAGE)', color: 'var(--l-external)' },
};
export const LAYERS = LAYER_META;

/**
 * Blueprint annotation. When Blueprint mode is on, the element shows which architectural layer it
 * belongs to, the Power BI / SharePoint feature that implements it, and the requirements it traces to.
 */
export function Bp({ layer, tech, trace, note, children, className = '', style, as: Tag = 'div', ...rest }) {
  const { blueprint } = useStore();
  const meta = LAYER_META[layer];
  return (
    <Tag className={`bp ${className}`} style={{ ...style, '--bp-color': meta.color }} {...rest}>
      {blueprint && (
        <>
          <span className="bp-tag" tabIndex={0} aria-label={`Blueprint: ${meta.label} layer, ${tech}`}>
            {meta.label} · {tech}
          </span>
          <dl className="bp-tip" role="tooltip">
            <dt>Layer</dt><dd>{meta.label}</dd>
            <dt>Built with</dt><dd>{tech}</dd>
            {trace && (<><dt>Traces to</dt><dd>{trace}</dd></>)}
            {note && (<><dt>Design note</dt><dd>{note}</dd></>)}
          </dl>
        </>
      )}
      {children}
    </Tag>
  );
}

// ---------- status chips (icon + text, never colour alone: NFR-12) ----------
export function FileStatusChip({ status }) {
  const map = {
    [FileStatus.PASSED]: ['tone-good', CheckCircle2],
    [FileStatus.PENDING]: ['tone-watch', Clock],
    [FileStatus.REQUIRES_CORRECTION]: ['tone-concern', XCircle],
  };
  const [tone, Icon] = map[status] || ['tone-na', HelpCircle];
  return <span className={`chip ${tone}`}><Icon size={14} aria-hidden />{status}</span>;
}

/** Shows a risk band, or "Assessment unavailable" when band is null (AF-05.3: that is a status, not a band). */
export function RiskChip({ band, compact }) {
  if (band == null) {
    return (
      <span className="chip tone-na" title={RESULT_UNAVAILABLE}>
        <CircleSlash size={14} aria-hidden />
        {compact ? 'Unavailable' : RESULT_UNAVAILABLE}
      </span>
    );
  }
  const map = {
    [RiskBand.REVIEW]: ['tone-concern', AlertTriangle],
    [RiskBand.MONITOR]: ['tone-watch', Eye],
    [RiskBand.NONE]: ['tone-plain', CheckCircle2],
  };
  const [tone, Icon] = map[band] || ['tone-na', HelpCircle];
  return (
    <span className={`chip ${tone}`} title={band}>
      <Icon size={14} aria-hidden />
      {band}
    </span>
  );
}

export function Banner({ kind = 'info', title, children, action }) {
  const Icon = { info: Info, warn: AlertTriangle, error: ShieldAlert, success: CheckCircle2 }[kind];
  return (
    <div className={`banner ${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon size={18} aria-hidden />
      <div style={{ flex: 1 }}>
        {title && <strong>{title}</strong>}
        <div className="act">{children}</div>
      </div>
      {action}
    </div>
  );
}

/** Short "how to use this page" guide. Dismissed once, remembered in this browser. */
export function HowTo({ id, title = 'How to use this page', steps }) {
  const key = `sage-howto-${id}`;
  const [open, setOpen] = useState(() => localStorage.getItem(key) !== 'hidden');
  if (!open) {
    return <button className="btn sm ghost howto-reopen" onClick={() => { localStorage.removeItem(key); setOpen(true); }}><HelpCircle size={15} aria-hidden /> How to use this page</button>;
  }
  return (
    <div className="howto" role="note" aria-label={title}>
      <div className="howto-head"><HelpCircle size={18} aria-hidden /><strong>{title}</strong></div>
      <ol>{steps.map((st, i) => <li key={i}>{st}</li>)}</ol>
      <button className="btn sm" onClick={() => { localStorage.setItem(key, 'hidden'); setOpen(false); }}>Got it</button>
    </div>
  );
}

/** Page through a list a few rows at a time. Returns the rows for the current page plus a pager. */
export function usePaged(items, pageSize = 5, resetKey = '') {
  const [page, setPage] = useState(1);
  const [lastKey, setLastKey] = useState(resetKey);
  if (lastKey !== resetKey) { setLastKey(resetKey); setPage(1); }
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  return { rows: items.slice(start, start + pageSize), page: current, pages, setPage, from: items.length ? start + 1 : 0, to: Math.min(start + pageSize, items.length), total: items.length };
}

export function Pager({ paged, label = 'students' }) {
  const { page, pages, setPage, from, to, total } = paged;
  if (total === 0) return null;
  const nums = pages <= 7 ? Array.from({ length: pages }, (_, i) => i + 1)
    : [1, ...(page > 3 ? ['…'] : []), ...[page - 1, page, page + 1].filter((n) => n > 1 && n < pages), ...(page < pages - 2 ? ['…'] : []), pages];
  return (
    <nav className="pager" aria-label="Pages">
      <span className="muted">{from}–{to} of {total} {label}</span>
      <span className="spacer" />
      <button className="btn sm" onClick={() => setPage(page - 1)} disabled={page === 1}>‹ Previous</button>
      {nums.map((n, i) => n === '…'
        ? <span key={`e${i}`} className="muted" aria-hidden>…</span>
        : <button key={n} className="pager-num" aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`} onClick={() => setPage(n)}>{n}</button>)}
      <button className="btn sm" onClick={() => setPage(page + 1)} disabled={page === pages}>Next ›</button>
    </nav>
  );
}

export function Empty({ icon: Icon = Info, title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-ico"><Icon size={26} aria-hidden /></div>
      <h4>{title}</h4>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className="switch" style={disabled ? { opacity: 0.5 } : null}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />
      <span className="track" aria-hidden />
      <span>{label}</span>
    </label>
  );
}

function useEscape(onClose) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
}

function useFocusFirst(ref) {
  useEffect(() => {
    const el = ref.current?.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    el?.focus();
  }, [ref]);
}

export function Drawer({ title, icon, onClose, children, label }) {
  const ref = useRef(null);
  useEscape(onClose);
  useFocusFirst(ref);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={label || title} ref={ref}>
        <div className="drawer-head">
          {icon}
          <h2 className="card-title" style={{ fontSize: 16 }}>{title}</h2>
          <span className="spacer" />
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </>
  );
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEscape(onClose);
  useFocusFirst(ref);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="row" style={{ marginBottom: 12 }}>
          <h2 className="card-title" style={{ fontSize: 17 }}>{title}</h2>
          <span className="spacer" />
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </>
  );
}

export function Sparkline({ values, width = 90, height = 26, threshold, color = 'var(--primary)', label }) {
  const pts = values.map((v, i) => ({ v, i })).filter((p) => p.v != null);
  if (pts.length < 2) return <span className="tiny muted">—</span>;
  const max = Math.max(...pts.map((p) => p.v), threshold ?? 0, 1) * 1.15;
  const min = 0;
  const x = (i) => (i / (values.length - 1)) * (width - 4) + 2;
  const y = (v) => height - 3 - ((v - min) / (max - min)) * (height - 6);
  const d = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} role="img" aria-label={label || `Trend: ${pts.map((p) => p.v).join(', ')}`}>
      {threshold != null && <line x1="0" x2={width} y1={y(threshold)} y2={y(threshold)} stroke="var(--concern)" strokeDasharray="3 3" strokeWidth="1.2" />}
      {values.map((v, i) => v == null && <rect key={i} x={x(i) - 3} y="0" width="6" height={height} fill="var(--na-soft)" />)}
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.i)} cy={y(last.v)} r="2.8" fill={color} />
    </svg>
  );
}

export function Delta({ now, prev, unit = '', goodWhenUp = true, pct = false, digits = 1 }) {
  if (now == null || prev == null) return <span className="kpi-delta muted">No earlier week to compare</span>;
  const diff = pct ? (now - prev) * 100 : now - prev;
  if (Math.abs(diff) < 0.05) return <span className="kpi-delta muted">Same as last week</span>;
  const up = diff > 0;
  const good = up === goodWhenUp;
  return (
    <span className="kpi-delta" style={{ color: good ? 'var(--good-text)' : 'var(--concern-text)' }}>
      {up ? '↑ Up' : '↓ Down'} {Math.abs(diff).toFixed(digits)}{pct ? '%' : unit} from last week
    </span>
  );
}
