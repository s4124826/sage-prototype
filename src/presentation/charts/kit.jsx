// Shared dashboard building blocks: stat tiles, chart cards and simple single-axis charts.
// Rules: one y-axis per chart, thin marks, 2px surface gaps, legends for 2+ series, hover tooltips.
import {
  ResponsiveContainer, BarChart, Bar, LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, Cell, LabelList,
  PieChart, Pie, ReferenceLine,
} from 'recharts';
import { Bp, Sparkline } from '../components/ui.jsx';

export const pct = (v) => (v == null || Number.isNaN(v) ? '—' : `${Math.round(v * 100)}%`);
export const tip = (c) => ({ background: c.surface, border: `1px solid ${c.line}`, borderRadius: 10, fontSize: 12, color: c.ink, boxShadow: '0 6px 20px rgba(15,23,42,.08)' });
export const axis = (c) => ({ tick: { fontSize: 11.5, fill: c.muted }, tickLine: false, axisLine: { stroke: c.line } });

export function Ring({ value, color, size = 64, label, text }) {
  const r = (size - 8) / 2;
  const len = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value ?? 0));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} style={{ flex: 'none' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="7" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${len * v} ${len}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--ink)">{text ?? pct(value)}</text>
    </svg>
  );
}

/** KPI tile: value, change, optional ring and sparkline. */
export function StatTile({ icon: Icon, label, value, unit, ring, ringColor, ringLabel, ringCaption, ringText, spark, sparkColor, sparkLabel = 'By week', delta, deltaGood, note }) {
  return (
    <div className="card dash-tile">
      <span className="dash-tile-label">{Icon && <Icon size={15} aria-hidden />} {label}</span>
      <div className="dash-tile-body">
        <div style={{ minWidth: 0 }}>
          <div className="dash-tile-value">{value}{unit && <span className="unit">{unit}</span>}</div>
          {delta && <div className={`dash-delta ${deltaGood == null ? '' : deltaGood ? 'good' : 'bad'}`}>{delta}</div>}
          {note && <div className="dash-delta">{note}</div>}
        </div>
        {ring !== undefined && <div className="ring-box"><Ring value={ring} color={ringColor} label={ringLabel || label} text={ringText} /><span>{ringCaption}</span></div>}
      </div>
      {spark && (
        <div className="dash-spark">
          <span className="tiny muted">{sparkLabel}</span>
          <Sparkline values={spark} width={220} height={36} color={sparkColor} label={`${label} ${sparkLabel.toLowerCase()}`} />
        </div>
      )}
    </div>
  );
}

export function StatRow({ children, bp }) {
  return <Bp layer="presentation" tech={bp?.[0] || 'Card visuals (DAX measures)'} trace={bp?.[1] || ''} className="grid g-4">{children}</Bp>;
}

export function ChartCard({ title, sub, children, foot, className = '', bp, action }) {
  return (
    <Bp layer={bp?.[2] || 'presentation'} tech={bp?.[0] || 'Power BI visual'} trace={bp?.[1] || ''} className={`card dash-card ${className}`}>
      <div className="dash-card-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3>{title}</h3>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      <div className="dash-card-body">{children}</div>
      {foot && <div className="dash-foot">{foot}</div>}
    </Bp>
  );
}

export function LegendRow({ items }) {
  return (
    <div className="dash-legend">
      {items.map((i) => <span key={i.label}><i style={{ background: i.color, borderRadius: i.round ? '50%' : 3 }} />{i.label}</span>)}
    </div>
  );
}

/** Column or bar chart, single axis. bars: [{ key, label, color }]. */
export function SimpleBars({ c, data, x = 'name', bars, stacked, horizontal, height = 220, total, yMax, valueFmt, colorBy, yWidth = 92, refY, refLabel }) {
  const last = bars.length - 1;
  const radius = horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0];
  return (
    <>
      <ResponsiveContainer width="100%" height={height}>
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 20, right: horizontal ? 48 : 8, left: horizontal ? 4 : -18, bottom: 0 }} barCategoryGap="28%" barGap={2}>
          <CartesianGrid vertical={!!horizontal} horizontal={!horizontal} stroke={c.grid} />
          {horizontal ? <XAxis type="number" allowDecimals={false} domain={[0, yMax || 'auto']} {...axis(c)} /> : <XAxis dataKey={x} {...axis(c)} interval={0} />}
          {horizontal ? <YAxis type="category" dataKey={x} width={yWidth} {...axis(c)} axisLine={false} /> : <YAxis allowDecimals={false} domain={[0, yMax || 'auto']} {...axis(c)} axisLine={false} />}
          <Tooltip contentStyle={tip(c)} cursor={{ fill: c.line, fillOpacity: 0.4 }} formatter={(v, n) => [valueFmt ? valueFmt(v) : v, n]} />
          {refY != null && <ReferenceLine y={refY} stroke={c.ink} strokeDasharray="4 3" label={{ value: refLabel, position: 'insideTopRight', fontSize: 11, fill: c.ink }} />}
          {bars.map((b, i) => (
            <Bar key={b.key} dataKey={b.key} name={b.label} stackId={stacked ? 's' : undefined} fill={b.color} stroke={c.surface} strokeWidth={stacked ? 2 : 0}
              radius={!stacked || i === last ? radius : 0} isAnimationActive={false}>
              {colorBy && data.map((d, j) => <Cell key={j} fill={colorBy(d) || b.color} />)}
              {(!stacked || i === last) && (
                <LabelList dataKey={stacked && total ? total : b.key} position={horizontal ? 'right' : 'top'} fontSize={11} fill={c.ink}
                  formatter={(v) => (v == null || v === 0 ? '' : valueFmt ? valueFmt(v) : v)} />
              )}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
      {bars.length > 1 && <LegendRow items={bars.map((b) => ({ label: b.label, color: b.color }))} />}
    </>
  );
}

/** Line or area chart, single axis. lines: [{ key, label, color }]. */
export function SimpleLine({ c, data, x = 'name', lines, height = 220, area, domain, refY, refLabel, valueFmt }) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <>
      <ResponsiveContainer width="100%" height={height}>
        <Chart data={data} margin={{ top: 16, right: 14, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey={x} {...axis(c)} />
          <YAxis domain={domain || [0, 'auto']} allowDecimals={false} {...axis(c)} axisLine={false} tickFormatter={valueFmt} />
          <Tooltip contentStyle={tip(c)} formatter={(v, n) => [valueFmt ? valueFmt(v) : v, n]} />
          {refY != null && <ReferenceLine y={refY} stroke={c.ink} strokeDasharray="4 3" label={{ value: refLabel, position: 'insideTopRight', fontSize: 11, fill: c.ink }} />}
          {lines.map((l) => area
            ? <Area key={l.key} dataKey={l.key} name={l.label} stroke={l.color} fill={l.color} fillOpacity={0.14} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: c.surface }} connectNulls isAnimationActive={false} />
            : <Line key={l.key} dataKey={l.key} name={l.label} stroke={l.color} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: c.surface }} connectNulls isAnimationActive={false} />)}
        </Chart>
      </ResponsiveContainer>
      {lines.length > 1 && <LegendRow items={lines.map((l) => ({ label: l.label, color: l.color }))} />}
    </>
  );
}

/** Donut with a centre figure and a value list. data: [{ name, value, color }]. */
export function SimpleDonut({ c, data, center, centerSub, size = 160 }) {
  const total = data.reduce((a, d) => a + d.value, 0) || 1;
  return (
    <div className="donut-wrap">
      <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data.filter((d) => d.value > 0)} dataKey="value" innerRadius={size * 0.33} outerRadius={size * 0.47} paddingAngle={2} stroke={c.surface} strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false}>
              {data.filter((d) => d.value > 0).map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip contentStyle={tip(c)} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center"><strong>{center}</strong><span>{centerSub}</span></div>
      </div>
      <ul className="donut-list">
        {data.map((d) => <li key={d.name}><i style={{ background: d.color }} /><span>{d.name}</span><strong>{d.value}</strong><em>{pct(d.value / total)}</em></li>)}
      </ul>
    </div>
  );
}

/** Semicircle gauge with a target tick. */
export function Gauge({ c, value, target, color, caption, size = 220 }) {
  const W = size; const R = size * 0.42; const cx = W / 2; const cy = R + 20; const H = cy + 18;
  const ang = (v) => Math.PI * (1 - v);
  const pt = (v, r) => [cx + r * Math.cos(ang(v)), cy - r * Math.sin(ang(v))];
  const arc = (a, b) => { const [x1, y1] = pt(a, R); const [x2, y2] = pt(b, R); return `M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}`; };
  const [nx, ny] = pt(value, R - 16);
  const [t1x, t1y] = pt(target, R - 12); const [t2x, t2y] = pt(target, R + 12);
  return (
    <div style={{ textAlign: 'center' }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${caption}: ${pct(value)}, target ${pct(target)}`}>
        <title>{`${pct(value)} · target ${pct(target)}`}</title>
        <path d={arc(0, 1)} stroke="var(--line)" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d={arc(0, Math.max(0.001, value))} stroke={color} strokeWidth="14" fill="none" strokeLinecap="round" />
        <line x1={t1x} y1={t1y} x2={t2x} y2={t2y} stroke={c.ink} strokeWidth="2" />
        <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={c.ink} strokeWidth="3" strokeLinecap="round" />
        <circle cx={cx} cy={cy} r="6" fill={c.ink} />
        <text x={pt(0, R)[0]} y={cy + 16} fontSize="11" fill={c.muted} textAnchor="middle">0%</text>
        <text x={pt(1, R)[0]} y={cy + 16} fontSize="11" fill={c.muted} textAnchor="middle">100%</text>
        <text x={t2x} y={t2y - 6} fontSize="11" fill={c.ink} textAnchor="middle">target {pct(target)}</text>
      </svg>
      <div className="dash-tile-value" style={{ marginTop: 2 }}>{pct(value)}</div>
      <div className="small muted">{caption}</div>
    </div>
  );
}
