import { useState } from 'react';
import { Lock, Search, CircleSlash, PartyPopper, ArrowRight, Users, Filter } from 'lucide-react';
import { AppShell, useView } from '../../shell/AppShell.jsx';
import { Bp, RiskChip, useStore, Empty, Delta, HowTo, Pager, usePaged, activityWords, fmtNum, fmtPct, fmtAgo } from '../../components/ui.jsx';
import { TrendChart, INDICATORS } from '../../charts/charts.jsx';
import { courseKpis, courseStudents, weeklyTrend, weeklyBrief, liveWeek, modelStatus } from '../../../data/measures.js';
import { authorisedCourses, canViewCourse } from '../../../iam/accessControl.js';
import { COURSES } from '../../../data/seed.js';
import { RiskBand } from '../../../data/models.js';
import { navigate, useRoute } from '../../router.js';

/** Course picker: big tabs with the full course name (Power BI slicer filtered by row-level security). */
export function CourseSlicer({ courseId, onSelect }) {
  const s = useStore();
  return (
    <Bp layer="iam" tech="Course slicer filtered by row-level security" trace="AC-15 · FR-15 · NFR-06" className="course-tabs" role="group" aria-label="Choose a course">
      {COURSES.map((c) => {
        const ok = canViewCourse(s.session.user, c.id);
        return (
          <button key={c.id} className={`course-tab ${ok ? '' : 'locked'}`} aria-pressed={courseId === c.id} onClick={() => onSelect(c.id)}>
            <span className="code">{!ok && <Lock size={13} aria-hidden />}{c.id}</span>
            <span className="name">{ok ? c.name : 'Not your course'}</span>
          </button>
        );
      })}
    </Bp>
  );
}

export function AccessDenied({ courseId, onBack }) {
  const c = COURSES.find((x) => x.id === courseId);
  return (
    <Bp layer="iam" tech="Power BI row-level security" trace="AF-04.1 · TC-04-03" className="card">
      <Empty icon={Lock} title={`${c.id} is not one of your courses`}
        action={<button className="btn primary" onClick={onBack}>Back to my course</button>}>
        You can only see students in courses you teach. If this is wrong, contact the data team.
      </Empty>
    </Bp>
  );
}

/** Course picker row shared by the lecturer pages. */
export function CourseBar({ courseId, onSelect }) {
  return <CourseSlicer courseId={courseId} onSelect={onSelect} />;
}

const SHOW = [
  { key: 'all', label: 'All students' },
  { key: 'review', label: 'Review suggested' },
  { key: 'monitor', label: 'Monitor' },
  { key: 'missing', label: 'Has missing work' },
];
const SORT_BY = [
  { key: 'status', label: 'Most at risk first', fn: (a, b) => (b.score ?? -1) - (a.score ?? -1) },
  { key: 'name', label: 'Name (A–Z)', fn: (a, b) => a.name.localeCompare(b.name) },
  { key: 'mark', label: 'Lowest average mark', fn: (a, b) => (a.avgMark ?? 999) - (b.avgMark ?? 999) },
  { key: 'submitted', label: 'Least work handed in', fn: (a, b) => (a.submissionRate ?? 9) - (b.submissionRate ?? 9) },
  { key: 'activity', label: 'Least online activity', fn: (a, b) => (a.lmsCurrent ?? 9999) - (b.lmsCurrent ?? 9999) },
];

/** Plain-language reason a student is flagged, built from the observed data. */
function reasonFor(r) {
  const parts = [];
  if (r.missing) parts.push(`missed ${r.missing} piece${r.missing > 1 ? 's' : ''} of work`);
  if (r.late) parts.push(`${r.late} late`);
  if (r.lmsTrend != null && r.lmsTrend <= -0.2) parts.push('logging in much less than before');
  if (r.avgMark != null && r.avgMark < 55) parts.push(`average mark ${Math.round(r.avgMark)}`);
  if (!parts.length) return 'Pattern in marks and activity is worth a look';
  const t = parts.join(', ');
  return t[0].toUpperCase() + t.slice(1);
}

export function Overview() {
  const s = useStore();
  const { params } = useRoute();
  const user = s.session.user;
  const mine = authorisedCourses(user);
  const courseId = params.course || mine[0].id;
  const allowed = canViewCourse(user, courseId);
  const view = useView('overview');
  const setCourse = (id) => navigate('overview', { course: id, view });
  const head = {
    week: [`Hello, ${user.name}`, 'Who may need your support this week', ['Choose your course', 'Check the students listed', 'Click “View” to see why']],
    performance: ['Class performance', 'Marks, work handed in and online activity, compared week by week', ['Choose your course', 'Read the three numbers', 'Use “Show” to change the chart']],
    students: ['Student list', 'Every student in the course. Find, filter and sort.', ['Type a name to find a student', 'Use “Show” and “Sort by”', 'Click “View” for details']],
  }[view];

  return (
    <AppShell title={head[0]} crumbs={head[1]}>
      <div className="stack">
        <HowTo id={`overview-${view}`} steps={head[2]} />
        <CourseSlicer courseId={courseId} onSelect={setCourse} />
        {allowed ? <CourseView key={`${courseId}-${view}`} courseId={courseId} view={view} initialFilter={params.filter} /> : <AccessDenied courseId={courseId} onBack={() => setCourse(mine[0].id)} />}
      </div>
    </AppShell>
  );
}

function CourseView({ courseId, view, initialFilter }) {
  const s = useStore();
  const [indicator, setIndicator] = useState('lms');
  const [query, setQuery] = useState('');
  const [show, setShow] = useState(initialFilter === 'atrisk' ? 'review' : 'all');
  const [sortBy, setSortBy] = useState('status');

  const k = courseKpis(courseId);
  const trend = weeklyTrend(courseId);
  const brief = weeklyBrief(courseId);
  const rows = courseStudents(courseId);
  const model = modelStatus();
  const noResults = rows.every((r) => r.score == null);
  const atRisk = rows.filter((r) => r.meets).sort((a, b) => b.score - a.score);
  const course = COURSES.find((c) => c.id === courseId);

  const filtered = rows
    .filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()) || r.id.includes(query.toLowerCase()))
    .filter((r) => show === 'all' || (show === 'review' && r.band === RiskBand.REVIEW) || (show === 'monitor' && r.band === RiskBand.MONITOR) || (show === 'missing' && r.missing > 0))
    .sort(SORT_BY.find((x) => x.key === sortBy).fn);
  const paged = usePaged(filtered, 5, `${show}|${query}|${sortBy}`);
  const filtersOn = show !== 'all' || query;
  const clear = () => { setShow('all'); setQuery(''); };
  const seeAll = () => navigate('overview', { course: courseId, view: 'students', filter: 'atrisk' });
  const open = (id) => navigate('student', { course: courseId, id });

  return (
    <>
      {view === 'week' && <>
      <div className="grid g-main" style={{ alignItems: 'start' }}>
        <Bp layer="presentation" tech="Card + table visual filtered by [Meets agreed criteria]" trace="AC-22–AC-25 · FR-22–FR-25 (merged into UC-04)" note="Neutral wording (‘may need support’, ‘Review suggested’) — the list prompts a conversation, not a judgement." className="card kpi-accent-card">
          {noResults ? (
            <Empty icon={CircleSlash} title="Not available this week">Risk results did not arrive in the latest update. Marks and online activity below are still up to date.</Empty>
          ) : atRisk.length === 0 ? (
            <Empty icon={PartyPopper} title="No students need support right now">Nobody in {courseId} is flagged this week.</Empty>
          ) : (
            <>
              <div className="row" style={{ alignItems: 'flex-end', gap: 14, marginBottom: 6 }}>
                <span className="big-number t-concern">{atRisk.length}</span>
                <div style={{ flex: 1 }}>
                  <h2 className="card-title" style={{ fontSize: 18 }}>student{atRisk.length > 1 ? 's' : ''} may need your support</h2>
                  <p className="card-sub">{k.newlyMeets ? `${k.newlyMeets} new since last week · ` : ''}out of {k.students} in {courseId}</p>
                </div>
                {model.indicative && <span className="ribbon">Indicative only</span>}
              </div>
              <div>
                {atRisk.slice(0, 5).map((r) => (
                  <div key={r.id} className="support-row">
                    <div>
                      <div className="who">{r.name} {r.newlyMeets && <span className="chip tone-concern" style={{ marginLeft: 6, fontSize: 11.5, padding: '0 8px' }}>New</span>}</div>
                      <div className="why">{reasonFor(r)}</div>
                    </div>
                    <RiskChip band={r.band} />
                    <button className="btn sm" onClick={() => open(r.id)} aria-label={`View ${r.name}`}>View <ArrowRight size={14} aria-hidden /></button>
                  </div>
                ))}
              </div>
              {atRisk.length > 5 && <button className="btn sm ghost" style={{ marginTop: 6 }} onClick={seeAll}>Show all {atRisk.length}</button>}
            </>
          )}
        </Bp>

        <Bp layer="presentation" tech="Card visual with dynamic text from DAX measures" trace="US-04 business value" note="Generated from measures, so it works on a Pro licence without Copilot." className="card brief">
          <h3>This week in short</h3>
          <ol>
            {brief.map((b) => <li key={b.key}><span>{b.strong && <strong>{b.strong} </strong>}{b.text}</span></li>)}
          </ol>
          <div className="meta">Data up to week {liveWeek(courseId)} · updated {fmtAgo(s.versions.find((v) => v.version === s.liveVersion).publishedAt)}</div>
        </Bp>
      </div>

      <div className="row" style={{ gap: 10 }}>
        <button className="btn" onClick={() => navigate('overview', { course: courseId, view: 'students' })}>See all {k.students} students <ArrowRight size={15} aria-hidden /></button>
        <button className="btn ghost" onClick={() => navigate('overview', { course: courseId, view: 'performance' })}>See class performance</button>
      </div>
      </>}

      {view === 'performance' && <>
      <div className="grid g-3">
        <Bp layer="presentation" tech="Card visual · DAX [Average mark]" trace="AC-13 · FR-13" className="card kpi">
          <span className="kpi-label">Average mark</span>
          <span className="kpi-value">{fmtNum(k.avgMark, 0)}<span className="unit">out of 100</span></span>
          <Delta now={k.avgMark} prev={k.avgMarkPrev} />
        </Bp>
        <Bp layer="presentation" tech="Card visual · DAX [Submission rate]" trace="AC-13 · FR-13" className="card kpi">
          <span className="kpi-label">Work handed in</span>
          <span className="kpi-value">{fmtPct(k.submissionRate)}</span>
          <Delta now={k.submissionRate} prev={k.submissionRatePrev} pct />
        </Bp>
        <Bp layer="presentation" tech="Card visual · DAX [LMS per student]" trace="AC-14 · FR-14 · AF-04.2" className="card kpi">
          <span className="kpi-label">Online activity per student <span className="muted" title="Actions in the learning system (LMS), such as opening content or taking quizzes">(LMS)</span></span>
          {k.lmsPerStudent == null ? <span className="kpi-value" style={{ fontSize: 20 }}>Not available</span> : <span className="kpi-value">{fmtNum(k.lmsPerStudent, 0)}<span className="unit">actions this week</span></span>}
          <Delta now={k.lmsPerStudent} prev={k.lmsPerStudentPrev} digits={0} />
        </Bp>
      </div>

      <Bp layer="presentation" tech="Combo chart + field parameter (indicator selector)" trace="AC-17 · FR-17 · TC-04-05" className="card">
        <div className="card-head" style={{ flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 className="card-title">Week by week</h2>
            <p className="card-sub">{INDICATORS[indicator].help}</p>
          </div>
          <label className="row" style={{ gap: 8 }}>
            <span className="small" style={{ fontWeight: 600 }}>Show</span>
            <select className="select" value={indicator} onChange={(e) => setIndicator(e.target.value)}>
              {Object.entries(INDICATORS).map(([key, ind]) => <option key={key} value={key}>{ind.label}</option>)}
            </select>
          </label>
        </div>
        <TrendChart data={trend} indicator={indicator} />
        {trend.some((t) => t.lmsMissing) && indicator === 'lms' && <p className="footnote">Striped week = no data was received for that week.</p>}
      </Bp>

      </>}

      {view === 'students' && <>
      <Bp id="student-table" layer="presentation" tech="Table visual + slicers + sort, drillthrough to student page" trace="AC-15 · AC-16 · FR-15 · FR-16 · TC-04-04" className="card flush">
        <div style={{ padding: '20px 22px 16px', display: 'grid', gap: 14 }}>
          <div className="row">
            <Users size={18} aria-hidden className="muted" />
            <h2 className="card-title">All students</h2>
            <span className="muted" aria-live="polite">{filtered.length === rows.length ? `${rows.length} students` : `${filtered.length} of ${rows.length} students`}</span>
          </div>
          <div className="filterbar">
            <label className="search">
              <Search size={16} aria-hidden className="muted" />
              <input aria-label="Find a student by name or ID" placeholder="Find a student" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <label className="row" style={{ gap: 8 }}>
              <span className="small" style={{ fontWeight: 600 }}>Show</span>
              <select className="select" value={show} onChange={(e) => setShow(e.target.value)}>
                {SHOW.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
            </label>
            <label className="row" style={{ gap: 8 }}>
              <span className="small" style={{ fontWeight: 600 }}>Sort by</span>
              <select className="select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
                {SORT_BY.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
              </select>
            </label>
            {filtersOn && <button className="btn sm ghost" onClick={clear}>Reset</button>}
          </div>
        </div>
        {filtered.length === 0 ? (
          <Empty icon={Filter} title="No students found" action={<button className="btn sm" onClick={clear}>Show all students</button>}>Check the spelling or choose “All students”.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Student</th>
                  <th className="num">Average mark</th>
                  <th className="num">Work handed in</th>
                  <th>Online activity</th>
                  <th>Status</th>
                  <th><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {paged.rows.map((r) => {
                  const act = activityWords(r.lmsTrend);
                  return (
                    <tr key={r.id}>
                      <td><div className="name-cell"><strong>{r.name}</strong><span className="id">{r.id}</span></div></td>
                      <td className="num">{r.avgMark == null ? <span className="muted">—</span> : Math.round(r.avgMark)}</td>
                      <td className="num"><span className={r.missing ? 't-concern' : ''} style={{ fontWeight: r.missing ? 600 : undefined }}>{fmtPct(r.submissionRate)}</span>{r.missing > 0 && <div className="tiny t-concern">{r.missing} missing</div>}</td>
                      <td><span className={`t-${act.tone}`}>{act.text}</span></td>
                      <td><RiskChip band={r.band} compact /></td>
                      <td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => open(r.id)} aria-label={`View ${r.name}`}>View</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pager paged={paged} />
        <div className="legend-list" style={{ padding: '12px 22px 16px', borderTop: '1px solid var(--line)' }}>
          <span><RiskChip band={RiskBand.REVIEW} compact /> worth checking in</span>
          <span><RiskChip band={RiskBand.MONITOR} compact /> keep an eye on</span>
          <span><RiskChip band={RiskBand.UNAVAILABLE} compact /> not enough data yet</span>
        </div>
      </Bp>
      </>}
      <p className="footnote">SAGE only highlights patterns. You decide what to do; it never contacts students.</p>
    </>
  );
}
