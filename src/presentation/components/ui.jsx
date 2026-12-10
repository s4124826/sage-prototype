import { useEffect, useRef, useSyncExternalStore } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Clock, HelpCircle, Info, X, ShieldAlert, Eye, CircleSlash } from 'lucide-react';
import { store } from '../../data/dataStore.js';
import { FileStatus, RiskBand } from '../../data/models.js';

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

export function RiskChip({ band, compact }) {
  const map = {
    [RiskBand.REVIEW]: ['tone-concern', AlertTriangle],
    [RiskBand.MONITOR]: ['tone-watch', Eye],
    [RiskBand.NONE]: ['tone-ok', CheckCircle2],
    [RiskBand.UNAVAILABLE]: ['tone-na', CircleSlash],
  };
  const [tone, Icon] = map[band] || ['tone-na', HelpCircle];
  return (
    <span className={`chip ${tone}`} title={band}>
      <Icon size={14} aria-hidden />
      {compact && band === RiskBand.UNAVAILABLE ? 'Unavailable' : band}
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
  if (now == null || prev == null) return <span className="kpi-delta muted">No comparison</span>;
  const diff = pct ? (now - prev) * 100 : now - prev;
  if (Math.abs(diff) < 0.05) return <span className="kpi-delta muted">No change vs last week</span>;
  const up = diff > 0;
  const good = up === goodWhenUp;
  return (
    <span className="kpi-delta" style={{ color: good ? 'var(--good-text)' : 'var(--concern-text)' }}>
      {up ? '▲' : '▼'} {Math.abs(diff).toFixed(digits)}{pct ? ' pts' : unit} vs last week
    </span>
  );
}
