import { ArrowLeft, HeartHandshake, CircleSlash, Info, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, RiskChip, useStore, Empty, fmtPct, fmtRisk } from '../../components/ui.jsx';
import { SignalTimeline } from '../../charts/charts.jsx';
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
        <Empty icon={CircleSlash} title="Not available">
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
          {model.indicative && <p className="footnote" style={{ marginTop: 0 }}>Less reliable this week. Rely more on the facts on the left.</p>}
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

  return (
    <AppShell title={m.name} crumbs={`Student ${m.id} · ${course.id} ${course.name}`}>
      <div className="stack">
        <div>
          <button className="btn" onClick={back}><ArrowLeft size={16} aria-hidden /> Back</button>
        </div>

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

        <Bp layer="presentation" tech="Combo chart (LMS bars, mark line, class median)" trace="AC-13 · AC-14 · AC-17" className="card">
          <div className="card-head">
            <div style={{ flex: 1 }}>
              <h2 className="card-title">Week by week</h2>
              <p className="card-sub">Bars = online activity · dots = marks · dashed line = a typical student in this class</p>
            </div>
          </div>
          <SignalTimeline data={timeline} classLms={classLms} />
          <div className="legend-row">
            <span><i style={{ background: 'var(--primary)', opacity: 0.75 }} />Online activity</span>
            <span><i style={{ background: 'var(--gold)', borderRadius: '50%' }} />Mark</span>
            <span><i style={{ background: 'var(--concern)' }} />Missed work</span>
            <span><i style={{ border: '2px dashed var(--muted)', background: 'transparent' }} />Typical student</span>
            <span><i style={{ background: 'var(--hatch)' }} />No data</span>
          </div>
        </Bp>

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
