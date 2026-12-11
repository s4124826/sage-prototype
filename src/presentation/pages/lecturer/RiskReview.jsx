import { useState } from 'react';
import { CircleSlash, CheckCircle2, AlertTriangle, BookOpen } from 'lucide-react';
import { AppShell, useView } from '../../shell/AppShell.jsx';
import { Bp, RiskChip, useStore, Empty, Banner, HowTo, Pager, usePaged, fmtRisk } from '../../components/ui.jsx';
import { RiskHistogram, useColors } from '../../charts/charts.jsx';
import { StatTile, StatRow, ChartCard, SimpleBars, SimpleLine, pct } from '../../charts/kit.jsx';
import { BandsByWeek, BandDonut, GroupProfile, ModelGauge, ActivityHeatmap } from './Dashboard.jsx';
import { STUDENTS } from '../../../data/seed.js';
import { Gauge, TrendingUp, Sigma, ArrowUpRight } from 'lucide-react';
import { courseStudents, modelStatus, liveWeek, riskScoreOf } from '../../../data/measures.js';
import { authorisedCourses, canViewCourse } from '../../../iam/accessControl.js';
import { RiskBand, RESULT_UNAVAILABLE } from '../../../data/models.js';
import { dateInWeek } from '../../../data/seed.js';
import { navigate, useRoute } from '../../router.js';
import { CourseBar, AccessDenied } from './Overview.jsx';

export function RiskReview() {
  const s = useStore();
  const { params } = useRoute();
  const mine = authorisedCourses(s.session.user);
  const courseId = params.course || mine[0].id;
  const allowed = canViewCourse(s.session.user, courseId);
  const view = useView('risk');
  return (
    <AppShell title={view === 'spread' ? 'How results are spread' : 'Risk groups'} crumbs={view === 'spread' ? 'See the whole class at once, compared with the agreed thresholds' : 'An estimate of which students may need support, from the university’s prediction model'}>
      <div className="stack">
        {view === 'groups' && <HowTo id="risk" steps={['Click a group to see those students', 'Higher % = more likely to need support', 'Click “View” for the reasons']} />}
        <CourseBar courseId={courseId} onSelect={(id) => navigate('risk', { course: id, view })} allowed={allowed} />
        {allowed ? <RiskView key={`${courseId}-${view}`} courseId={courseId} view={view} /> : <AccessDenied courseId={courseId} trace="AF-05.1" onBack={() => navigate('risk', { course: mine[0].id })} />}
      </div>
    </AppShell>
  );
}

function RiskView({ courseId, view }) {
  const s = useStore();
  const [group, setGroup] = useState(null);
  const model = modelStatus();
  const week = liveWeek(courseId);
  const imp = s.riskImports[courseId]?.week === week ? s.riskImports[courseId] : null;
  // FR-18: scoring date and model version come from the imported CSV. The "model below target" demo
  // simulates a CSV from the beta model, so the model card's version is shown in that case.
  const scoredOn = imp?.scoringDate ?? dateInWeek(week, 2);
  const modelVersion = s.demo.modelBelow ? model.version : (imp?.modelVersion ?? model.version);
  const rows = courseStudents(courseId).map((r) => {
    const prev = riskScoreOf(r.student, week - 1);
    return { ...r, prev, change: r.score != null && prev != null ? r.score - prev : null };
  });
  const scored = rows.filter((r) => r.score != null);
  const GROUPS = [
    { key: 'review', band: RiskBand.REVIEW, label: RiskBand.REVIEW, hint: 'Worth checking in with' },
    { key: 'monitor', band: RiskBand.MONITOR, label: RiskBand.MONITOR, hint: 'Keep an eye on' },
    { key: 'none', band: RiskBand.NONE, label: RiskBand.NONE, hint: 'No concern right now' },
    // AF-05.3: not a risk group. These students have no result, so they get no classification.
    { key: 'unavailable', band: null, label: RESULT_UNAVAILABLE, hint: 'Not enough model inputs, so no risk group' },
  ].map((g) => ({ ...g, n: rows.filter((r) => r.band === g.band).length }));
  const active = GROUPS.find((g) => g.key === group);
  const list = rows.filter((r) => !active || r.band === active.band).sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  const paged = usePaged(list, 5, group || 'all');
  const c = useColors();
  const changes = [
    { name: 'Higher', n: rows.filter((r) => r.change != null && r.change > 0.04).length, color: c.concern },
    { name: 'About the same', n: rows.filter((r) => r.change != null && Math.abs(r.change) <= 0.04).length, color: c.na },
    { name: 'Lower', n: rows.filter((r) => r.change != null && r.change < -0.04).length, color: c.ok },
  ];
  const sc = scored.map((r) => r.score).sort((a, b) => a - b);
  const mean = sc.length ? sc.reduce((a, b) => a + b, 0) / sc.length : null;
  const median = sc.length ? sc[Math.floor(sc.length / 2)] : null;
  const byWeek = [];
  for (let w = 1; w <= week; w++) {
    const xs = STUDENTS[courseId].map((st) => riskScoreOf(st, w)).filter((x) => x != null);
    const flagged = STUDENTS[courseId].filter((st) => s.criteria.meets(riskScoreOf(st, w)));
    if (xs.length) byWeek.push({ name: `Wk ${w}`, avg: Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100), top: Math.round(Math.max(...xs) * 100), flagged: flagged.length });
  }

  if (!scored.length) {
    return (
      <Bp layer="presentation" tech="Predictive results page" trace="AF-05.2 · TC-06-04(b)" className="card">
        <Empty icon={CircleSlash} title="No risk results for this course yet">
          The latest update had no risk results for {courseId}. Marks and online activity are still on “My course”.
        </Empty>
      </Bp>
    );
  }

  return (
    <>
      <Bp layer="processing" tech="Risk-score CSV imported at dataset refresh (scoring date and model version from the file)" trace="AC-18 · FR-18 · TC-05-01 · AF-05.4" className="row" style={{ gap: 10 }}>
        {model.meets
          ? <span className="chip tone-good"><CheckCircle2 size={14} aria-hidden /> Results are reliable</span>
          : <span className="ribbon"><AlertTriangle size={14} aria-hidden /> Indicative only</span>}
        <span className="muted">Updated for week {week} · scored {scoredOn} · model {modelVersion} · {scored.length} of {rows.length} students have a result</span>
      </Bp>
      {model.indicative && (
        <Bp layer="external" tech="Model card from the external predictive model" trace="AC-21 · FR-21 · NFR-19 · AF-05.4 · TC-05-04">
          <Banner kind="warn" title="Indicative only">
            The prediction model is below the agreed quality target (recall {model.recall.toFixed(2)}, target at least 0.75; precision {model.precision.toFixed(2)}, target at least 0.60). Use these results for review only, and rely more on marks, online activity and what you know about your class.
          </Banner>
        </Bp>
      )}
      {imp?.skipped > 0 && (
        <Bp layer="processing" tech="Refresh import summary (state.riskImports)" trace="AC-20 · FR-20 · NFR-18 · TC-05-03">
          <Banner kind="info" title={`${imp.skipped} row${imp.skipped > 1 ? 's' : ''} in the risk-score file ${imp.skipped > 1 ? 'were' : 'was'} not used`}>
            {imp.imported} of {imp.total} rows in {imp.fileName} were matched to students in {courseId}.
            {imp.unmatched.length > 0 && <> Not matched: {imp.unmatched.map((u) => (u.reason === 'course' ? `${u.studentId} (course ${u.courseId})` : u.studentId)).join(', ')}, because {imp.unmatched.length > 1 ? 'these IDs are' : 'this ID is'} not in the course’s student information.</>}
            {imp.invalid.length > 0 && <> Unreadable score in row{imp.invalid.length > 1 ? 's' : ''} {imp.invalid.map((x) => x.row).join(', ')}.</>}
            {' '}These rows were left out, not attached to another student. The data team can check them.
          </Banner>
        </Bp>
      )}

      {view === 'groups' && <>
      <Bp layer="presentation" tech="Slicer by risk band (card buttons); students without a result are a separate status, not a band" trace="AC-19 · FR-19 · AF-05.3 · TC-05-02" className="grid g-4" role="group" aria-label="Filter by result">
        {GROUPS.map((g) => (
          <button key={g.key} className={`card group-card ${group === g.key ? 'on' : ''}`} aria-pressed={group === g.key} onClick={() => setGroup(group === g.key ? null : g.key)}>
            <RiskChip band={g.band} />
            <span className="big-number" style={{ fontSize: 32 }}>{g.n}</span>
            <span className="small muted">{g.hint}</span>
          </button>
        ))}
      </Bp>

      <div className="dash-row r-3">
        <ChartCard title="Flagged students, week by week" sub="Review suggested and Monitor after each update" bp={['Stacked column chart by [Risk band]', 'AC-19 · AC-22']}><BandsByWeek courseId={courseId} c={c} /></ChartCard>
        <ChartCard title="Change since last week" sub="Students whose chance went up, down or stayed the same" bp={['Column chart · DAX [Score change]', 'AC-20']}>
          <SimpleBars c={c} data={changes} bars={[{ key: 'n', label: 'Students', color: c.na }]} colorBy={(d) => d.color} height={230} />
        </ChartCard>
        <ChartCard title="This week’s results" sub={`${scored.length} of ${rows.length} students have a result`} bp={['Donut chart by [Risk band]', 'AC-19 · AC-21']}><BandDonut rows={rows} c={c} /></ChartCard>
      </div>

      <Bp layer="presentation" tech="Table visual with data bars, drillthrough" trace="AC-19 · AC-20 · FR-19 · FR-20 · TC-05-02 · TC-05-03" className="card flush">
        <div className="row" style={{ padding: '20px 22px 14px' }}>
          <h2 className="card-title">{active ? active.label : 'All students'}</h2>
          <span className="muted">{list.length} student{list.length === 1 ? '' : 's'} · most likely to need support first</span>
          <span className="spacer" />
          {active && <button className="btn sm" onClick={() => setGroup(null)}>Show all students</button>}
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Student</th>
                <th>Chance of needing support</th>
                <th>Result</th>
                <th>Since last week</th>
                <th><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              {paged.rows.map((r) => (
                <tr key={r.id}>
                  <td><div className="name-cell"><strong>{r.name}</strong><span className="id">{r.id}</span></div></td>
                  <td style={{ minWidth: 190 }}>
                    {r.score == null ? <span className="muted">No result (not enough model inputs)</span> : (
                      <div className="bar-cell">
                        <div className="bar-track"><div className="bar-fill" style={{ width: `${r.score * 100}%`, background: r.meets ? 'var(--concern)' : r.band === RiskBand.MONITOR ? 'var(--watch)' : 'var(--na)' }} /></div>
                        <strong style={{ width: 40, textAlign: 'right' }}>{fmtRisk(r.score)}</strong>
                      </div>
                    )}
                  </td>
                  <td><RiskChip band={r.band} compact /></td>
                  <td>
                    {r.change == null ? <span className="muted">—</span>
                      : r.change > 0.04 ? <span className="t-concern">↑ Higher</span>
                      : r.change < -0.04 ? <span className="t-good">↓ Lower</span>
                      : <span className="muted">About the same</span>}
                  </td>
                  <td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => navigate('student', { course: courseId, id: r.id })} aria-label={`View ${r.name}`}>View</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager paged={paged} />
      </Bp>

      <div className="human-note">
        <BookOpen size={18} aria-hidden style={{ flex: 'none' }} />
        <span>The percentage is an estimate, not a grade. Students are grouped using thresholds agreed by the university ({fmtRisk(s.criteria.reviewThreshold)} and above = Review suggested, {fmtRisk(s.criteria.monitorThreshold)} and above = Monitor).</span>
      </div>

      </>}

      {view === 'spread' && (<>
        <StatRow bp={['Card visuals · DAX statistics on [Risk score]', 'AC-19']}>
          <StatTile icon={Sigma} label="Average chance" value={pct(mean)} note="Across the whole class" ring={mean} ringColor={c.ok} ringCaption="average" spark={byWeek.map((b) => b.avg)} sparkColor={c.ok} />
          <StatTile icon={Gauge} label="Middle student" value={pct(median)} note="Half the class is below this" ring={median} ringColor={c.ok} ringCaption="median" />
          <StatTile icon={ArrowUpRight} label="Highest chance" value={pct(sc[sc.length - 1])} note={rows.find((r) => r.score === sc[sc.length - 1])?.name} ring={sc[sc.length - 1]} ringColor={c.concern} ringCaption="highest" spark={byWeek.map((b) => b.top)} sparkColor={c.concern} />
          <StatTile icon={TrendingUp} label={`At or above ${pct(s.criteria.monitorThreshold)}`} value={scored.filter((r) => r.score >= s.criteria.monitorThreshold).length} unit="students" ring={scored.filter((r) => r.score >= s.criteria.monitorThreshold).length / scored.length} ringColor={c.watch} ringCaption="of class" />
        </StatRow>
        <div className="grid g-main" style={{ alignItems: 'start' }}>
          <Bp layer="presentation" tech="Column chart with constant lines from criteria parameters" trace="AC-19 · NFR-26" className="card">
            <div className="card-head"><div><h2 className="card-title">Students by chance of needing support</h2><p className="card-sub">Each bar counts the students in that range</p></div></div>
            <RiskHistogram scores={scored.map((r) => r.score)} review={s.criteria.reviewThreshold} monitor={s.criteria.monitorThreshold} />
          </Bp>
          <div className="card brief">
            <h3>How to read this</h3>
            <ol>
              <li><span>Most students should sit on the <strong>left</strong> (low chance).</span></li>
              <li><span>Bars right of the <strong>{fmtRisk(s.criteria.monitorThreshold)}</strong> line are “Monitor”.</span></li>
              <li><span>Bars right of the <strong>{fmtRisk(s.criteria.reviewThreshold)}</strong> line are “Review suggested”.</span></li>
            </ol>
            <button className="btn" style={{ marginTop: 14 }} onClick={() => navigate('risk', { course: courseId, view: 'groups' })}>See the students in each group</button>
            <div className="meta">Model {model.version} · week {week}</div>
          </div>
        </div>
        <div className="dash-row r-3">
          <ChartCard title="Average and highest chance, week by week" sub="Percent, for the whole class" bp={['Line chart · DAX [Average score], [Max score]', 'AC-19 · AC-20']}>
            <SimpleLine c={c} data={byWeek} lines={[{ key: 'top', label: 'Highest', color: c.concern }, { key: 'avg', label: 'Average', color: c.ok }]} domain={[0, 100]} valueFmt={(v) => `${v}%`} height={220} />
          </ChartCard>
          <ChartCard title="Flagged students vs rest of class" sub="Each axis scored 0–100, higher is better" bp={['Radar chart (custom visual)', 'AC-13 · AC-14']}><GroupProfile rows={rows} c={c} /></ChartCard>
          <ChartCard title="Prediction model reliability" sub="Checked against the agreed targets" bp={['Gauge visual from model card', 'NFR-19 · AF-05.4']}><ModelGauge c={c} /></ChartCard>
        </div>
        <ChartCard title="Online activity by week: highest-risk students" sub="Actions per week. Darker = more active; “–” = no data received" bp={['Matrix visual with conditional formatting', 'AC-14 · AC-17']}><ActivityHeatmap rows={rows} courseId={courseId} /></ChartCard>
      </>)}
    </>
  );
}
