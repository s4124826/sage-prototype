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
import { CourseDashboard, BandsByWeek, BandDonut, GradeBands, SubmissionsByAssessment, MarkVsActivity, GroupProfile, ActivityHeatmap } from './Dashboard.jsx';
import { StatTile, StatRow, ChartCard, SimpleBars, pct } from '../../charts/kit.jsx';
import { useColors } from '../../charts/charts.jsx';
import { STUDENTS, ASSESSMENTS } from '../../../data/seed.js';
import { UserCheck, Sparkles, Eye, HelpCircle as QIcon, FileWarning, TrendingDown, FileCheck2, GraduationCap, MousePointerClick, ListChecks } from 'lucide-react';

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

/** Shown when RLS withholds a course. `trace` names the alternative flow of the page's use case
 *  (AF-04.1 dashboard, AF-05.1 predictive results, AF-07.2 alerts). */
export function AccessDenied({ courseId, onBack, trace = 'AF-04.1 · TC-04-03' }) {
  const c = COURSES.find((x) => x.id === courseId);
  return (
    <Bp layer="iam" tech="Power BI row-level security" trace={trace} className="card">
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
    dashboard: ['Course dashboard', 'Performance, engagement and risk for your course at a glance', null],
    week: [`Hello, ${user.name}`, 'Who may need your support this week', ['Choose your course', 'Check the students listed', 'Click “View” to see why']],
    performance: ['Class performance', 'Marks, work handed in and online activity, compared week by week', ['Choose your course', 'Read the three numbers', 'Use “Show” to change the chart']],
    students: ['Student list', 'Every student in the course. Find, filter and sort.', ['Type a name to find a student', 'Use “Show” and “Sort by”', 'Click “View” for details']],
  }[view];

  return (
    <AppShell title={head[0]} crumbs={head[1]}>
      <div className="stack">
        {head[2] && <HowTo id={`overview-${view}`} steps={head[2]} />}
        <CourseSlicer courseId={courseId} onSelect={setCourse} />
        {allowed && view === 'dashboard' ? <CourseDashboard key={courseId} courseId={courseId} /> : allowed ? <CourseView key={`${courseId}-${view}`} courseId={courseId} view={view} initialFilter={params.filter} /> : <AccessDenied courseId={courseId} onBack={() => setCourse(mine[0].id)} />}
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
  const c = useColors();
  const lmsFirst = trend.find((t) => t.lms != null)?.lms;
  const chg = (now, prev, unit = '', digits = 0) => (now == null || prev == null ? null : Math.abs(now - prev) < 0.05 ? 'Same as last week' : `${now > prev ? '↑' : '↓'} ${Math.abs(now - prev).toFixed(digits)}${unit} from last week`);
  const monitorN = rows.filter((r) => r.band === RiskBand.MONITOR).length;
  const unavailN = rows.filter((r) => r.band == null).length; // AF-05.3: no result, no band
  const missingN = rows.filter((r) => r.missing > 0).length;
  const lessActiveN = rows.filter((r) => r.lmsTrend != null && r.lmsTrend <= -0.1).length;
  const actGroups = [
    { name: 'Much less', key: (t) => t != null && t <= -0.3, color: c.concern },
    { name: 'Less', key: (t) => t != null && t > -0.3 && t <= -0.1, color: c.watch },
    { name: 'Same', key: (t) => t != null && t > -0.1 && t < 0.1, color: c.na },
    { name: 'More', key: (t) => t != null && t >= 0.1, color: c.ok },
    { name: 'No data', key: (t) => t == null, color: '#c4c8cf' },
  ].map((g) => ({ name: g.name, n: rows.filter((r) => g.key(r.lmsTrend)).length, color: g.color }));
  const week = liveWeek(courseId);
  const markByAssessment = ASSESSMENTS.filter((a) => a.week <= week).map((a) => {
    const marks = STUDENTS[courseId].map((st) => st.assessments.find((x) => x.id === a.id)?.mark).filter((m) => m != null);
    return { name: a.name, mark: marks.length ? Math.round(marks.reduce((x, y) => x + y, 0) / marks.length) : null };
  });
  const perWeek = (r) => r.lmsTotal / (r.lmsSeries.filter((w) => w.lms != null).length || 1);
  const actBins = [[0, 10], [10, 15], [15, 20], [20, 25], [25, 99]].map(([a, b]) => ({ name: b === 99 ? `${a}+` : `${a}–${b - 1}`, n: rows.filter((r) => perWeek(r) >= a && perWeek(r) < b).length }));

  return (
    <>
      {view === 'week' && <>
      <StatRow bp={['Card visuals · DAX [At-risk count], [Newly meets]', 'AC-22 · AC-23']}>
        <StatTile icon={UserCheck} label="Review suggested" value={k.atRisk} unit={`of ${k.students}`} ring={k.atRisk / k.students} ringColor={c.concern} ringCaption="of class" spark={trend.map((t) => t.atRisk)} sparkColor={c.concern}
          delta={k.atRiskPrev == null ? null : k.atRisk === k.atRiskPrev ? 'Same as last week' : `${k.atRisk > k.atRiskPrev ? '↑' : '↓'} ${Math.abs(k.atRisk - k.atRiskPrev)} from last week`} deltaGood={k.atRisk === k.atRiskPrev ? null : k.atRisk < k.atRiskPrev} />
        <StatTile icon={Sparkles} label="New this week" value={k.newlyMeets} unit="students" note="Flagged for the first time" ring={k.atRisk ? k.newlyMeets / k.atRisk : 0} ringColor={c.concern} ringCaption="of flagged" />
        <StatTile icon={Eye} label="Monitor" value={monitorN} unit="students" note="Keep an eye on" ring={monitorN / k.students} ringColor={c.watch} ringCaption="of class" />
        <StatTile icon={QIcon} label="Not enough data" value={unavailN} unit="students" note="No risk result yet" ring={unavailN / k.students} ringColor="#9ca3af" ringCaption="of class" />
      </StatRow>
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

      <div className="dash-row r-2-1">
        <ChartCard title="Flagged students, week by week" sub="Review suggested and Monitor after each weekly update" bp={['Stacked column chart by [Risk band]', 'AC-19 · AC-22']}><BandsByWeek courseId={courseId} c={c} /></ChartCard>
        <ChartCard title="This week’s risk results" sub={`${rows.filter((r) => r.score != null).length} of ${rows.length} students have a result`} bp={['Donut chart by [Risk band]', 'AC-19 · AC-21']}><BandDonut rows={rows} c={c} /></ChartCard>
      </div>
      <div className="dash-row r-2-1">
        <ChartCard title="Online activity by week: highest-risk students" sub="Actions per week. Darker = more active; “–” = no data received" bp={['Matrix visual with conditional formatting', 'AC-14 · AC-17']}><ActivityHeatmap rows={rows} courseId={courseId} /></ChartCard>
        <ChartCard title="Flagged students vs rest of class" sub="Each axis scored 0–100, higher is better" bp={['Radar chart (custom visual)', 'AC-13 · AC-14']}><GroupProfile rows={rows} c={c} /></ChartCard>
      </div>
      </>}

      {view === 'performance' && <>
      <StatRow bp={['Card visuals with sparklines · DAX measures', 'AC-13 · AC-14 · FR-13 · FR-14']}>
        <StatTile icon={GraduationCap} label="Average mark" value={fmtNum(k.avgMark, 0)} unit="/ 100" ring={k.avgMark / 100} ringColor={c.ok} ringCaption="of 100" spark={trend.map((t) => t.mark)} sparkColor={c.ok} delta={chg(k.avgMark, k.avgMarkPrev)} deltaGood={k.avgMark >= k.avgMarkPrev} />
        <StatTile icon={FileCheck2} label="Work handed in" value={fmtPct(k.submissionRate)} ring={k.submissionRate} ringColor={c.ok} ringCaption="handed in" spark={trend.map((t) => t.submission)} sparkColor={c.ok} delta={chg(k.submissionRate * 100, k.submissionRatePrev * 100, '%')} deltaGood={k.submissionRate >= k.submissionRatePrev} />
        <StatTile icon={MousePointerClick} label="Online activity" value={k.lmsPerStudent == null ? '—' : fmtNum(k.lmsPerStudent, 0)} unit="actions / student" ring={lmsFirst && k.lmsPerStudent ? k.lmsPerStudent / lmsFirst : null} ringColor={c.ok} ringCaption="vs week 1" spark={trend.map((t) => t.lms)} sparkColor={c.ok} delta={chg(k.lmsPerStudent, k.lmsPerStudentPrev)} deltaGood={k.lmsPerStudent >= k.lmsPerStudentPrev} />
        <StatTile icon={ListChecks} label="Assessments due" value={markByAssessment.length} unit={`of ${ASSESSMENTS.length}`} ring={markByAssessment.length / ASSESSMENTS.length} ringColor={c.ok} ringCaption="so far" note={`${missingN} students have missing work`} />
      </StatRow>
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
      <div className="dash-row r-3">
        <ChartCard title="Average mark by grade band" sub="Students per grade band, based on marks so far" bp={['Column chart, grade-band bins', 'AC-13']}><GradeBands rows={rows} c={c} /></ChartCard>
        <ChartCard title="Submissions by assessment" sub="On time, late and missing, for work due so far" bp={['Stacked bar chart by [Submission status]', 'AC-13']}><SubmissionsByAssessment courseId={courseId} c={c} /></ChartCard>
        <ChartCard title="Online activity and marks by risk group" sub="Students who are less active online also score lower" bp={['Butterfly (tornado) bar chart by [Risk band]', 'AC-14 · AC-17']}><MarkVsActivity rows={rows} c={c} /></ChartCard>
      </div>
      <div className="dash-row r-2-1">
        <ChartCard title="Average mark by assessment" sub="Class average for each piece of work marked so far" bp={['Column chart · DAX [Average mark] by assessment', 'AC-13']}>
          <SimpleBars c={c} data={markByAssessment} bars={[{ key: 'mark', label: 'Average mark', color: c.ok }]} yMax={100} height={210} />
        </ChartCard>
        <ChartCard title="How active students are online" sub="Students by average actions per week" bp={['Column chart, activity bins', 'AC-14']}>
          <SimpleBars c={c} data={actBins} bars={[{ key: 'n', label: 'Students', color: c.ok }]} height={210} />
        </ChartCard>
      </div>

      </>}

      {view === 'students' && <>
      <StatRow bp={['Card visuals · DAX measures', 'AC-15 · AC-16']}>
        <StatTile icon={Users} label="Students" value={k.students} unit="enrolled" ring={rows.filter((r) => r.score != null).length / k.students} ringColor={c.ok} ringCaption="have a result" />
        <StatTile icon={UserCheck} label="Review or Monitor" value={k.atRisk + monitorN} unit="students" ring={(k.atRisk + monitorN) / k.students} ringColor={c.concern} ringCaption="of class" note={`${k.atRisk} Review · ${monitorN} Monitor`} />
        <StatTile icon={FileWarning} label="Has missing work" value={missingN} unit="students" ring={missingN / k.students} ringColor={c.concern} ringCaption="of class" />
        <StatTile icon={TrendingDown} label="Less active online" value={lessActiveN} unit="students" ring={lessActiveN / k.students} ringColor={c.watch} ringCaption="of class" note="Compared with the first weeks" />
      </StatRow>
      <div className="dash-row r-3">
        <ChartCard title="Students by risk result" sub="This week" bp={['Donut chart by [Risk band]', 'AC-19']}><BandDonut rows={rows} c={c} /></ChartCard>
        <ChartCard title="Students by grade band" sub="Based on marks so far" bp={['Column chart, grade-band bins', 'AC-13']}><GradeBands rows={rows} c={c} /></ChartCard>
        <ChartCard title="Online activity since the first weeks" sub="Students by change in online activity" bp={['Column chart by [Activity trend group]', 'AC-14']}>
          <SimpleBars c={c} data={actGroups} bars={[{ key: 'n', label: 'Students', color: c.na }]} colorBy={(d) => d.color} height={210} />
        </ChartCard>
      </div>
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
          <span><RiskChip band={null} compact /> no result yet: not enough model inputs</span>
        </div>
      </Bp>
      </>}
      <p className="footnote">SAGE only highlights patterns. You decide what to do; it never contacts students.</p>
    </>
  );
}
