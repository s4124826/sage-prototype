import { useState } from 'react';
import { Activity, CircleSlash, Cpu, CheckCircle2, AlertTriangle, ChevronRight, ArrowUp, ArrowDown, Minus, BookOpen } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, RiskChip, useStore, Empty, Banner, fmtAgo } from '../../components/ui.jsx';
import { RiskHistogram } from '../../charts/charts.jsx';
import { courseStudents, modelStatus, liveWeek, riskScoreOf } from '../../../data/measures.js';
import { authorisedCourses, canViewCourse } from '../../../iam/accessControl.js';
import { RiskBand } from '../../../data/models.js';
import { dateInWeek } from '../../../data/seed.js';
import { navigate, useRoute } from '../../router.js';
import { CourseSlicer, AccessDenied } from './Overview.jsx';

export function RiskReview() {
  const s = useStore();
  const { params } = useRoute();
  const mine = authorisedCourses(s.session.user);
  const courseId = params.course || mine[0].id;
  const allowed = canViewCourse(s.session.user, courseId);
  return (
    <AppShell title="Predictive risk assessment" crumbs="Predictive risk · UC-05">
      <div className="stack">
        <div className="row"><CourseSlicer courseId={courseId} onSelect={(id) => navigate('risk', { course: id })} /></div>
        {allowed ? <RiskView key={courseId} courseId={courseId} /> : <AccessDenied courseId={courseId} onBack={() => navigate('risk', { course: mine[0].id })} />}
      </div>
    </AppShell>
  );
}

function RiskView({ courseId }) {
  const s = useStore();
  const [sortDir, setSortDir] = useState('desc');
  const [band, setBand] = useState(null);
  const model = modelStatus();
  const week = liveWeek(courseId);
  const rows = courseStudents(courseId).map((r) => {
    const prev = riskScoreOf(r.student, week - 1);
    return { ...r, prev, change: r.score != null && prev != null ? r.score - prev : null };
  });
  const scored = rows.filter((r) => r.score != null);
  const live = s.versions.find((v) => v.version === s.liveVersion);

  if (!scored.length) {
    return (
      <Bp layer="presentation" tech="Predictive results page" trace="AF-05.2 · TC-06-04(b)" className="card">
        <Empty icon={CircleSlash} title="Predictive assessments are unavailable for this course">
          The latest successful refresh (version {s.liveVersion}) did not include usable risk scores for {courseId}. This happens when the risk-score CSV was missing or did not pass validation. Academic and engagement data is still available on the course dashboard.
        </Empty>
      </Bp>
    );
  }

  const counts = [RiskBand.REVIEW, RiskBand.MONITOR, RiskBand.NONE, RiskBand.UNAVAILABLE].map((b) => ({ band: b, n: rows.filter((r) => r.band === b).length }));
  const list = rows.filter((r) => !band || r.band === band).sort((a, b) => (sortDir === 'desc' ? 1 : -1) * ((b.score ?? -1) - (a.score ?? -1)));

  return (
    <>
      <Bp layer="processing" tech="Risk-score CSV imported at dataset refresh" trace="AC-18 · AC-20 · FR-18 · FR-20" className="card">
        <div className="row" style={{ gap: 14 }}>
          <div className="empty-ico" style={{ width: 44, height: 44 }}><Cpu size={20} aria-hidden /></div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontWeight: 700 }}>Model {model.version} · scored {dateInWeek(week, 2)} · imported with version {s.liveVersion}</div>
            <div className="small muted">{scored.length} of {rows.length} students scored and matched to {courseId} by student ID · refreshed {live ? fmtAgo(live.publishedAt) : ''}</div>
          </div>
          {model.meets ? <span className="chip tone-good"><CheckCircle2 size={14} aria-hidden /> Model meets quality targets (recall {model.recall.toFixed(2)}, precision {model.precision.toFixed(2)})</span>
            : <span className="ribbon"><AlertTriangle size={14} aria-hidden /> Indicative only — recall {model.recall.toFixed(2)} / precision {model.precision.toFixed(2)} below NFR-19</span>}
        </div>
      </Bp>
      {model.indicative && (
        <Banner kind="warn" title="Results are labelled Indicative only (AF-05.4)">
          This semester’s model did not reach recall ≥ 0.75 and precision ≥ 0.60 on hold-out data. Treat scores as a weak signal and rely more on the observed indicators and your own knowledge of the class.
        </Banner>
      )}

      <div className="grid g-main">
        <Bp layer="presentation" tech="Column chart with constant lines from criteria parameters" trace="AC-19 · NFR-26" className="card">
          <div className="card-head"><div><h2 className="card-title">Distribution of risk scores</h2><p className="card-sub">Dashed lines are the agreed criteria set by administrators</p></div></div>
          <RiskHistogram scores={scored.map((r) => r.score)} review={s.criteria.reviewThreshold} monitor={s.criteria.monitorThreshold} />
        </Bp>
        <Bp layer="presentation" tech="Slicer by risk band" trace="AC-19 · AC-21" className="card">
          <div className="card-head"><div><h2 className="card-title">Results by band</h2><p className="card-sub">Select a band to filter the table</p></div></div>
          <div style={{ display: 'grid', gap: 8 }}>
            {counts.map((c) => (
              <button key={c.band} className="sample" aria-pressed={band === c.band} onClick={() => setBand(band === c.band ? null : c.band)} style={band === c.band ? { borderColor: 'var(--ink)' } : null}>
                <RiskChip band={c.band} />
                <span className="spacer" />
                <span style={{ fontSize: 20, fontWeight: 700 }}>{c.n}</span>
                <span className="small muted" style={{ width: 40, textAlign: 'right' }}>{Math.round((c.n / rows.length) * 100)}%</span>
              </button>
            ))}
          </div>
          <div className="human-note" style={{ marginTop: 12 }}>
            <BookOpen size={18} aria-hidden style={{ flex: 'none' }} />
            <span><strong>How to read this:</strong> a score estimates the chance a student will need extra support, based on marks, submissions and LMS trends. It is not a grade and never triggers an automated decision.</span>
          </div>
        </Bp>
      </div>

      <Bp layer="presentation" tech="Table visual with data bars, drillthrough" trace="AC-19 · AC-20 · FR-19 · FR-20 · TC-05-02 · TC-05-03" className="card flush">
        <div className="row" style={{ padding: '14px 18px' }}>
          <Activity size={18} aria-hidden />
          <h2 className="card-title">Predictive results {band && <span className="muted">· {band}</span>}</h2>
          <span className="small muted">{list.length} students</span>
          <span className="spacer" />
          {band && <button className="btn sm ghost" onClick={() => setBand(null)}>Show all</button>}
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Student</th>
                <th aria-sort={sortDir === 'desc' ? 'descending' : 'ascending'}>
                  <button className="th-btn" onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}>Risk score {sortDir === 'desc' ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />}</button>
                </th>
                <th>Band</th>
                <th>Change vs last week</th>
                <th>Course</th>
                <th><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className="clickable" tabIndex={0} onClick={() => navigate('student', { course: courseId, id: r.id })} onKeyDown={(e) => e.key === 'Enter' && navigate('student', { course: courseId, id: r.id })}>
                  <td><div className="name-cell"><strong>{r.name}</strong><span className="id">{r.id}</span></div></td>
                  <td style={{ minWidth: 160 }}>
                    {r.score == null ? <span className="muted small">Assessment unavailable</span> : (
                      <div className="bar-cell">
                        <div className="bar-track"><div className="bar-fill" style={{ width: `${r.score * 100}%`, background: r.meets ? 'var(--concern)' : r.band === RiskBand.MONITOR ? 'var(--watch)' : 'var(--ok)' }} /></div>
                        <span className="mono" style={{ width: 36, textAlign: 'right' }}>{r.score.toFixed(2)}</span>
                      </div>
                    )}
                  </td>
                  <td><RiskChip band={r.band} compact /></td>
                  <td>
                    {r.change == null ? <span className="muted small">—</span> : (
                      <span className="small" style={{ color: r.change > 0.04 ? 'var(--concern-text)' : r.change < -0.04 ? 'var(--good-text)' : 'var(--muted)', fontWeight: 600 }}>
                        {r.change > 0.04 ? <ArrowUp size={12} aria-hidden /> : r.change < -0.04 ? <ArrowDown size={12} aria-hidden /> : <Minus size={12} aria-hidden />} {r.change > 0 ? '+' : ''}{r.change.toFixed(2)}
                      </span>
                    )}
                  </td>
                  <td className="small">{courseId}</td>
                  <td><ChevronRight size={16} aria-hidden className="muted" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Bp>
    </>
  );
}
