import { ArrowLeft, HeartHandshake, CircleSlash, Info, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, RiskChip, useStore, Empty, fmtPct, fmtRisk } from '../../components/ui.jsx';
import { useColors } from '../../charts/charts.jsx';
import { StatTile, StatRow, ChartCard, SimpleBars, SimpleLine, pct, tip } from '../../charts/kit.jsx';
import { ResponsiveContainer, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Legend, Tooltip } from 'recharts';
import { Activity as ActIcon, GraduationCap, FileCheck2, MousePointerClick } from 'lucide-react';
import { courseKpis, courseStudents } from '../../../data/measures.js';
import { ASSESSMENTS } from '../../../data/seed.js';
import { studentMetrics, observedIndicators, modelStatus, liveWeek } from '../../../data/measures.js';
import { canViewCourse } from '../../../iam/accessControl.js';
import { STUDENTS, COURSES } from '../../../data/seed.js';
import { navigate, useRoute } from '../../router.js';
import { AccessDenied } from './Overview.jsx';
import { store } from '../../../data/dataStore.js';

export function RiskCard({ m }) {
  const s = useStore();
  const model = modelStatus();
  const { reviewThreshold: rv, monitorThreshold: mo } = s.criteria;
  return (
    <Bp layer="presentation" tech="Card + gauge from imported risk-score CSV" trace="AC-19 · AC-21 · FR-19 · FR-21 · NFR-19" className="card">
      <div className="card-head">
        <div style={{ flex: 1 }}>
          <h2 className="card-title">Chance of needing support</h2>
          <p className="card-sub">Estimate from the prediction model, week {liveWeek(m.courseId)}</p>
        </div>
      </div>
      {m.score == null ? (
        <Empty icon={CircleSlash} title="Assessment unavailable">
          {store.state.demo.noRiskResults ? 'Risk results did not arrive in the latest update.' : 'Not enough history yet (for example, a late enrolment).'}
        </Empty>
      ) : (
        <>
          <div className="row" style={{ alignItems: 'center', gap: 12 }}>
            <span className="big-number">{fmtRisk(m.score)}</span>
            <RiskChip band={m.band} />
          </div>
          <div className="risk-meter" style={{ margin: '16px 0 34px' }} role="img" aria-label={`${fmtRisk(m.score)}. Monitor from ${fmtRisk(mo)}, review suggested from ${fmtRisk(rv)}.`}>
            <span className="tick" style={{ left: `${mo * 100}%` }} />
            <span className="tick" style={{ left: `${rv * 100}%` }} />
            <span className="mark" style={{ left: `${m.score * 100}%` }} />
            <span className="tiny muted" style={{ position: 'absolute', top: 14, left: `${mo * 100}%`, transform: 'translateX(-50%)' }}>Monitor</span>
            <span className="tiny muted" style={{ position: 'absolute', top: 14, left: `${rv * 100}%`, transform: 'translateX(-50%)' }}>Review</span>
          </div>
          {model.indicative && (
            <p className="footnote" style={{ marginTop: 0 }}>
              <span className="ribbon" style={{ marginRight: 8 }}>Indicative only</span>
              The prediction model is below the agreed quality target. Rely more on the facts on the left.
            </p>
          )}
        </>
      )}
      <p className="footnote" style={{ marginBottom: 0 }}>This is an estimate, not a grade.</p>
    </Bp>
  );
}

const STATUS_ICON = { Submitted: [CheckCircle2, 'tone-good'], 'Handed in': [CheckCircle2, 'tone-good'], Late: [Clock, 'tone-watch'], Missing: [XCircle, 'tone-concern'], 'Not enrolled yet': [Info, 'tone-na'], 'Not due': [Clock, 'tone-na'] };

export function StudentDetail() {
  const s = useStore();
  const { params } = useRoute();
  const courseId = params.course;
  const student = STUDENTS[courseId]?.find((x) => x.id === params.id);
  const back = () => (window.history.length > 1 ? window.history.back() : navigate('overview', { course: courseId, view: 'students' }));

  if (!student || !canViewCourse(s.session.user, courseId)) {
    return (
      <AppShell title="Student" crumbs="">
        <AccessDenied courseId={courseId || COURSES[2].id} onBack={() => navigate('overview')} />
      </AppShell>
    );
  }
  const week = liveWeek(courseId);
  const m = studentMetrics(student, week);
  const peers = STUDENTS[courseId];
  const classLms = m.lmsSeries.map((w) => {
    const xs = peers.map((p) => p.weekly.find((x) => x.week === w.week)?.lms).filter((x) => x != null).sort((a, b) => a - b);
    return xs.length ? xs[Math.floor(xs.length / 2)] : null;
  });
  const timeline = m.lmsSeries.map((w) => {
    const due = student.assessments.filter((a) => a.week === w.week);
    const marks = due.filter((a) => a.mark != null).map((a) => a.mark);
    return { week: w.week, label: `Wk ${w.week}`, lms: w.lms, mark: marks.length ? Math.round(marks.reduce((x, y) => x + y, 0) / marks.length) : null, missed: due.filter((a) => a.status === 'Missing').length };
  });
  const course = COURSES.find((c) => c.id === courseId);

  const ind = observedIndicators(m);
  const due = student.assessments.filter((a) => a.week <= week);
  const c = useColors();
  const k = courseKpis(courseId);
  const classRows = courseStudents(courseId);
  const lineData = timeline.map((t, i) => ({ name: t.label, student: t.lms, typical: classLms[i] }));
  const markData = ASSESSMENTS.filter((a) => a.week <= week).map((a) => {
    const ms = peers.map((p) => p.assessments.find((x) => x.id === a.id)?.mark).filter((x) => x != null);
    return { name: a.name, student: student.assessments.find((x) => x.id === a.id)?.mark ?? null, cls: ms.length ? Math.round(ms.reduce((x, y) => x + y, 0) / ms.length) : null };
  });
  const perWeek = (r) => r.lmsTotal / (r.lmsSeries.filter((w) => w.lms != null).length || 1);
  const maxAct = Math.max(...classRows.map(perWeek), 1);
  const onTime = (st) => { const d = st.assessments.filter((a) => ['Submitted', 'Late', 'Missing'].includes(a.status)); return d.length ? d.filter((a) => a.status === 'Submitted').length / d.length : null; };
  const avgOf = (xs) => { const v = xs.filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  const radar = [
    { k: 'Mark', me: m.avgMark ?? 0, cls: avgOf(classRows.map((r) => r.avgMark)) },
    { k: 'Handed in', me: (m.submissionRate ?? 0) * 100, cls: avgOf(classRows.map((r) => r.submissionRate)) * 100 },
    { k: 'On time', me: (onTime(student) ?? 0) * 100, cls: avgOf(peers.map(onTime)) * 100 },
    { k: 'Activity', me: (perWeek(m) / maxAct) * 100, cls: (avgOf(classRows.map(perWeek)) / maxAct) * 100 },
    { k: 'Kept active', me: m.lmsTrend == null ? 0 : Math.max(0, Math.min(1, 1 + m.lmsTrend)) * 100, cls: avgOf(classRows.map((r) => (r.lmsTrend == null ? null : Math.max(0, Math.min(1, 1 + r.lmsTrend))))) * 100 },
  ].map((d) => ({ ...d, me: Math.round(d.me), cls: Math.round(d.cls) }));
  const typicalNow = classLms[classLms.length - 1];

  return (
    <AppShell title={m.name} crumbs={`Student ${m.id} · ${course.id} ${course.name}`}>
      <div className="stack">
        <div>
          <button className="btn" onClick={back}><ArrowLeft size={16} aria-hidden /> Back</button>
        </div>

        <StatRow bp={['Card visuals for one student vs class', 'AC-13 · AC-14 · AC-19']}>
          <StatTile icon={ActIcon} label="Missing or late work" value={m.missing + m.late} unit={`of ${due.length} due`} ring={due.length ? (m.missing + m.late) / due.length : 0} ringColor={c.concern} ringCaption="of due work" note={`${m.missing} missing · ${m.late} late`} />
          <StatTile icon={GraduationCap} label="Average mark" value={m.avgMark == null ? '—' : Math.round(m.avgMark)} unit="/ 100" ring={(m.avgMark ?? 0) / 100} ringColor={m.avgMark < k.avgMark - 10 ? c.concern : c.ok} ringCaption="of 100" note={`Class average ${Math.round(k.avgMark)}`} />
          <StatTile icon={FileCheck2} label="Work handed in" value={pct(m.submissionRate)} ring={m.submissionRate} ringColor={m.missing ? c.concern : c.ok} ringCaption="handed in" note={m.missing ? `${m.missing} missing · class ${pct(k.submissionRate)}` : `Class ${pct(k.submissionRate)}`} />
          <StatTile icon={MousePointerClick} label="Online activity this week" value={m.lmsCurrent ?? '—'} unit="actions" ring={typicalNow ? Math.min(1, (m.lmsCurrent ?? 0) / typicalNow) : null} ringColor={c.watch} ringCaption="of typical" spark={m.lmsSeries.map((w) => w.lms)} sparkColor={m.meets ? c.concern : c.ok} note={`Typical student ${typicalNow ?? '—'}`} />
        </StatRow>
        <div className="grid g-main" style={{ alignItems: 'start' }}>
          <Bp layer="presentation" tech="Drillthrough page (student_id, course_id)" trace="UC-04 step 4 · AC-15" note="Observed indicators are descriptive data, labelled honestly as not a model explanation (the CSV holds only the score)." className="card">
            <div className="card-head">
              <div style={{ flex: 1 }}>
                <h2 className="card-title" style={{ fontSize: 18 }}>What we noticed</h2>
                <p className="card-sub">From this student’s marks, submissions and online activity</p>
              </div>
              <RiskChip band={m.band} />
            </div>
            <ul className="notice-list">
              {ind.map((i, k) => <li key={k}><span className={`dot ${i.tone}`} aria-hidden />{i.text}</li>)}
            </ul>
            <div className="grid g-4 facts">
              <div><span>Average mark</span><strong>{m.avgMark == null ? '—' : Math.round(m.avgMark)}</strong></div>
              <div><span>Work handed in</span><strong>{fmtPct(m.submissionRate)}</strong></div>
              <div><span>Online actions so far</span><strong>{m.lmsTotal}</strong></div>
              <div><span>Last logged in</span><strong>{m.lastAccess}</strong></div>
            </div>
            <div className="human-note" style={{ marginTop: 16 }}>
              <HeartHandshake size={18} aria-hidden style={{ flex: 'none' }} />
              <span>You decide whether to follow up. SAGE never contacts the student.</span>
            </div>
          </Bp>
          <RiskCard m={m} />
        </div>

        <div className="dash-row r-3">
          <ChartCard title="Online activity by week" sub="This student compared with a typical student in the class" bp={['Line chart · student vs class median', 'AC-14 · AC-17']}>
            <SimpleLine c={c} data={lineData} lines={[{ key: 'student', label: m.name.split(' ').slice(-1)[0] === m.name ? m.name : m.name, color: c.concern }, { key: 'typical', label: 'Typical student', color: c.ok }]} height={220} />
          </ChartCard>
          <ChartCard title="Marks by assessment" sub="This student compared with the class average" bp={['Clustered column chart', 'AC-13']}>
            <SimpleBars c={c} data={markData} bars={[{ key: 'student', label: m.name, color: c.concern }, { key: 'cls', label: 'Class average', color: c.ok }]} yMax={100} height={220} />
          </ChartCard>
          <ChartCard title="Student profile vs class" sub="Each axis scored 0–100, higher is better" bp={['Radar chart (custom visual)', 'AC-13 · AC-14']}>
            <ResponsiveContainer width="100%" height={250}>
              <RadarChart data={radar} outerRadius="66%" margin={{ top: 6, right: 34, left: 34, bottom: 0 }}>
                <PolarGrid stroke={c.grid} />
                <PolarAngleAxis dataKey="k" tick={{ fontSize: 11.5, fill: c.ink }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar name="Class average" dataKey="cls" stroke={c.ok} fill={c.ok} fillOpacity={0.16} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                <Radar name={m.name} dataKey="me" stroke={c.concern} fill={c.concern} fillOpacity={0.16} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                <Legend iconType="circle" iconSize={9} wrapperStyle={{ fontSize: 12 }} />
                <Tooltip contentStyle={tip(c)} formatter={(v, n) => [`${v} / 100`, n]} />
              </RadarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <Bp layer="presentation" tech="Table visual" trace="AC-13 · FR-13" className="card flush">
          <div className="row" style={{ padding: '20px 22px 14px' }}>
            <h2 className="card-title">Assessments</h2>
            <span className="muted">{due.length} of {student.assessments.length} due so far</span>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>Assessment</th><th>Due</th><th>Status</th><th className="num">Mark</th></tr></thead>
              <tbody>
                {student.assessments.map((a) => {
                  const notDue = a.week > week;
                  const status = notDue ? 'Not due' : a.status;
                  const [I, tone] = STATUS_ICON[status];
                  return (
                    <tr key={a.id}>
                      <td><strong>{a.name}</strong><div className="tiny muted">{a.weight}% of the course</div></td>
                      <td>Week {a.week}</td>
                      <td><span className={`chip ${tone}`}><I size={13} aria-hidden />{status}</span></td>
                      <td className="num">{notDue || a.mark == null ? <span className="muted">—</span> : <strong>{a.mark}</strong>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Bp>
      </div>
    </AppShell>
  );
}
