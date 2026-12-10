import { useState } from 'react';
import { Upload, ShieldCheck, Merge, Cpu, RefreshCw, Check, AlertTriangle, Loader2, CheckCircle2, Circle, LifeBuoy, History, XCircle, Users, Link2, Unlink } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, Banner, FileStatusChip, useStore, fmtAgo, fmtDateTime } from '../../components/ui.jsx';
import { store } from '../../../data/dataStore.js';
import { COURSES, CURRENT_WEEK } from '../../../data/seed.js';
import { STUDENT_DATASETS, typeByKey } from '../../../ingestion/datasetTypes.js';
import { FileStatus } from '../../../data/models.js';
import { consolidate, runRefresh } from '../../../processing/pipelineServices.js';
import { navigate } from '../../router.js';

const STATIONS = [
  { key: 'upload', label: 'Upload', icon: Upload, layer: 'Ingestion' },
  { key: 'validate', label: 'Validate', icon: ShieldCheck, layer: 'Processing' },
  { key: 'consolidate', label: 'Consolidate', icon: Merge, layer: 'Processing' },
  { key: 'score', label: 'Score (external)', icon: Cpu, layer: 'External', external: true },
  { key: 'refresh', label: 'Refresh & publish', icon: RefreshCw, layer: 'Data → Presentation' },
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
  const [courseId, setCourseId] = useState('ISYS2101');
  const live = s.versions.find((v) => v.version === s.liveVersion);

  const openStation = (cid, key) => {
    setCourseId(cid);
    if (key === 'upload') navigate('library');
    else if (key === 'validate') navigate('validation');
    else if (key === 'score') navigate('library');
    else document.getElementById(key === 'consolidate' ? 'consolidate-panel' : 'refresh-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <AppShell title="Data pipeline" crumbs={`Week ${CURRENT_WEEK} · UC-03 consolidation & refresh`}>
      <div className="stack">
        <Bp layer="processing" tech="Layered flow: SharePoint → Power Query → semantic model → report" trace="UC-01 → UC-03 → UC-05 · Section 2.1.2" note="The metro line is the Layered Architecture drawn as a working screen: each station is a layer boundary." className="card">
          <div className="card-head">
            <div>
              <h2 className="card-title">Week {CURRENT_WEEK} batch, by course</h2>
              <p className="card-sub">Select a station to continue that step. The dashed segment runs outside SAGE (Python scoring on a university-managed device).</p>
            </div>
          </div>
          <div className="metro" style={{ gridTemplateColumns: '170px repeat(5, minmax(0, 1fr))' }} role="table" aria-label="Pipeline status by course">
            <div role="row" style={{ display: 'contents' }}>
              <div className="metro-head" role="columnheader" style={{ textAlign: 'left' }}>Course</div>
              {STATIONS.map((st) => (
                <div key={st.key} className={`metro-head ${st.external ? 'external' : ''}`} role="columnheader">{st.label}<div className="tiny" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>{st.layer}</div></div>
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
                        <span className="station-label">{STATE_TEXT[state]}</span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Bp>

        <Bp layer="data" tech="Last valid published dataset (C-05)" trace="NFR-15 · AF-03.3" className="safety-net">
          <LifeBuoy size={22} color="var(--good-text)" aria-hidden />
          <div style={{ flex: 1 }}>
            <strong>Safety net: version {s.liveVersion} is live for lecturers</strong>
            <div className="small muted">Published {live ? fmtDateTime(live.publishedAt) : ''}. It stays on every dashboard until a new refresh succeeds — failed uploads, validations, consolidations or refreshes never replace it.</div>
          </div>
          <div className="row hide-sm" style={{ gap: 6 }}>
            {COURSES.map((c) => <span key={c.id} className="chip tone-good">{c.id} · wk {live?.courseWeeks[c.id]}</span>)}
          </div>
        </Bp>

        <div className="grid g-2" style={{ alignItems: 'start' }}>
          <ConsolidationPanel courseId={courseId} setCourseId={setCourseId} />
          <RefreshPanel />
        </div>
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
          <h2 className="card-title">Consolidate student data</h2>
          <p className="card-sub">Combines the five validated datasets into one unified view. Risk scores stay a separate input.</p>
        </div>
      </div>
      <div className="slicer" role="group" aria-label="Course" style={{ marginBottom: 12 }}>
        {COURSES.map((c) => <button key={c.id} aria-pressed={courseId === c.id} onClick={() => { setCourseId(c.id); setError(null); }}>{c.id}</button>)}
      </div>
      <div className="eyebrow" style={{ marginBottom: 6 }}>Gate · all five must be Passed</div>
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
          <Merge size={16} aria-hidden /> {done ? `Week ${CURRENT_WEEK} already consolidated` : ready ? `Consolidate ${courseId} · week ${CURRENT_WEEK}` : 'Locked until all five datasets pass validation'}
        </button>
      )}
      {!ready && !done && step == null && (
        <p className="tiny muted" style={{ marginBottom: 0 }}>AF-03.1: SAGE blocks consolidation while any dataset is Pending validation, Requires correction or missing. Open <button className="btn sm ghost" style={{ padding: '0 4px', minHeight: 0 }} onClick={() => navigate('validation')}>Validation</button> to resolve it.</p>
      )}
      {error === 'failed' && (
        <div style={{ marginTop: 12 }}><Banner kind="error" title="Consolidation failed — nothing was replaced">The merge stopped while linking LMS records. The previously published dataset is still live. Select Consolidate again; if it keeps failing, check the audit log.</Banner></div>
      )}

      {cons && (
        <>
          <hr className="divider" />
          <div className="eyebrow" style={{ marginBottom: 8 }}>{done ? 'Latest result' : `Last consolidated: week ${cons.week}`}</div>
          <div className="grid g-3" style={{ gap: 8 }}>
            <div className="card" style={{ padding: 12 }}><Users size={16} aria-hidden className="muted" /><div className="kpi-value" style={{ fontSize: 22 }}>{cons.matchedStudents}</div><div className="tiny muted">students matched</div></div>
            <div className="card" style={{ padding: 12 }}><Link2 size={16} aria-hidden className="muted" /><div className="kpi-value" style={{ fontSize: 22 }}>{cons.linkedRecords}</div><div className="tiny muted">records linked</div></div>
            <div className="card" style={{ padding: 12, borderColor: cons.unmatched.length ? 'var(--watch)' : undefined }}><Unlink size={16} aria-hidden className="muted" /><div className="kpi-value" style={{ fontSize: 22 }}>{cons.unmatched.length}</div><div className="tiny muted">unmatched, excluded</div></div>
          </div>
          {cons.unmatched.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <Banner kind="warn" title="Unmatched records were excluded, not guessed (AF-03.2)">
                {cons.unmatched.map((u) => (
                  <div key={u.studentId} className="small">{u.dataset}, row {u.row}: <span className="mono">{u.studentId}</span> — {u.reason} Check the student ID with Student Records and re-upload if needed.</div>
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
    <Bp id="refresh-panel" layer="data" tech="Power BI scheduled dataset refresh" trace="AC-18 · FR-18 · AC-26 · NFR-03 · NFR-15" note="After a successful refresh the publisher notifies alert and subscription observers (UC-06)." className="card">
      <div className="card-head">
        <RefreshCw size={18} aria-hidden />
        <div style={{ flex: 1 }}>
          <h2 className="card-title">Dataset refresh</h2>
          <p className="card-sub">Imports only <strong>Passed</strong> risk-score files, refreshes the model, evaluates the agreed criteria and notifies lecturers. One refresh at a time.</p>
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
          <RefreshCw size={16} aria-hidden /> Run scheduled refresh now (demo)
        </button>
      )}
      <p className="tiny muted" style={{ marginBottom: 0 }}>Courses whose files are not ready keep their previous week. Unvalidated risk scores are never imported (AF-02.2 exception path).</p>
      {error === 'failed' && <div style={{ marginTop: 12 }}><Banner kind="error" title={`Refresh failed — version ${s.liveVersion} is still live`}>The model refresh stopped before publishing, so lecturers keep seeing the last valid data (NFR-15). Run the refresh again; no data was lost.</Banner></div>}

      <hr className="divider" />
      <div className="row" style={{ marginBottom: 8 }}><History size={16} aria-hidden /><span className="eyebrow">Refresh history</span></div>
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
