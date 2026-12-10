import { ArrowLeft, HeartHandshake, CircleSlash, Info, CheckCircle2, Clock, XCircle, Download } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, RiskChip, useStore, Empty, initials, fmtNum, fmtPct } from '../../components/ui.jsx';
import { SignalTimeline } from '../../charts/charts.jsx';
import { studentMetrics, observedIndicators, modelStatus, liveWeek } from '../../../data/measures.js';
import { canViewCourse } from '../../../iam/accessControl.js';
import { STUDENTS, COURSES } from '../../../data/seed.js';
import { navigate, useRoute } from '../../router.js';
import { AccessDenied } from './Overview.jsx';
import { store } from '../../../data/dataStore.js';

export function RiskCard({ m, compact }) {
  const s = useStore();
  const model = modelStatus();
  const { reviewThreshold: rv, monitorThreshold: mo } = s.criteria;
  const ind = observedIndicators(m);
  return (
    <Bp layer="presentation" tech="Card + gauge from imported risk-score CSV" trace="AC-19 · AC-21 · FR-19 · FR-21 · NFR-19" note="Observed indicators are descriptive data from the dashboard, labelled honestly as not a model explanation (the CSV holds only the score)." className="card">
      <div className="card-head">
        <div style={{ flex: 1 }}>
          <h2 className="card-title">Predictive risk result</h2>
          <p className="card-sub">Model {model.version} · scored for week {liveWeek(m.courseId)}</p>
        </div>
        {m.score != null && model.indicative && <span className="ribbon">Indicative only</span>}
      </div>
      {m.score == null ? (
        <Empty icon={CircleSlash} title="Assessment unavailable">
          {store.state.demo.noRiskResults ? 'No usable predictive results were included in the latest refresh.' : 'There is not enough LMS and assessment history for this student yet (e.g. late enrolment), so the model did not produce a score. No risk classification is shown.'}
        </Empty>
      ) : (
        <>
          <div className="row" style={{ alignItems: 'baseline', gap: 12 }}>
            <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: '-0.02em' }}>{m.score.toFixed(2)}</span>
            <RiskChip band={m.band} />
          </div>
          <div className="risk-meter" style={{ margin: '14px 0 34px' }} role="img" aria-label={`Score ${m.score.toFixed(2)} on a scale from 0 to 1. Monitor from ${mo}, review suggested from ${rv}.`}>
            <span className="tick" style={{ left: `${mo * 100}%` }} />
            <span className="tick" style={{ left: `${rv * 100}%` }} />
            <span className="mark" style={{ left: `${m.score * 100}%` }} />
            <span className="tiny muted" style={{ position: 'absolute', top: 14, left: `${mo * 100}%`, transform: 'translateX(-50%)' }}>Monitor {mo.toFixed(2)}</span>
            <span className="tiny muted" style={{ position: 'absolute', top: 14, left: `${rv * 100}%`, transform: 'translateX(-50%)' }}>Review {rv.toFixed(2)}</span>
          </div>
          {!compact && (
            <>
              <div className="eyebrow" style={{ marginBottom: 2 }}>Observed indicators</div>
              <div className="tiny muted" style={{ marginBottom: 4 }}>What the dashboard data shows — not an explanation of the model.</div>
              {ind.map((i, k) => <div key={k} className="indicator"><span className={`dot ${i.tone}`} aria-hidden />{i.text}</div>)}
            </>
          )}
        </>
      )}
      <div className="human-note" style={{ marginTop: 12 }}>
        <HeartHandshake size={18} aria-hidden style={{ flex: 'none' }} />
        <span>This result supports your review. SAGE does not record decisions or contact the student — any follow-up is your professional judgement.</span>
      </div>
    </Bp>
  );
}

const STATUS_ICON = { Submitted: [CheckCircle2, 'tone-good'], Late: [Clock, 'tone-watch'], Missing: [XCircle, 'tone-concern'], 'Not enrolled yet': [Info, 'tone-na'], 'Not due': [Clock, 'tone-na'] };

export function StudentDetail() {
  const s = useStore();
  const { params } = useRoute();
  const courseId = params.course;
  const student = STUDENTS[courseId]?.find((x) => x.id === params.id);
  const back = () => navigate('overview', { course: courseId });

  if (!student || !canViewCourse(s.session.user, courseId)) {
    return (
      <AppShell title="Student details" crumbs="Course dashboard › Student">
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

  return (
    <AppShell title={m.name} crumbs={`Course dashboard › ${courseId} › Student (drillthrough)`}>
      <div className="stack">
        <div className="row">
          <button className="btn ghost" onClick={back}><ArrowLeft size={16} aria-hidden /> Back to {courseId} dashboard</button>
          <span className="spacer" />
          <button className="btn sm" onClick={() => store.toast('info', 'Export to PDF', 'Exports this drillthrough page for your records. Row-level security still applies.')}><Download size={14} aria-hidden /> Export view</button>
        </div>
        <Bp layer="presentation" tech="Drillthrough page (student_id, course_id)" trace="UC-04 step 4 · AC-15" className="card">
          <div className="profile">
            <div className="avatar" aria-hidden>{initials(m.name)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 className="section" style={{ margin: 0 }}>{m.name}</h2>
              <div className="small muted">{m.id} · {m.program} · cohort {student.cohort} · {course.id} {course.name}</div>
            </div>
            <RiskChip band={m.band} />
          </div>
          <div className="grid g-4" style={{ marginTop: 16, gap: 10 }}>
            <div><div className="tiny muted">Average mark</div><div style={{ fontSize: 22, fontWeight: 700 }}>{fmtNum(m.avgMark)}</div></div>
            <div><div className="tiny muted">Submission rate</div><div style={{ fontSize: 22, fontWeight: 700 }}>{fmtPct(m.submissionRate)}</div></div>
            <div><div className="tiny muted">LMS actions to date</div><div style={{ fontSize: 22, fontWeight: 700 }}>{m.lmsTotal}</div></div>
            <div><div className="tiny muted">Last LMS access</div><div style={{ fontSize: 22, fontWeight: 700 }}>{m.lastAccess}</div></div>
          </div>
        </Bp>

        <div className="grid g-main" style={{ alignItems: 'start' }}>
          <div className="stack">
            <Bp layer="presentation" tech="Combo chart (LMS bars, mark line, class median)" trace="AC-13 · AC-14 · AC-17" note="Marks and engagement on one aligned weekly axis so a drop in one can be read against the other." className="card">
              <div className="card-head">
                <div style={{ flex: 1 }}>
                  <h2 className="card-title">Signal timeline</h2>
                  <p className="card-sub">Weekly LMS activity with marks for work due that week</p>
                </div>
              </div>
              <SignalTimeline data={timeline} classLms={classLms} />
              <div className="legend-row">
                <span><i style={{ background: 'var(--primary)', opacity: 0.75 }} />LMS actions</span>
                <span><i style={{ background: 'var(--concern)' }} />Week with missed work</span>
                <span><i style={{ background: 'var(--gold)', borderRadius: '50%' }} />Mark</span>
                <span><i style={{ border: '2px dashed var(--muted)', background: 'transparent' }} />Class median LMS</span>
                <span><i style={{ background: 'var(--hatch)' }} />Data unavailable</span>
              </div>
            </Bp>
            <Bp layer="presentation" tech="Table visual" trace="AC-13 · FR-13" className="card flush">
              <div style={{ padding: '14px 18px' }}><h2 className="card-title">Assessments</h2></div>
              <div className="table-wrap">
                <table className="data">
                  <thead><tr><th>Assessment</th><th className="num">Due</th><th className="num">Weight</th><th>Submission</th><th className="num">Mark</th></tr></thead>
                  <tbody>
                    {student.assessments.map((a) => {
                      const notDue = a.week > week;
                      const status = notDue ? 'Not due' : a.status;
                      const [I, tone] = STATUS_ICON[status];
                      return (
                        <tr key={a.id}>
                          <td><strong>{a.name}</strong></td>
                          <td className="num">Week {a.week}</td>
                          <td className="num">{a.weight}%</td>
                          <td><span className={`chip ${tone}`}><I size={13} aria-hidden />{status}</span></td>
                          <td className="num">{notDue || a.mark == null ? <span className="muted">—</span> : a.mark}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Bp>
          </div>
          <RiskCard m={m} />
        </div>
      </div>
    </AppShell>
  );
}
