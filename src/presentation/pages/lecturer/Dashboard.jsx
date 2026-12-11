import { useState } from 'react';
// One-screen course dashboard (UC-04 with UC-05 results): every chart a lecturer needs to judge the class at a glance.
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, LabelList, PieChart, Pie,
  ScatterChart, Scatter, ZAxis, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Legend,
} from 'recharts';
import { Users, FileCheck2, GraduationCap, MousePointerClick, ArrowRight } from 'lucide-react';
import { Bp, RiskChip, Sparkline, useStore } from '../../components/ui.jsx';
import { pct, tip, axis, StatTile, ChartCard, LegendRow, Gauge } from '../../charts/kit.jsx';
import { useColors } from '../../charts/charts.jsx';
import { courseKpis, courseStudents, weeklyTrend, liveWeek, modelStatus, riskScoreOf } from '../../../data/measures.js';
import { STUDENTS, ASSESSMENTS, COURSES } from '../../../data/seed.js';
import { RiskBand, RESULT_UNAVAILABLE } from '../../../data/models.js';
import { store } from '../../../data/dataStore.js';
import { navigate } from '../../router.js';

const avg = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

/** Band colours: status colours carry state, always shown with a label or legend. */
export function bandColors(c) {
  return { [RiskBand.REVIEW]: c.concern, [RiskBand.MONITOR]: c.watch, [RiskBand.NONE]: c.ok };
}

/* ---------- Charts ---------- */

export function BandsByWeek({ courseId, c }) {
  const week = liveWeek(courseId);
  const crit = store.state.criteria;
  const data = [];
  for (let w = 2; w <= week; w++) {
    const row = { label: `Wk ${w}`, [RiskBand.REVIEW]: 0, [RiskBand.MONITOR]: 0 };
    STUDENTS[courseId].forEach((s) => { const b = crit.classify(riskScoreOf(s, w)); if (b in row) row[b] += 1; });
    row.total = row[RiskBand.REVIEW] + row[RiskBand.MONITOR];
    data.push(row);
  }
  const max = Math.max(4, ...data.map((d) => d.total));
  return (
    <>
      <ResponsiveContainer width="100%" height={230}>
        <BarChart data={data} margin={{ top: 20, right: 8, left: -22, bottom: 0 }} barCategoryGap="32%">
          <CartesianGrid vertical={false} stroke={c.grid} />
          <XAxis dataKey="label" {...axis(c)} />
          <YAxis allowDecimals={false} domain={[0, max + 1]} {...axis(c)} axisLine={false} />
          <Tooltip contentStyle={tip(c)} cursor={{ fill: c.line, fillOpacity: 0.4 }} formatter={(v, n) => [`${v} students`, n]} />
          <Bar dataKey={RiskBand.REVIEW} stackId="a" fill={c.concern} stroke={c.surface} strokeWidth={2} isAnimationActive={false} />
          <Bar dataKey={RiskBand.MONITOR} stackId="a" fill={c.watch} stroke={c.surface} strokeWidth={2} radius={[4, 4, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="total" position="top" fontSize={11.5} fontWeight={600} fill={c.ink} formatter={(v) => `${v} flagged`} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <LegendRow items={[{ label: RiskBand.REVIEW, color: c.concern }, { label: RiskBand.MONITOR, color: c.watch }]} />
    </>
  );
}

/** Three bands only; percentages are of students who have a result. Students without one are listed apart (AF-05.3). */
export function BandDonut({ rows, c }) {
  const colors = bandColors(c);
  const scored = rows.filter((r) => r.band != null);
  const unavailable = rows.length - scored.length;
  const data = [RiskBand.REVIEW, RiskBand.MONITOR, RiskBand.NONE].map((b) => ({ name: b, value: scored.filter((r) => r.band === b).length }));
  const flagged = data[0].value + data[1].value;
  return (
    <div className="donut-wrap">
      <div style={{ position: 'relative', width: 170, height: 170, flex: 'none' }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={56} outerRadius={80} paddingAngle={2} stroke={c.surface} strokeWidth={2} startAngle={90} endAngle={-270} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.name} fill={colors[d.name]} />)}
            </Pie>
            <Tooltip contentStyle={tip(c)} formatter={(v, n) => [`${v} students`, n]} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center"><strong>{flagged}</strong><span>flagged</span></div>
      </div>
      <div style={{ flex: 1 }}>
        <ul className="donut-list">
          {data.map((d) => (
            <li key={d.name}><i style={{ background: colors[d.name] }} /><span>{d.name}</span><strong>{d.value}</strong><em>{scored.length ? pct(d.value / scored.length) : '—'}</em></li>
          ))}
        </ul>
        {unavailable > 0 && (
          <p className="tiny muted" style={{ margin: '8px 0 0' }}>
            + {unavailable} {RESULT_UNAVAILABLE.toLowerCase()} (no risk group, not in %)
          </p>
        )}
      </div>
    </div>
  );
}

const GRADES = [
  { key: 'Fail', label: 'Fail', sub: '< 50', min: 0, max: 50 },
  { key: 'Pass', label: 'Pass', sub: '50–59', min: 50, max: 60 },
  { key: 'Credit', label: 'Credit', sub: '60–69', min: 60, max: 70 },
  { key: 'Distinction', label: 'Distinction', sub: '70–79', min: 70, max: 80 },
  { key: 'HD', label: 'High Distinction', sub: '80+', min: 80, max: 101 },
];

export function GradeBands({ rows, c }) {
  const data = GRADES.map((g) => ({ name: g.key, full: `${g.label} (${g.sub})`, n: rows.filter((r) => r.avgMark != null && r.avgMark >= g.min && r.avgMark < g.max).length }));
  return (
    <ResponsiveContainer width="100%" height={210}>
      <BarChart data={data} margin={{ top: 18, right: 4, left: -22, bottom: 0 }} barCategoryGap="22%">
        <CartesianGrid vertical={false} stroke={c.grid} />
        <XAxis dataKey="name" {...axis(c)} />
        <YAxis allowDecimals={false} {...axis(c)} axisLine={false} />
        <Tooltip contentStyle={tip(c)} cursor={{ fill: c.line, fillOpacity: 0.4 }} formatter={(v) => [`${v} students`, 'Count']} labelFormatter={(l) => data.find((d) => d.name === l)?.full} />
        <Bar dataKey="n" radius={[4, 4, 0, 0]} isAnimationActive={false}>
          {data.map((d) => <Cell key={d.name} fill={d.name === 'Fail' ? c.concern : c.ok} />)}
          <LabelList dataKey="n" position="top" fontSize={11} fill={c.ink} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SubmissionsByAssessment({ courseId, c }) {
  const week = liveWeek(courseId);
  const data = ASSESSMENTS.filter((a) => a.week <= week).map((a) => {
    const all = STUDENTS[courseId].map((s) => s.assessments.find((x) => x.id === a.id)).filter((x) => x && x.status !== 'Not enrolled yet');
    return { name: a.name, 'On time': all.filter((x) => x.status === 'Submitted').length, Late: all.filter((x) => x.status === 'Late').length, Missing: all.filter((x) => x.status === 'Missing').length };
  });
  return (
    <>
      <ResponsiveContainer width="100%" height={186}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 64, left: 8, bottom: 0 }} barCategoryGap="26%">
          <CartesianGrid horizontal={false} stroke={c.grid} />
          <XAxis type="number" allowDecimals={false} {...axis(c)} />
          <YAxis type="category" dataKey="name" width={92} {...axis(c)} axisLine={false} />
          <Tooltip contentStyle={tip(c)} cursor={{ fill: c.line, fillOpacity: 0.4 }} />
          <Bar dataKey="On time" stackId="s" fill={c.ok} stroke={c.surface} strokeWidth={2} isAnimationActive={false} />
          <Bar dataKey="Late" stackId="s" fill={c.watch} stroke={c.surface} strokeWidth={2} isAnimationActive={false} />
          <Bar dataKey="Missing" stackId="s" fill={c.concern} stroke={c.surface} strokeWidth={2} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="Missing" position="right" fontSize={11} fill={c.ink} formatter={(v) => (v ? `${v} missing` : '')} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <LegendRow items={[{ label: 'On time', color: c.ok }, { label: 'Late', color: c.watch }, { label: 'Missing', color: c.concern }]} />
    </>
  );
}

/**
 * Butterfly chart: one row per risk group. Left = average online actions per week, right = average mark.
 * Two measures on two separate (mirrored) scales sharing the row labels, so no dual axis on one plot.
 * The faint track shows the lowest-to-highest student in the group; the dashed line is the class average.
 */
export function MarkVsActivity({ rows, c }) {
  const [hover, setHover] = useState(null);
  const colors = bandColors(c);
  const perWeek = (r) => r.lmsTotal / (r.lmsSeries.filter((w) => w.lms != null).length || 1);
  const scored = rows.filter((r) => r.avgMark != null);
  const groups = [RiskBand.REVIEW, RiskBand.MONITOR, RiskBand.NONE].map((b) => {
    const g = scored.filter((r) => r.band === b);
    const acts = g.map(perWeek);
    const marks = g.map((r) => r.avgMark);
    return g.length ? { band: b, n: g.length, act: avg(acts), actMin: Math.min(...acts), actMax: Math.max(...acts), mark: avg(marks), markMin: Math.min(...marks), markMax: Math.max(...marks) } : null;
  }).filter(Boolean);
  const actMax = Math.max(5, Math.ceil(Math.max(...scored.map(perWeek)) / 5) * 5);
  const classAct = avg(scored.map(perWeek));
  const classMark = avg(scored.map((r) => r.avgMark));
  const L = (v) => `${(v / actMax) * 100}%`;
  const R = (v) => `${v}%`;
  return (
    <div className="bfly" onMouseLeave={() => setHover(null)}>
      <div className="bfly-head">
        <span>Online actions / wk</span>
        <span />
        <span>Average mark</span>
      </div>
      {groups.map((g) => (
        <div key={g.band} className={`bfly-row${hover && hover !== g.band ? ' dim' : ''}`} onMouseEnter={() => setHover(g.band)}>
          <div className="bfly-side left">
            <div className="bfly-bar" style={{ width: L(g.act), background: colors[g.band] }} />
            {g.act / actMax >= 0.25
              ? <span className={`bfly-val in${g.band === RiskBand.MONITOR ? ' dark' : ''}`} style={{ right: `calc(${L(g.act)} - 26px)` }}>{g.act.toFixed(0)}</span>
              : <span className="bfly-val" style={{ right: `calc(${L(g.act)} + 5px)` }}>{g.act.toFixed(0)}</span>}
            <div className="bfly-avg" style={{ right: L(classAct) }} />
          </div>
          <div className="bfly-label">
            <strong>{g.band === RiskBand.NONE ? 'No concern' : g.band}</strong>
            <span>{g.n} student{g.n === 1 ? '' : 's'}</span>
          </div>
          <div className="bfly-side right">
            <div className="bfly-bar" style={{ width: R(g.mark), background: colors[g.band] }} />
            {g.mark >= 25
              ? <span className={`bfly-val in${g.band === RiskBand.MONITOR ? ' dark' : ''}`} style={{ left: `calc(${R(g.mark)} - 26px)` }}>{g.mark.toFixed(0)}</span>
              : <span className="bfly-val" style={{ left: `calc(${R(g.mark)} + 5px)` }}>{g.mark.toFixed(0)}</span>}
            <div className="bfly-avg" style={{ left: R(classMark) }} />
          </div>
          {hover === g.band && (
            <div className="bfly-tip" style={tip(c)}>
              <strong>{g.band}</strong> · {g.n} students<br />
              Online: {g.act.toFixed(1)} actions/week (range {g.actMin.toFixed(0)}–{g.actMax.toFixed(0)})<br />
              Mark: {g.mark.toFixed(0)} average (range {Math.round(g.markMin)}–{Math.round(g.markMax)})
            </div>
          )}
        </div>
      ))}
      <div className="bfly-scale">
        <div className="bfly-ends"><span>{actMax}</span><span>0</span></div><span />
        <div className="bfly-ends"><span>0</span><span>100</span></div>
      </div>
      <div className="dash-legend" style={{ marginTop: 8 }}>
        <span><i className="bfly-key-avg" /> Class average: {classAct.toFixed(0)} actions, mark {classMark.toFixed(0)}</span>
      </div>
    </div>
  );
}

export function GroupProfile({ rows, c }) {
  const flagged = rows.filter((r) => r.band === RiskBand.REVIEW || r.band === RiskBand.MONITOR);
  const others = rows.filter((r) => !(r.band === RiskBand.REVIEW || r.band === RiskBand.MONITOR));
  const perWeek = (r) => r.lmsTotal / (r.lmsSeries.filter((w) => w.lms != null).length || 1);
  const maxAct = Math.max(...rows.map(perWeek), 1);
  const onTime = (r) => { const d = r.student.assessments.filter((a) => a.status === 'Submitted' || a.status === 'Late' || a.status === 'Missing'); return d.length ? d.filter((a) => a.status === 'Submitted').length / d.length : null; };
  const kept = (r) => (r.lmsTrend == null ? null : Math.max(0, Math.min(1, 1 + r.lmsTrend)));
  const metric = (g) => ({
    Mark: avg(g.map((r) => r.avgMark)),
    'Handed in': avg(g.map((r) => r.submissionRate)) * 100,
    'On time': avg(g.map(onTime)) * 100,
    Activity: (avg(g.map(perWeek)) / maxAct) * 100,
    'Kept active': avg(g.map(kept)) * 100,
  });
  const a = metric(flagged);
  const b = metric(others);
  const data = Object.keys(a).map((k) => ({ k, flagged: Math.round(a[k] || 0), others: Math.round(b[k] || 0) }));
  return (
    <ResponsiveContainer width="100%" height={250}>
      <RadarChart data={data} outerRadius="66%" margin={{ top: 6, right: 34, left: 34, bottom: 0 }}>
        <PolarGrid stroke={c.grid} />
        <PolarAngleAxis dataKey="k" tick={{ fontSize: 11.5, fill: c.ink }} />
        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
        <Radar name="Rest of class" dataKey="others" stroke={c.ok} fill={c.ok} fillOpacity={0.18} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        <Radar name="Review or Monitor" dataKey="flagged" stroke={c.concern} fill={c.concern} fillOpacity={0.18} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
        <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: 12, color: c.ink }} />
        <Tooltip contentStyle={tip(c)} formatter={(v, n) => [`${v} / 100`, n]} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

export function ActivityHeatmap({ rows, courseId }) {
  const week = liveWeek(courseId);
  const weeks = Array.from({ length: week }, (_, i) => i + 1);
  const pick = rows.filter((r) => r.score != null).sort((a, b) => b.score - a.score).slice(0, 7);
  const max = Math.max(...pick.flatMap((r) => r.lmsSeries.map((w) => w.lms ?? 0)), 1);
  return (
    <div className="heat" style={{ gridTemplateColumns: `minmax(140px, 1.5fr) repeat(${weeks.length}, minmax(34px, 1fr))` }} role="table" aria-label="Online activity by week for the students most likely to need support">
      <div role="row" style={{ display: 'contents' }}>
        <span className="heat-h" role="columnheader">Student</span>
        {weeks.map((w) => <span key={w} className="heat-h c" role="columnheader">Wk {w}</span>)}
      </div>
      {pick.map((r) => (
        <div role="row" key={r.id} style={{ display: 'contents' }}>
          <button className="heat-name" role="rowheader" onClick={() => navigate('student', { course: courseId, id: r.id })} title={`Open ${r.name}`}>
            <i style={{ background: r.band === RiskBand.REVIEW ? 'var(--concern)' : r.band === RiskBand.MONITOR ? 'var(--watch)' : 'var(--ok)' }} />{r.name}
          </button>
          {weeks.map((w) => {
            const v = r.lmsSeries.find((x) => x.week === w)?.lms;
            const t = v == null ? 0 : v / max;
            return (
              <span key={w} role="cell" className={`heat-cell ${v == null ? 'none' : ''}`} title={`${r.name}, week ${w}: ${v == null ? 'no data' : `${v} actions`}`}
                style={v == null ? null : { background: `color-mix(in oklab, var(--ok) ${Math.round(12 + t * 80)}%, var(--surface))`, color: t > 0.55 ? '#fff' : 'var(--ink)' }}>
                {v ?? '–'}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function ModelGauge({ c }) {
  const m = modelStatus();
  return (
    <div>
      <Gauge c={c} value={m.recall} target={0.75} color={m.meets ? c.ok : c.watch} caption="of students who needed support were flagged" />
      <div className="dash-mini-stats">
        <span><strong>{pct(m.precision)}</strong> of flags were right <em>target 60%</em></span>
        <span><strong>{m.version}</strong> model</span>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */

export function CourseDashboard({ courseId }) {
  useStore();
  const c = useColors();
  const k = courseKpis(courseId);
  const trend = weeklyTrend(courseId);
  const rows = courseStudents(courseId);
  const course = COURSES.find((x) => x.id === courseId);
  const lmsFirst = trend.find((t) => t.lms != null)?.lms;
  const watchList = rows.filter((r) => r.band === RiskBand.REVIEW || r.band === RiskBand.MONITOR).sort((a, b) => b.score - a.score).slice(0, 5);
  const arrow = (now, prev, digits = 0, unit = '') => {
    if (now == null || prev == null) return null;
    const d = now - prev;
    if (Math.abs(d) < 0.05) return 'Same as last week';
    return `${d > 0 ? '↑' : '↓'} ${Math.abs(d).toFixed(digits)}${unit} from last week`;
  };

  return (
    <div className="dash">
      <div className="dash-meta">
        <span><strong>{course.id} {course.name}</strong> · week {k.week} · {k.students} students</span>
        <span className="muted">Hover any chart for exact numbers</span>
      </div>

      <Bp layer="presentation" tech="Card visuals with KPI ring + sparkline (DAX measures)" trace="AC-13 · AC-14 · AC-22" className="grid g-4">
        <StatTile icon={Users} label="May need support" value={k.atRisk} unit={`of ${k.students}`} ring={k.atRisk / k.students} ringColor={c.concern} ringLabel="Share of class flagged" ringCaption="of class"
          spark={trend.map((t) => t.atRisk)} sparkColor={c.concern} delta={k.atRiskPrev != null ? (k.atRisk === k.atRiskPrev ? 'Same as last week' : `${k.atRisk > k.atRiskPrev ? '↑' : '↓'} ${Math.abs(k.atRisk - k.atRiskPrev)} from last week`) : null} deltaGood={k.atRisk === k.atRiskPrev ? null : k.atRisk < k.atRiskPrev} />
        <StatTile icon={FileCheck2} label="Work handed in" value={pct(k.submissionRate)} unit="" ring={k.submissionRate} ringColor={c.ok} ringLabel="Work handed in" ringCaption="handed in"
          spark={trend.map((t) => t.submission)} sparkColor={c.ok} delta={arrow(k.submissionRate * 100, k.submissionRatePrev * 100, 0, '%')} deltaGood={k.submissionRate >= k.submissionRatePrev} />
        <StatTile icon={GraduationCap} label="Average mark" value={Math.round(k.avgMark)} unit="/ 100" ring={k.avgMark / 100} ringColor={c.ok} ringLabel="Average mark out of 100" ringCaption="of 100"
          spark={trend.map((t) => t.mark)} sparkColor={c.ok} delta={arrow(k.avgMark, k.avgMarkPrev)} deltaGood={k.avgMark >= k.avgMarkPrev} />
        <StatTile icon={MousePointerClick} label="Online activity" value={k.lmsPerStudent == null ? '—' : Math.round(k.lmsPerStudent)} unit="actions / student" ring={lmsFirst && k.lmsPerStudent ? k.lmsPerStudent / lmsFirst : null} ringColor={c.ok} ringLabel="This week compared with week 1" ringCaption="vs week 1"
          spark={trend.map((t) => t.lms)} sparkColor={c.ok} delta={arrow(k.lmsPerStudent, k.lmsPerStudentPrev)} deltaGood={k.lmsPerStudent >= k.lmsPerStudentPrev} />
      </Bp>

      <div className="dash-row r-2-1">
        <ChartCard title="Flagged students, week by week" sub="Students in “Review suggested” or “Monitor” after each weekly update" bp={['Stacked column chart by [Risk band]', 'AC-19 · AC-22 · FR-19']}>
          <BandsByWeek courseId={courseId} c={c} />
        </ChartCard>
        <ChartCard title="This week’s risk results" sub={`${rows.filter((r) => r.score != null).length} of ${rows.length} students have a result`} bp={['Donut chart by [Risk band]', 'AC-19 · AC-21']}
          foot={<button className="btn sm" onClick={() => navigate('overview', { course: courseId, view: 'students', filter: 'atrisk' })}>See these students <ArrowRight size={14} aria-hidden /></button>}>
          <BandDonut rows={rows} c={c} />
        </ChartCard>
      </div>

      <div className="dash-row r-3">
        <ChartCard title="Average mark by grade band" sub="Students per grade band, based on marks so far" bp={['Column chart, grade-band bins', 'AC-13 · FR-13']}>
          <GradeBands rows={rows} c={c} />
        </ChartCard>
        <ChartCard title="Submissions by assessment" sub="On time, late and missing, for work due so far" bp={['Stacked bar chart by [Submission status]', 'AC-13 · FR-13']}>
          <SubmissionsByAssessment courseId={courseId} c={c} />
        </ChartCard>
        <ChartCard title="Online activity and marks by risk group" sub="Students who are less active online also score lower" bp={['Butterfly (tornado) bar chart by [Risk band]', 'AC-14 · AC-17']}>
          <MarkVsActivity rows={rows} c={c} />
        </ChartCard>
      </div>

      <div className="dash-row r-1-2-1">
        <ChartCard title="Flagged students vs rest of class" sub="Each axis scored 0–100, higher is better" bp={['Radar chart (custom visual)', 'AC-13 · AC-14 · AC-19']}>
          <GroupProfile rows={rows} c={c} />
        </ChartCard>
        <ChartCard title="Online activity by week: highest-risk students" sub="Actions per week. Darker = more active; “–” = no data received" bp={['Matrix visual with conditional formatting', 'AC-14 · AC-17 · AF-04.2']}>
          <ActivityHeatmap rows={rows} courseId={courseId} />
        </ChartCard>
        <ChartCard title="Prediction model reliability" sub="Checked against the agreed targets" bp={['Gauge visual from model card', 'NFR-19 · AF-05.4']}>
          <ModelGauge c={c} />
        </ChartCard>
      </div>

      <Bp layer="presentation" tech="Table visual with sparklines, drillthrough" trace="AC-15 · AC-16 · AC-22" className="card flush">
        <div className="dash-card-head" style={{ padding: '18px 22px 6px' }}>
          <h3>Students to follow up</h3>
          <p>Review suggested and Monitor, most likely to need support first</p>
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Student</th><th>Result</th><th className="num">Chance</th><th className="num">Average mark</th><th className="num">Work handed in</th><th>Online activity, week 1 → now</th><th><span className="sr-only">Open</span></th></tr></thead>
            <tbody>
              {watchList.map((r) => (
                <tr key={r.id}>
                  <td><div className="name-cell"><strong>{r.name}</strong><span className="id">{r.id}</span></div></td>
                  <td><RiskChip band={r.band} compact /></td>
                  <td className="num"><strong>{pct(r.score)}</strong></td>
                  <td className="num">{r.avgMark == null ? '—' : Math.round(r.avgMark)}</td>
                  <td className="num">{pct(r.submissionRate)}{r.missing > 0 && <div className="tiny t-concern">{r.missing} missing</div>}</td>
                  <td><Sparkline values={r.lmsSeries.map((w) => w.lms)} width={150} height={28} color={r.band === RiskBand.REVIEW ? c.concern : c.watch} label={`${r.name} online activity by week`} /></td>
                  <td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => navigate('student', { course: courseId, id: r.id })}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bp>
      <p className="footnote">Synthetic data for the prototype. SAGE highlights patterns; any follow-up is the lecturer’s decision.</p>
    </div>
  );
}
