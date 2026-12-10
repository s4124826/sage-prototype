import { useMemo } from 'react';
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Cell, LabelList,
} from 'recharts';
import { useStore } from '../components/ui.jsx';

/** Resolve theme tokens to concrete colours for SVG charts. */
export function useColors() {
  const { theme } = useStore();
  return useMemo(() => {
    // Apply the theme before reading tokens: effects that set it run after this render.
    document.documentElement.dataset.theme = theme;
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    return {
      primary: v('--primary'), ink: v('--ink'), muted: v('--muted'), line: v('--line'), grid: v('--line'), surface: v('--surface'),
      concern: v('--concern'), watch: v('--watch'), ok: v('--ok'), good: v('--good'), na: v('--na'), gold: v('--gold'),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}

const tooltipStyle = (c) => ({ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 10, fontSize: 12, color: c.ink });

// Called as a function: Recharts keeps raw <defs> children but drops custom components.
function hatchDefs(id, color) {
  return (
    <defs>
      <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="8" height="8" fill={color} fillOpacity="0.08" />
        <line x1="0" y1="0" x2="0" y2="8" stroke={color} strokeWidth="2.5" strokeOpacity="0.6" />
      </pattern>
    </defs>
  );
}

export const INDICATORS = {
  mark: { label: 'Average mark', key: 'mark', unit: '', kind: 'line', domain: [0, 100], help: 'Average mark for work due each week (out of 100)' },
  submission: { label: 'Work handed in', key: 'submission', unit: '%', kind: 'bar', domain: [0, 100], help: 'Share of work due each week that was handed in' },
  lms: { label: 'Online activity', key: 'lms', unit: '', kind: 'bar', domain: [0, 'auto'], help: 'Average actions per student in the learning system (LMS) each week' },
  atRisk: { label: 'Students needing support', key: 'atRisk', unit: '', kind: 'line', domain: [0, 'auto'], help: 'How many students were flagged each week' },
};

/** Class trend for the selected indicator. Missing weeks are hatched and labelled, never drawn as zero. */
export function TrendChart({ data, indicator }) {
  const c = useColors();
  const ind = INDICATORS[indicator];
  const values = data.map((d) => d[ind.key]).filter((v) => v != null);
  const yMax = ind.domain[1] === 'auto' ? Math.max(4, Math.ceil((Math.max(...values, 1) * 1.2) / 4) * 4) : ind.domain[1];
  const ticks = [0, yMax / 4, yMax / 2, (3 * yMax) / 4, yMax];
  const rows = data.map((d) => ({ ...d, gap: d[ind.key] == null && (ind.key === 'lms' ? d.lmsMissing : false) ? yMax : null }));
  const describe = rows.map((r) => `${r.label}: ${r[ind.key] == null ? (r.gap ? 'data unavailable' : 'no data') : `${r[ind.key]}${ind.unit}`}`).join('; ');
  return (
    <div role="img" aria-label={`${ind.label} by week. ${describe}`}>
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={rows} margin={{ top: 18, right: 8, bottom: 0, left: -18 }}>
          {hatchDefs("hatch-trend", c.na)}
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: c.line }} tick={{ fill: c.muted, fontSize: 12 }} />
          <YAxis domain={[0, yMax]} ticks={ticks} tickLine={false} axisLine={false} tick={{ fill: c.muted, fontSize: 12 }} />
          <Tooltip contentStyle={tooltipStyle(c)} cursor={{ fill: c.line, opacity: 0.4 }} formatter={(v, n) => (n === 'gap' ? ['Data unavailable', 'LMS'] : [`${v}${ind.unit}`, ind.label])} />
          <Bar dataKey="gap" fill="url(#hatch-trend)" isAnimationActive={false} barSize={44}>
            <LabelList dataKey="gap" position="insideTop" content={({ x, y, width, value }) => (value ? <text x={x + width / 2} y={y + 110} textAnchor="middle" fontSize="11" fontWeight="600" fill={c.ink}>No data</text> : null)} />
          </Bar>
          {ind.kind === 'bar' ? (
            <Bar dataKey={ind.key} fill={c.primary} radius={[6, 6, 0, 0]} barSize={30}>
              <LabelList dataKey={ind.key} position="top" fontSize={11} fill={c.muted} formatter={(v) => (v == null ? '' : Math.round(v))} />
            </Bar>
          ) : (
            <Line dataKey={ind.key} stroke={indicator === 'atRisk' ? c.concern : c.primary} strokeWidth={2.5} dot={{ r: 4, strokeWidth: 2, fill: c.surface }} connectNulls type="monotone">
              <LabelList dataKey={ind.key} position="top" fontSize={11} fill={c.muted} formatter={(v) => (v == null ? '' : Math.round(v))} />
            </Line>
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Student signal timeline: LMS bars + marks line on one weekly axis, with missed submissions marked. */
export function SignalTimeline({ data, classLms }) {
  const c = useColors();
  const maxLms = Math.max(...data.map((d) => d.lms ?? 0), ...classLms.filter(Boolean), 10);
  const rows = data.map((d, i) => ({ ...d, classLms: classLms[i], gap: d.lms == null ? Math.ceil(maxLms * 1.15) : null }));
  const desc = rows.map((r) => `Week ${r.week}: LMS ${r.lms ?? 'unavailable'}${r.mark != null ? `, mark ${r.mark}` : ''}${r.missed ? `, ${r.missed} missed` : ''}`).join('; ');
  return (
    <div role="img" aria-label={`Signal timeline. ${desc}`}>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={rows} margin={{ top: 20, right: 0, bottom: 0, left: -14 }}>
          {hatchDefs("hatch-tl", c.na)}
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: c.line }} tick={{ fill: c.muted, fontSize: 12 }} />
          <YAxis yAxisId="lms" domain={[0, Math.ceil(maxLms * 1.15)]} tickLine={false} axisLine={false} tick={{ fill: c.muted, fontSize: 11 }} />
          <YAxis yAxisId="mark" orientation="right" domain={[0, 100]} tickLine={false} axisLine={false} tick={{ fill: c.muted, fontSize: 11 }} />
          <Tooltip contentStyle={tooltipStyle(c)} formatter={(v, n) => {
            const names = { lms: 'LMS actions', classLms: 'Class median LMS', mark: 'Mark', gap: 'LMS' };
            return [n === 'gap' ? 'Data unavailable' : v, names[n] || n];
          }} />
          <Bar yAxisId="lms" dataKey="gap" fill="url(#hatch-tl)" isAnimationActive={false} barSize={40} />
          <Bar yAxisId="lms" dataKey="lms" barSize={26} radius={[6, 6, 0, 0]}>
            {rows.map((r, i) => <Cell key={i} fill={r.missed ? c.concern : c.primary} fillOpacity={r.missed ? 0.85 : 0.75} />)}
          </Bar>
          <Line yAxisId="lms" dataKey="classLms" stroke={c.muted} strokeDasharray="4 4" dot={false} strokeWidth={1.5} connectNulls />
          <Line yAxisId="mark" dataKey="mark" stroke={c.gold} strokeWidth={3} dot={{ r: 5, fill: c.surface, strokeWidth: 2.5 }} connectNulls />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Distribution of risk scores with the agreed thresholds drawn as reference lines. */
export function RiskHistogram({ scores, review, monitor }) {
  const c = useColors();
  const bins = Array.from({ length: 10 }, (_, i) => ({ from: i / 10, label: `${i * 10}%`, n: 0 }));
  scores.forEach((s) => { bins[Math.min(9, Math.floor(s * 10))].n++; });
  const fill = (b) => (b.from + 0.05 >= review ? c.concern : b.from + 0.05 >= monitor ? c.watch : c.na);
  return (
    <div role="img" aria-label={`Risk score distribution: ${bins.map((b) => `${b.label} to ${Math.round((b.from + 0.1) * 100)}%: ${b.n} students`).join(', ')}`}>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={bins} margin={{ top: 18, right: 8, bottom: 0, left: -22 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: c.line }} tick={{ fill: c.muted, fontSize: 11 }} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: c.muted, fontSize: 11 }} />
          <Tooltip contentStyle={tooltipStyle(c)} formatter={(v) => [`${v} students`, 'Count']} labelFormatter={(l) => `${l} to ${parseInt(l, 10) + 10}%`} />
          <ReferenceLine x={`${Math.round(monitor * 10) * 10}%`} stroke={c.watch} strokeDasharray="4 3" label={{ value: `Monitor ${Math.round(monitor * 100)}%`, position: 'top', fontSize: 10.5, fill: c.muted }} />
          <ReferenceLine x={`${Math.round(review * 10) * 10}%`} stroke={c.concern} strokeDasharray="4 3" label={{ value: `Review ${Math.round(review * 100)}%`, position: 'top', fontSize: 10.5, fill: c.muted }} />
          <Bar dataKey="n" radius={[5, 5, 0, 0]}>
            {bins.map((b, i) => <Cell key={i} fill={fill(b)} />)}
            <LabelList dataKey="n" position="top" fontSize={11} fill={c.muted} formatter={(v) => (v ? v : '')} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
