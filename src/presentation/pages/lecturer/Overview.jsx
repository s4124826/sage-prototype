import { useMemo, useState } from 'react';
import { Lock, Sparkles, Search, ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, Users, ClipboardCheck, MousePointerClick, GraduationCap, Filter, X, CircleSlash, PartyPopper, ChevronRight, Download } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, Banner, RiskChip, useStore, Empty, Sparkline, Delta, fmtNum, fmtPct, fmtAgo } from '../../components/ui.jsx';
import { TrendChart, INDICATORS } from '../../charts/charts.jsx';
import { courseKpis, courseStudents, weeklyTrend, weeklyBrief, liveWeek, modelStatus } from '../../../data/measures.js';
import { authorisedCourses, canViewCourse } from '../../../iam/accessControl.js';
import { COURSES } from '../../../data/seed.js';
import { RiskBand } from '../../../data/models.js';
import { navigate, useRoute } from '../../router.js';
import { store } from '../../../data/dataStore.js';

export function CourseSlicer({ courseId, onSelect }) {
  const s = useStore();
  return (
    <Bp layer="iam" tech="Course slicer filtered by row-level security" trace="AC-15 · FR-15 · NFR-06" className="slicer" role="group" aria-label="Course">
      {COURSES.map((c) => {
        const ok = canViewCourse(s.session.user, c.id);
        return (
          <button key={c.id} aria-pressed={courseId === c.id} onClick={() => onSelect(c.id)} title={ok ? c.name : 'Not assigned to you'}>
            {!ok && <Lock size={13} className="lock" aria-hidden />}{c.id}<span className="hide-sm muted" style={{ fontWeight: 500 }}>· {c.name}</span>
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
      <Empty icon={Lock} title={`${c.id} ${c.name} is not assigned to you`}
        action={<button className="btn primary" onClick={onBack}>Open one of your courses</button>}>
        SAGE only shows students in courses you coordinate, so no data from this course was loaded. If you should have access, ask an IT / Data Administrator to update your course assignment.
      </Empty>
    </Bp>
  );
}

const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  avgMark: (a, b) => (a.avgMark ?? -1) - (b.avgMark ?? -1),
  submissionRate: (a, b) => (a.submissionRate ?? -1) - (b.submissionRate ?? -1),
  lmsCurrent: (a, b) => (a.lmsCurrent ?? -1) - (b.lmsCurrent ?? -1),
  lmsTrend: (a, b) => (a.lmsTrend ?? 0) - (b.lmsTrend ?? 0),
  score: (a, b) => (a.score ?? -1) - (b.score ?? -1),
};

export function Overview() {
  const s = useStore();
  const { params } = useRoute();
  const user = s.session.user;
  const mine = authorisedCourses(user);
  const courseId = params.course || mine[0].id;
  const allowed = canViewCourse(user, courseId);
  const setCourse = (id) => navigate('overview', { course: id });

  return (
    <AppShell title="Academic performance & engagement" crumbs="Course dashboard · UC-04">
      <div className="stack">
        <div className="row">
          <CourseSlicer courseId={courseId} onSelect={setCourse} />
          <span className="spacer" />
          {allowed && <span className="pill">Data to week {liveWeek(courseId)} · semester 2026C</span>}
        </div>
        {allowed ? <CourseView key={courseId} courseId={courseId} initialFilter={params.filter} /> : <AccessDenied courseId={courseId} onBack={() => setCourse(mine[0].id)} />}
      </div>
    </AppShell>
  );
}

function CourseView({ courseId, initialFilter }) {
  const s = useStore();
  const [indicator, setIndicator] = useState('lms');
  const [query, setQuery] = useState('');
  const [bands, setBands] = useState(initialFilter === 'atrisk' ? [RiskBand.REVIEW] : []);
  const [missingOnly, setMissingOnly] = useState(false);
  const [lowLms, setLowLms] = useState(false);
  const [sort, setSort] = useState({ key: initialFilter === 'atrisk' ? 'score' : 'name', dir: initialFilter === 'atrisk' ? 'desc' : 'asc' });
  const [hover, setHover] = useState(null);

  const k = courseKpis(courseId);
  const trend = weeklyTrend(courseId);
  const brief = weeklyBrief(courseId);
  const rows = courseStudents(courseId);
  const model = modelStatus();
  const noResults = rows.every((r) => r.score == null);
  const atRisk = rows.filter((r) => r.meets).sort((a, b) => b.score - a.score);
  const medLms = useMemo(() => {
    const xs = rows.map((r) => r.lmsCurrent).filter((x) => x != null).sort((a, b) => a - b);
    return xs.length ? xs[Math.floor(xs.length / 2)] : null;
  }, [rows]);

  const filtered = rows
    .filter((r) => !query || r.name.toLowerCase().includes(query.toLowerCase()) || r.id.includes(query.toLowerCase()))
    .filter((r) => !bands.length || bands.includes(r.band))
    .filter((r) => !missingOnly || r.missing > 0)
    .filter((r) => !lowLms || (r.lmsCurrent != null && medLms != null && r.lmsCurrent < medLms * 0.6))
    .sort((a, b) => (sort.dir === 'asc' ? 1 : -1) * SORTS[sort.key](a, b));
  const activeFilters = bands.length + (missingOnly ? 1 : 0) + (lowLms ? 1 : 0) + (query ? 1 : 0);
  const clearFilters = () => { setBands([]); setMissingOnly(false); setLowLms(false); setQuery(''); };
  const toggleBand = (b) => setBands((xs) => (xs.includes(b) ? xs.filter((x) => x !== b) : [...xs, b]));
  const sortBy = (key) => setSort((st) => ({ key, dir: st.key === key && st.dir === 'desc' ? 'asc' : st.key === key ? 'desc' : key === 'name' ? 'asc' : 'desc' }));
  const showAtRisk = () => { setBands([RiskBand.REVIEW]); setSort({ key: 'score', dir: 'desc' }); document.getElementById('student-table')?.scrollIntoView({ behavior: 'smooth' }); };
  const open = (id) => navigate('student', { course: courseId, id });

  const SortTh = ({ k: key, children, num }) => {
    const Icon = sort.key !== key ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
    return (
      <th className={num ? 'num' : ''} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button className="th-btn" onClick={() => sortBy(key)}>{children}<Icon size={12} aria-hidden /></button>
      </th>
    );
  };

  return (
    <>
      <Bp layer="presentation" tech="Card visual with dynamic text from DAX measures" trace="US-04 business value · Few: summarise & show exceptions" note="Generated from measures, so it works on a Pro licence without Copilot." className="brief">
        <div className="brief-icon"><Sparkles size={22} aria-hidden /></div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <h3>Your week {k.week} brief</h3>
          <ol>
            {brief.map((b) => <li key={b.key}>{b.strong && <strong>{b.strong} </strong>}{b.text}</li>)}
          </ol>
          <div className="meta">Updated with live version {s.liveVersion} · {fmtAgo(s.versions.find((v) => v.version === s.liveVersion).publishedAt)}</div>
        </div>
      </Bp>

      <div className="grid g-4">
        <Bp layer="presentation" tech="Card visual · DAX [Average mark]" trace="AC-13 · FR-13" className="card kpi">
          <span className="kpi-label"><GraduationCap size={15} aria-hidden /> Average mark to date</span>
          <span className="kpi-value">{fmtNum(k.avgMark, 1)}<span className="unit">/100</span></span>
          <Delta now={k.avgMark} prev={k.avgMarkPrev} />
        </Bp>
        <Bp layer="presentation" tech="Card visual · DAX [Submission rate]" trace="AC-13 · FR-13" className="card kpi">
          <span className="kpi-label"><ClipboardCheck size={15} aria-hidden /> Submission rate</span>
          <span className="kpi-value">{fmtPct(k.submissionRate)}</span>
          <Delta now={k.submissionRate} prev={k.submissionRatePrev} pct />
        </Bp>
        <Bp layer="presentation" tech="Card visual · DAX [LMS per student]" trace="AC-14 · FR-14 · AF-04.2" className="card kpi">
          <span className="kpi-label"><MousePointerClick size={15} aria-hidden /> LMS actions / student · wk {k.week}</span>
          {k.lmsPerStudent == null ? <span className="kpi-value" style={{ fontSize: 18 }}>Data unavailable</span> : <span className="kpi-value">{fmtNum(k.lmsPerStudent, 1)}</span>}
          <Delta now={k.lmsPerStudent} prev={k.lmsPerStudentPrev} />
        </Bp>
        <Bp layer="presentation" tech="Card visual · DAX [At-risk count] (pinned for data alerts)" trace="AC-22 · FR-22 (merged into UC-04)" className="card kpi accent">
          <span className="kpi-label"><AlertTriangle size={15} aria-hidden /> Meet agreed risk criteria</span>
          {noResults ? <span className="kpi-value" style={{ fontSize: 18 }}>Unavailable</span> : <span className="kpi-value">{k.atRisk}<span className="unit">of {k.students}</span></span>}
          {!noResults && <span className="kpi-delta" style={{ color: k.newlyMeets ? 'var(--concern-text)' : 'var(--muted)' }}>{k.newlyMeets ? `▲ ${k.newlyMeets} new since last refresh` : 'No new students since last refresh'}</span>}
        </Bp>
      </div>

      <div className="grid g-main">
        <Bp layer="presentation" tech="Combo chart + field parameter (indicator selector)" trace="AC-17 · FR-17 · TC-04-05" className="card">
          <div className="card-head" style={{ flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 200 }}>
              <h2 className="card-title">Class trend by week</h2>
              <p className="card-sub">{INDICATORS[indicator].help}</p>
            </div>
            <div className="slicer" role="group" aria-label="Indicator">
              {Object.entries(INDICATORS).map(([key, ind]) => <button key={key} aria-pressed={indicator === key} onClick={() => setIndicator(key)}>{ind.label}</button>)}
            </div>
          </div>
          <TrendChart data={trend} indicator={indicator} />
          {trend.some((t) => t.lmsMissing) && indicator === 'lms' && (
            <p className="tiny muted" style={{ margin: '4px 0 0' }}>Hatched week: LMS data was not supplied for that period, so it is shown as unavailable rather than zero (AF-04.2).</p>
          )}
        </Bp>

        <Bp layer="presentation" tech="Table visual filtered by [Meets agreed criteria]" trace="AC-22–AC-25 · FR-22–FR-25 (merged into UC-04)" note="Students are described as ‘Review suggested’, never ‘failing’ — the list prompts a conversation, not a decision." className="card">
          <div className="card-head">
            <div style={{ flex: 1 }}>
              <h2 className="card-title">Students meeting the agreed risk criteria</h2>
              <p className="card-sub">Risk score ≥ {s.criteria.reviewThreshold.toFixed(2)} · criteria set by administrators</p>
            </div>
            {model.indicative && !noResults && <span className="ribbon">Indicative only</span>}
          </div>
          {noResults ? (
            <Empty icon={CircleSlash} title="At-risk list unavailable">No usable predictive results were included in the latest refresh, so SAGE cannot identify students this week. The academic and LMS data on this page is still current.</Empty>
          ) : atRisk.length === 0 ? (
            <Empty icon={PartyPopper} title="No students meet the agreed criteria">Every assessed student is below the review threshold this week. Keep an eye on the Monitor group in the table below.</Empty>
          ) : (
            <>
              <div style={{ display: 'grid', gap: 6 }}>
                {atRisk.slice(0, 6).map((r) => (
                  <button key={r.id} className="sample" onClick={() => open(r.id)} aria-label={`${r.name}, ${r.id}, risk score ${r.score.toFixed(2)}. Open details`}>
                    <div className="avatar" style={{ width: 30, height: 30, fontSize: 11, background: 'var(--concern-soft)', color: 'var(--concern-text)' }} aria-hidden>{r.name.split(' ').slice(-1)[0][0]}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{r.name} {r.newlyMeets && <span className="chip tone-concern" style={{ marginLeft: 4, fontSize: 10.5, padding: '0 6px' }}>New</span>}</div>
                      <div className="tiny muted">{r.id} · {courseId} · {r.missing ? `${r.missing} missing · ` : ''}LMS {r.lmsTrend != null ? `${Math.round(r.lmsTrend * 100)}%` : '—'}</div>
                    </div>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--concern-text)' }}>{r.score.toFixed(2)}</span>
                    <ChevronRight size={16} aria-hidden className="muted" />
                  </button>
                ))}
              </div>
              <button className="btn sm" style={{ marginTop: 10, width: '100%' }} onClick={showAtRisk}><Filter size={14} aria-hidden /> Show all {atRisk.length} in the student table</button>
            </>
          )}
        </Bp>
      </div>

      <Bp id="student-table" layer="presentation" tech="Table visual + slicers, drillthrough to student page, report page tooltip" trace="AC-15 · AC-16 · FR-15 · FR-16 · TC-04-04" className="card flush">
        <div style={{ padding: '14px 18px', display: 'grid', gap: 10 }}>
          <div className="row">
            <Users size={18} aria-hidden />
            <h2 className="card-title">Students</h2>
            <span className="small muted" aria-live="polite">Showing {filtered.length} of {rows.length}</span>
            <span className="spacer" />
            <button className="btn sm ghost" onClick={() => store.toast('info', 'Export to PDF', 'In Power BI this uses File › Export › PDF. Exports respect row-level security.')}><Download size={14} aria-hidden /> Export</button>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <label className="input row" style={{ gap: 6, padding: '0 10px', flex: '1 1 220px', maxWidth: 320 }}>
              <Search size={15} aria-hidden className="muted" />
              <input aria-label="Search students by name or ID" placeholder="Search name or student ID" value={query} onChange={(e) => setQuery(e.target.value)} style={{ border: 0, outline: 0, background: 'transparent', flex: 1, minHeight: 32 }} />
            </label>
            {[RiskBand.REVIEW, RiskBand.MONITOR, RiskBand.NONE, RiskBand.UNAVAILABLE].map((b) => (
              <button key={b} className="btn sm" aria-pressed={bands.includes(b)} onClick={() => toggleBand(b)} style={bands.includes(b) ? { borderColor: 'var(--ink)', background: 'var(--surface-3)' } : null}>
                <RiskChip band={b} compact />
              </button>
            ))}
            <button className="btn sm" aria-pressed={missingOnly} onClick={() => setMissingOnly((v) => !v)} style={missingOnly ? { borderColor: 'var(--ink)', background: 'var(--surface-3)' } : null}>Has missing work</button>
            <button className="btn sm" aria-pressed={lowLms} onClick={() => setLowLms((v) => !v)} style={lowLms ? { borderColor: 'var(--ink)', background: 'var(--surface-3)' } : null}>LMS well below median</button>
            {activeFilters > 0 && <button className="btn sm ghost" onClick={clearFilters}><X size={14} aria-hidden /> Clear {activeFilters}</button>}
          </div>
        </div>
        {filtered.length === 0 ? (
          <Empty icon={Filter} title="No students match these filters" action={<button className="btn sm" onClick={clearFilters}>Clear filters</button>}>Try removing a filter or searching for a different name.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <SortTh k="name">Student</SortTh>
                  <SortTh k="avgMark" num>Avg mark</SortTh>
                  <SortTh k="submissionRate">Submitted</SortTh>
                  <SortTh k="lmsCurrent" num>LMS wk {k.week}</SortTh>
                  <SortTh k="lmsTrend">LMS trend</SortTh>
                  <SortTh k="score">Risk result</SortTh>
                  <th><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="clickable" tabIndex={0} onClick={() => open(r.id)} onKeyDown={(e) => e.key === 'Enter' && open(r.id)} aria-label={`${r.name}. Open student details`}>
                    <td onMouseEnter={(e) => setHover({ r, rect: e.currentTarget.getBoundingClientRect() })} onMouseLeave={() => setHover(null)}>
                      <div className="name-cell"><strong>{r.name}</strong><span className="id">{r.id} · {r.program}</span></div>
                    </td>
                    <td className="num">{r.avgMark == null ? <span className="muted">—</span> : Math.round(r.avgMark)}</td>
                    <td>
                      <div className="bar-cell">
                        <div className="bar-track"><div className="bar-fill" style={{ width: `${(r.submissionRate ?? 0) * 100}%`, background: r.missing ? 'var(--concern)' : undefined }} /></div>
                        <span className="small" style={{ width: 38, textAlign: 'right' }}>{fmtPct(r.submissionRate)}</span>
                      </div>
                    </td>
                    <td className="num">{r.lmsCurrent ?? <span className="muted" title="Data unavailable">n/a</span>}</td>
                    <td><Sparkline values={r.lmsSeries.map((w) => w.lms)} label={`LMS activity by week for ${r.name}`} color={r.lmsTrend != null && r.lmsTrend <= -0.3 ? 'var(--concern)' : 'var(--primary)'} /></td>
                    <td>
                      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                        <RiskChip band={r.band} compact />
                        {r.score != null && <span className="mono muted">{r.score.toFixed(2)}</span>}
                      </div>
                    </td>
                    <td><ChevronRight size={16} aria-hidden className="muted" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bp>
      {hover && <TooltipPage r={hover.r} rect={hover.rect} />}
      <Banner kind="info" title="Decision support only">
        SAGE highlights patterns for your professional review. It does not contact students or make academic, progression or enrolment decisions (C-02).
      </Banner>
    </>
  );
}

/** Power BI report page tooltip (320×240): mini profile on hover. */
function TooltipPage({ r, rect }) {
  const top = Math.min(rect.bottom + 6, window.innerHeight - 250);
  return (
    <div className="tt-page" style={{ position: 'fixed', left: rect.left + 12, top, zIndex: 40, pointerEvents: 'none' }} role="tooltip">
      <div className="row" style={{ justifyContent: 'space-between' }}><strong>{r.name}</strong><RiskChip band={r.band} compact /></div>
      <div className="tiny muted">{r.id} · {r.program} · cohort {r.student.cohort}</div>
      <hr className="divider" style={{ margin: '8px 0' }} />
      <div className="grid g-3" style={{ gap: 6 }}>
        <div><div className="tiny muted">Avg mark</div><strong>{r.avgMark == null ? '—' : Math.round(r.avgMark)}</strong></div>
        <div><div className="tiny muted">Missing</div><strong>{r.missing}</strong></div>
        <div><div className="tiny muted">Last LMS</div><strong className="small">{r.lastAccess.slice(5)}</strong></div>
      </div>
      <div style={{ marginTop: 8 }}><Sparkline values={r.lmsSeries.map((w) => w.lms)} width={290} height={46} /></div>
      <div className="tiny muted">Click the row to open the full student page</div>
    </div>
  );
}
