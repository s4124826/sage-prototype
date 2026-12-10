import { useState } from 'react';
import { Upload, ShieldCheck, Merge, Cpu, RefreshCw, Check, AlertTriangle, Loader2, CheckCircle2, Circle, LifeBuoy, History, XCircle, Users, Link2, Unlink } from 'lucide-react';
import { AppShell, useView } from '../../shell/AppShell.jsx';
import { StatTile, StatRow, ChartCard, SimpleBars, SimpleDonut, pct } from '../../charts/kit.jsx';
import { useColors } from '../../charts/charts.jsx';
import { FilesByCourse, FirstTryLine, IssuesByType, RefreshRuns, fileCounts, qualityHistory } from './adminCharts.jsx';
import { FileCheck2, CircleDot, Layers3, Timer, UsersRound, Link as LinkIcon, Unlink as UnlinkIcon, Percent, Bell as BellIcon } from 'lucide-react';
import { Bp, Banner, FileStatusChip, useStore, fmtAgo, fmtDateTime } from '../../components/ui.jsx';
import { store } from '../../../data/dataStore.js';
import { COURSES, CURRENT_WEEK } from '../../../data/seed.js';
import { STUDENT_DATASETS, typeByKey } from '../../../ingestion/datasetTypes.js';
import { FileStatus } from '../../../data/models.js';
import { consolidate, runRefresh } from '../../../processing/pipelineServices.js';
import { navigate, useRoute } from '../../router.js';

const STATIONS = [
  { key: 'upload', label: 'Upload', icon: Upload, layer: 'Ingestion' },
  { key: 'validate', label: 'Check', icon: ShieldCheck, layer: 'Processing' },
  { key: 'consolidate', label: 'Combine', icon: Merge, layer: 'Processing' },
  { key: 'score', label: 'Score', icon: Cpu, layer: 'External', external: true },
  { key: 'refresh', label: 'Publish', icon: RefreshCw, layer: 'Data → Presentation' },
];

function courseProgress(courseId) {
  const latest = STUDENT_DATASETS.map((t) => store.latestFile(courseId, CURRENT_WEEK, t));
  const uploaded = latest.every(Boolean);
  const anyBad = latest.some((f) => f?.status === FileStatus.REQUIRES_CORRECTION);
  const validated = store.studentDatasetsPassed(courseId, CURRENT_WEEK);
  const consolidated = store.state.consolidations[courseId]?.week === CURRENT_WEEK;
  const risk = store.latestFile(courseId, CURRENT_WEEK, 'risk_scores');
  const scored = risk?.status === FileStatus.PASSED;
  const live = store.courseWeek(courseId) === CURRENT_WEEK;
  const st = {
    upload: uploaded ? 'done' : 'current',
    validate: validated ? 'done' : anyBad ? 'blocked' : uploaded ? 'current' : 'todo',
    consolidate: consolidated ? 'done' : validated ? 'current' : 'todo',
    score: scored ? 'done' : risk?.status === FileStatus.REQUIRES_CORRECTION ? 'blocked' : consolidated ? 'current' : 'todo',
    refresh: live ? 'done' : scored && consolidated ? 'current' : 'todo',
  };
  const next = STATIONS.find((s) => st[s.key] !== 'done');
  return { st, next, risk, latest };
}

const STATE_TEXT = { done: 'Done', current: 'Next step', blocked: 'Needs correction', todo: 'Waiting' };

export function Pipeline() {
  const s = useStore();
  const { params } = useRoute();
  const view = useView('pipeline');
  const [courseId, setCourseId] = useState(params.course || 'ISYS2101');
  const live = s.versions.find((v) => v.version === s.liveVersion);
  const c = useColors();
  const fc = fileCounts(s);
  const upToDate = COURSES.filter((co) => live?.courseWeeks[co.id] === CURRENT_WEEK).length;
  const qh = qualityHistory(s);
  const cons = COURSES.map((co) => s.consolidations[co.id]).filter(Boolean);
  const matched = cons.reduce((a, x) => a + x.matchedStudents, 0);
  const linked = cons.reduce((a, x) => a + x.linkedRecords, 0);
  const unmatched = cons.reduce((a, x) => a + x.unmatched.length, 0);
  const runs = s.refreshHistory;
  const okRuns = runs.filter((r) => r.ok);
  const lastRun = runs[runs.length - 1];
  const readyToPublish = COURSES.map((co) => ({ co, ready: s.consolidations[co.id]?.week === CURRENT_WEEK }));
  const head = {
    progress: ['Progress by course', `Week ${CURRENT_WEEK}: where each course is, from upload to the lecturer dashboard`],
    combine: ['Combine files', 'Join the five checked files into one view per course'],
    publish: ['Publish update', 'Send the checked data to lecturers and trigger their alerts'],
  }[view];

  const openStation = (cid, key) => {
    setCourseId(cid);
    if (key === 'upload') navigate('library');
    else if (key === 'validate') navigate('validation');
    else if (key === 'score') navigate('library');
    else navigate('pipeline', { view: key === 'consolidate' ? 'combine' : 'publish', course: cid });
  };

  return (
    <AppShell title={head[0]} crumbs={head[1]}>
      <div className="stack">
        {view === 'progress' && <StatRow bp={['Card visuals · SharePoint status counts', 'AC-08 · AC-12 · NFR-15']}>
          <StatTile icon={FileCheck2} label="Files passed this week" value={fc.passed} unit={`of ${fc.total}`} ring={fc.passed / fc.total} ringColor={c.good} ringCaption="passed" spark={qh.map((h) => h.uploads)} sparkColor={c.ok} sparkLabel="Uploads by week" />
          <StatTile icon={CircleDot} label="Still to do" value={fc.pending + fc.fix + fc.missing} unit="files" note={`${fc.missing} not uploaded · ${fc.fix} to fix · ${fc.pending} waiting`} ring={(fc.pending + fc.fix + fc.missing) / fc.total} ringColor={c.watch} ringCaption="of files" />
          <StatTile icon={Layers3} label="Courses up to date" value={upToDate} unit={`of ${COURSES.length}`} ring={upToDate / COURSES.length} ringColor={c.ok} ringCaption={`week ${CURRENT_WEEK}`} note="Lecturers see this week’s data" />
          <StatTile icon={Timer} label="Lecturers see" value={`v${s.liveVersion}`} note={live ? `Published ${fmtDateTime(live.publishedAt)}` : ''} />
        </StatRow>}
        {view === 'progress' && <Bp layer="processing" tech="Layered flow: SharePoint → Power Query → semantic model → report" trace="UC-01 → UC-03 → UC-05 · Section 2.1.2" note="The metro line is the Layered Architecture drawn as a working screen: each station is a layer boundary." className="card">
          <div className="card-head">
            <div>
              <p className="card-sub" style={{ marginTop: 0 }}>Click a step to open it. The dashed step runs outside SAGE.</p>
            </div>
          </div>
          <div className="metro" style={{ gridTemplateColumns: '170px repeat(5, minmax(0, 1fr))' }} role="table" aria-label="Pipeline status by course">
            <div role="row" style={{ display: 'contents' }}>
              <div className="metro-head" role="columnheader" style={{ textAlign: 'left' }}>Course</div>
              {STATIONS.map((st) => (
                <div key={st.key} className={`metro-head ${st.external ? 'external' : ''}`} role="columnheader">{st.label}{s.blueprint && <div className="tiny muted" style={{ fontWeight: 500 }}>{st.layer}</div>}</div>
              ))}
            </div>
            {COURSES.map((c) => {
              const p = courseProgress(c.id);
              return (
                <div role="row" key={c.id} style={{ display: 'contents' }}>
                  <div className="metro-course" role="rowheader">{c.id}<span className="muted">{p.next ? `Next: ${p.next.label}` : 'Up to date · live'}</span></div>
                  {STATIONS.map((st, i) => {
                    const state = p.st[st.key];
                    const segDone = state === 'done';
                    const Icon = state === 'done' ? Check : state === 'blocked' ? AlertTriangle : st.icon;
                    return (
                      <div role="cell" key={st.key} className={`metro-cell ${i === 0 ? 'first' : ''} ${i === STATIONS.length - 1 ? 'last' : ''} ${segDone ? 'done' : ''} ${st.external ? 'external' : ''}`}>
                        <button className={`station ${state}`} onClick={() => openStation(c.id, st.key)} aria-label={`${c.id} ${st.label}: ${STATE_TEXT[state]}`}>
                          <Icon size={16} aria-hidden />
                        </button>
                        {(state === 'current' || state === 'blocked') && <span className={`station-label ${state}`}>{STATE_TEXT[state]}</span>}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Bp>}

        {view !== 'combine' && <Bp layer="data" tech="Last valid published dataset (C-05)" trace="NFR-15 · AF-03.3" className="safety-net">
          <LifeBuoy size={22} color="var(--good-text)" aria-hidden />
          <div style={{ flex: 1 }}>
            <strong>Lecturers are seeing version {s.liveVersion}</strong>
            <div className="small muted">Published {live ? fmtDateTime(live.publishedAt) : ''}. It stays live until a new update succeeds.</div>
          </div>
        </Bp>}

        {view === 'progress' && (
          <div className="dash-row r-3">
            <ChartCard title="This week’s files by course" sub={`Six files per course, week ${CURRENT_WEEK}`} bp={['Stacked bar chart by [Status]', 'AC-08', 'ingestion']}><FilesByCourse c={c} s={s} /></ChartCard>
            <ChartCard title="Files that passed the first check" sub="Percent of files with no problems on first upload" bp={['Line chart · DAX [First-time pass rate]', 'AC-05 · AC-07', 'processing']}><FirstTryLine c={c} s={s} /></ChartCard>
            <ChartCard title="Problems found, all weeks" sub="By type of check" bp={['Bar chart by [Issue type]', 'AC-05 · AC-06', 'processing']}><IssuesByType c={c} s={s} /></ChartCard>
          </div>
        )}

        {view === 'combine' && <>
          <StatRow bp={['Card visuals · consolidation results', 'AC-10 · AC-11 · AF-03.2']}>
            <StatTile icon={UsersRound} label="Students matched" value={matched} unit="all courses" ring={1} ringColor={c.good} ringCaption="matched" />
            <StatTile icon={LinkIcon} label="Records linked" value={linked.toLocaleString()} note="Across the five files" />
            <StatTile icon={UnlinkIcon} label="Records left out" value={unmatched} unit="unmatched" note="Need checking with Student Records" ring={unmatched / (linked + unmatched)} ringColor={c.concern} ringCaption="of records" />
            <StatTile icon={Percent} label="Match rate" value={`${((linked / (linked + unmatched)) * 100).toFixed(1)}%`} note="Records joined to a student" />
          </StatRow>
          <div className="dash-row r-1-1">
            <ConsolidationPanel courseId={courseId} setCourseId={setCourseId} />
            <div className="stack">
              <ChartCard title="Records linked per course" sub="Latest combine for each course" bp={['Column chart · [Linked records]', 'AC-10', 'processing']}>
                <SimpleBars c={c} data={cons.map((x) => ({ name: x.courseId, n: x.linkedRecords }))} bars={[{ key: 'n', label: 'Records', color: c.ok }]} height={190} />
              </ChartCard>
              <ChartCard title="Records left out per course" sub="Not matched to a student, so not used" bp={['Column chart · [Unmatched records]', 'AF-03.2', 'processing']}>
                <SimpleBars c={c} data={cons.map((x) => ({ name: x.courseId, n: x.unmatched.length }))} bars={[{ key: 'n', label: 'Records', color: c.concern }]} height={170} />
              </ChartCard>
            </div>
          </div>
        </>}

        {view === 'publish' && <>
          <StatRow bp={['Card visuals · refresh history', 'AC-18 · NFR-03 · NFR-15']}>
            <StatTile icon={Timer} label="Live version" value={`v${s.liveVersion}`} note={live ? `Published ${fmtDateTime(live.publishedAt)}` : ''} />
            <StatTile icon={Layers3} label="Ready to publish" value={readyToPublish.filter((r) => r.ready).length} unit={`of ${COURSES.length} courses`} ring={readyToPublish.filter((r) => r.ready).length / COURSES.length} ringColor={c.ok} ringCaption="ready" />
            <StatTile icon={FileCheck2} label="Successful updates" value={pct(okRuns.length / runs.length)} note={`${okRuns.length} of ${runs.length} runs`} ring={okRuns.length / runs.length} ringColor={c.good} ringCaption="success" />
            <StatTile icon={BellIcon} label="Average update time" value={Math.round(okRuns.reduce((a, r) => a + r.durationMin, 0) / okRuns.length)} unit="minutes" note={lastRun ? `Last run ${lastRun.durationMin} min` : ''} spark={runs.map((r) => r.durationMin)} sparkColor={c.ok} sparkLabel="By run" />
          </StatRow>
          <div className="dash-row r-1-1">
            <RefreshPanel />
            <div className="stack">
              <ChartCard title="Time taken by each update" sub="Red = failed run (the previous version stayed live)" bp={['Column chart · refresh history', 'NFR-03 · NFR-15', 'data']}><RefreshRuns c={c} s={s} /></ChartCard>
              <ChartCard title="Courses ready for the next update" sub="Combined for this week" bp={['Donut chart', 'AC-18', 'data']}>
                <SimpleDonut c={c} center={readyToPublish.filter((r) => r.ready).length} centerSub="ready" size={140}
                  data={[{ name: 'Ready', value: readyToPublish.filter((r) => r.ready).length, color: c.good }, { name: 'Not ready yet', value: readyToPublish.filter((r) => !r.ready).length, color: '#c4c8cf' }]} />
              </ChartCard>
            </div>
          </div>
        </>}
      </div>
    </AppShell>
  );
}

function ConsolidationPanel({ courseId, setCourseId }) {
  const s = useStore();
  const [step, setStep] = useState(null);
  const [error, setError] = useState(null);
  const p = courseProgress(courseId);
  const cons = s.consolidations[courseId];
  const done = cons?.week === CURRENT_WEEK;
  const ready = store.studentDatasetsPassed(courseId, CURRENT_WEEK);
  const steps = ['Check validation status', 'Link records by student ID', 'Preserve course, registration, assessment and LMS links', 'Prepare unified dataset'];

  async function run() {
    setError(null);
    setStep(0);
    try {
      const r = await consolidate(courseId, setStep);
      store.toast('success', `${courseId} consolidated`, `${r.matchedStudents} students matched · ${r.unmatched.length} unmatched record(s) reported.`);
    } catch (e) {
      setError(e.code);
    } finally {
      setStep(null);
    }
  }

  return (
    <Bp id="consolidate-panel" layer="processing" tech="Power Query merge on student_id" trace="US-03 · AC-09–AC-12 · FR-09–FR-12" className="card">
      <div className="card-head">
        <Merge size={18} aria-hidden />
        <div style={{ flex: 1 }}>
          <h2 className="card-title">Combine files</h2>
          <p className="card-sub">Join the five checked files into one view per course</p>
        </div>
      </div>
      <div className="slicer" role="group" aria-label="Course" style={{ marginBottom: 12 }}>
        {COURSES.map((c) => <button key={c.id} aria-pressed={courseId === c.id} onClick={() => { setCourseId(c.id); setError(null); }}>{c.id}</button>)}
      </div>
      <div className="eyebrow" style={{ marginBottom: 8 }}>All five must pass</div>
      <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
        {STUDENT_DATASETS.map((t, i) => {
          const f = p.latest[i];
          return (
            <div key={t} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <span className="small">{typeByKey[t].label}</span>
              {f ? <FileStatusChip status={f.status} /> : <span className="chip tone-na">Not uploaded</span>}
            </div>
          );
        })}
      </div>

      {step != null ? (
        <ol className="steps" aria-live="polite">
          {steps.map((label, i) => (
            <li key={label} className={i < step ? 'done' : i === step ? 'active' : ''}>
              {i < step ? <CheckCircle2 size={16} color="var(--good)" aria-hidden /> : i === step ? <Loader2 size={16} className="spin" aria-hidden /> : <Circle size={16} aria-hidden />}
              {label}
            </li>
          ))}
        </ol>
      ) : (
        <button className="btn primary" disabled={!ready || done} onClick={run} style={{ width: '100%' }}>
          <Merge size={16} aria-hidden /> {done ? `Week ${CURRENT_WEEK} already combined` : ready ? `Combine ${courseId}` : 'Waiting for all five files to pass'}
        </button>
      )}
      {!ready && !done && step == null && (
        <p className="footnote" style={{ marginTop: 10 }}>Unlocks when all five files have passed. <button className="btn sm ghost" style={{ padding: '0 4px', minHeight: 0 }} onClick={() => navigate('validation')}>Open validation</button></p>
      )}
      {error === 'failed' && (
        <div style={{ marginTop: 12 }}><Banner kind="error" title="Couldn’t combine the files">Nothing was changed and lecturers still see the last version. Try again.</Banner></div>
      )}

      {cons && (
        <>
          <hr className="divider" />
          <div className="eyebrow" style={{ marginBottom: 8 }}>{done ? 'Result' : `Last combined: week ${cons.week}`}</div>
          <div className="grid g-3" style={{ gap: 8 }}>
            <div className="card" style={{ padding: 12 }}><Users size={16} aria-hidden className="muted" /><div className="kpi-value" style={{ fontSize: 22 }}>{cons.matchedStudents}</div><div className="tiny muted">students matched</div></div>
            <div className="card" style={{ padding: 12 }}><Link2 size={16} aria-hidden className="muted" /><div className="kpi-value" style={{ fontSize: 22 }}>{cons.linkedRecords}</div><div className="tiny muted">records linked</div></div>
            <div className="card" style={{ padding: 12, borderColor: cons.unmatched.length ? 'var(--watch)' : undefined }}><Unlink size={16} aria-hidden className="muted" /><div className="kpi-value" style={{ fontSize: 22 }}>{cons.unmatched.length}</div><div className="tiny muted">unmatched, excluded</div></div>
          </div>
          {cons.unmatched.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <Banner kind="warn" title="Some records didn’t match a student and were left out">
                {cons.unmatched.map((u) => (
                  <div key={u.studentId} className="small">{u.dataset}, row {u.row}: <span className="mono">{u.studentId}</span>. Check this ID with Student Records.</div>
                ))}
              </Banner>
            </div>
          )}
        </>
      )}
    </Bp>
  );
}

function RefreshPanel() {
  const s = useStore();
  const [step, setStep] = useState(null);
  const [error, setError] = useState(null);
  const steps = ['Import Passed risk-score CSV files', 'Refresh semantic model', 'Evaluate agreed risk criteria', 'Publish and notify'];

  async function run() {
    setError(null);
    setStep(0);
    try {
      const r = await runRefresh(setStep);
      const notified = s.notifications.filter((n) => n.createdAt >= Date.now() - 5000).length;
      store.toast('success', `Version ${r.version} published`, `${r.moved.length ? `Week ${CURRENT_WEEK} is live for ${r.moved.join(', ')}.` : 'No course had new data ready.'}${notified ? ` ${notified} lecturer notification(s) generated.` : ''}`);
    } catch (e) {
      setError(e.code);
    } finally {
      setStep(null);
    }
  }

  return (
    <Bp id="refresh-panel" layer="processing" tech="Power BI scheduled dataset refresh" trace="AC-18 · FR-18 · AC-26 · NFR-03 · NFR-15" note="After a successful refresh the publisher notifies alert and subscription observers (UC-06)." className="card">
      <div className="card-head">
        <RefreshCw size={18} aria-hidden />
        <div style={{ flex: 1 }}>
          <h2 className="card-title">Publish update</h2>
          <p className="card-sub">Send checked data to lecturers and trigger their alerts</p>
        </div>
      </div>
      <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
        {COURSES.map((c) => {
          const risk = store.latestFile(c.id, CURRENT_WEEK, 'risk_scores');
          const cons = s.consolidations[c.id]?.week === CURRENT_WEEK;
          return (
            <div key={c.id} className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <span className="small"><strong>{c.id}</strong> <span className="muted">· consolidated {cons ? `wk ${CURRENT_WEEK}` : `wk ${s.consolidations[c.id]?.week}`} · risk scores</span></span>
              {risk ? <FileStatusChip status={risk.status} /> : <span className="chip tone-na">Not uploaded</span>}
            </div>
          );
        })}
      </div>
      {step != null ? (
        <ol className="steps" aria-live="polite">
          {steps.map((label, i) => (
            <li key={label} className={i < step ? 'done' : i === step ? 'active' : ''}>
              {i < step ? <CheckCircle2 size={16} color="var(--good)" aria-hidden /> : i === step ? <Loader2 size={16} className="spin" aria-hidden /> : <Circle size={16} aria-hidden />}
              {label}
            </li>
          ))}
        </ol>
      ) : (
        <button className="btn primary" onClick={run} disabled={s.refreshRunning} style={{ width: '100%' }}>
          <RefreshCw size={16} aria-hidden /> Publish now
        </button>
      )}
      <p className="footnote" style={{ marginTop: 10 }}>Courses that aren’t ready keep last week’s data.</p>
      {error === 'failed' && <div style={{ marginTop: 12 }}><Banner kind="error" title="Update failed">Lecturers still see version {s.liveVersion}. No data was lost. Try again.</Banner></div>}

      <hr className="divider" />
      <div className="row" style={{ marginBottom: 8 }}><History size={16} aria-hidden /><span className="eyebrow">History</span></div>
      <div style={{ display: 'grid', gap: 8 }}>
        {[...s.refreshHistory].reverse().slice(0, 5).map((r) => (
          <div key={r.id} className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            {r.ok ? <CheckCircle2 size={16} color="var(--good)" aria-hidden style={{ marginTop: 2 }} /> : <XCircle size={16} color="var(--concern)" aria-hidden style={{ marginTop: 2 }} />}
            <div className="small" style={{ flex: 1 }}>
              <strong>{r.ok ? `Version ${r.version} published` : 'Refresh failed'}</strong> <span className="muted">· {fmtAgo(r.at)} · {r.durationMin} min</span>
              <div className="tiny muted">{r.note}</div>
            </div>
          </div>
        ))}
      </div>
    </Bp>
  );
}
