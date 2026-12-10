import { useMemo, useState } from 'react';
import { ShieldCheck, Loader2, CheckCircle2, Circle, RotateCcw, ArrowRight, UploadCloud, ListChecks, Table2 } from 'lucide-react';
import { AppShell } from '../../shell/AppShell.jsx';
import { Bp, Banner, FileStatusChip, useStore, Empty, fmtAgo } from '../../components/ui.jsx';
import { FileIcon } from './Library.jsx';
import { typeByKey } from '../../../ingestion/datasetTypes.js';
import { validateFile, setFileStatus } from '../../../processing/pipelineServices.js';
import { ISSUE_TYPES, rulesFor } from '../../../processing/validationRules.js';
import { FileStatus } from '../../../data/models.js';
import { CURRENT_WEEK } from '../../../data/seed.js';
import { navigate, useRoute } from '../../router.js';
import { store } from '../../../data/dataStore.js';
import { StatTile, StatRow, ChartCard } from '../../charts/kit.jsx';
import { useColors } from '../../charts/charts.jsx';
import { IssuesByType, IssuesByWeek, FirstTryLine, fileCounts, qualityHistory } from './adminCharts.jsx';
import { Clock3, FileWarning, Bug, BadgeCheck } from 'lucide-react';

export function Validation() {
  const s = useStore();
  const { params } = useRoute();
  const queue = s.files.filter((f) => f.week === CURRENT_WEEK && (f.status !== FileStatus.PASSED || !f.report)).sort((a, b) => b.uploadedAt - a.uploadedAt);
  const recent = s.files.filter((f) => f.week === CURRENT_WEEK && f.status === FileStatus.PASSED && f.rows).sort((a, b) => b.uploadedAt - a.uploadedAt);
  const fileId = params.file || queue[0]?.id || recent[0]?.id;
  const file = s.files.find((f) => f.id === fileId);
  const c = useColors();
  const fc = fileCounts(s);
  const qh = qualityHistory(s);
  const nowQ = qh[qh.length - 1];
  const issuesNow = Object.values(nowQ.issues).reduce((a, b) => a + b, 0);

  return (
    <AppShell title="Check data" crumbs="Find and fix problems before files are used">
      <div className="stack">
      <StatRow bp={['Card visuals · validation results', 'AC-05 · AC-06 · AC-07', 'processing']}>
        <StatTile icon={Clock3} label="Waiting to be checked" value={fc.pending} unit="files" ring={fc.pending / fc.total} ringColor={c.ok} ringCaption="of files" />
        <StatTile icon={FileWarning} label="Need fixing" value={fc.fix} unit="files" ring={fc.fix / fc.total} ringColor={c.concern} ringCaption="of files" />
        <StatTile icon={Bug} label="Problems found this week" value={issuesNow} unit="issues" spark={qh.map((h) => Object.values(h.issues).reduce((a, b) => a + b, 0))} sparkColor={c.concern} />
        <StatTile icon={BadgeCheck} label="Passed first time" value={nowQ.firstTry == null ? '—' : `${Math.round(nowQ.firstTry * 100)}%`} note="Goal 90%" ring={nowQ.firstTry} ringColor={c.good} ringCaption="this week" spark={qh.map((h) => (h.firstTry == null ? null : h.firstTry * 100))} sparkColor={c.good} />
      </StatRow>
      <div className="dash-row r-3">
        <ChartCard title="Problems found by type" sub={issuesNow ? 'This week' : 'All weeks (none found yet this week)'} bp={['Bar chart by [Issue type]', 'AC-05 · AC-06', 'processing']}><IssuesByType c={c} s={s} weekOnly={issuesNow > 0} /></ChartCard>
        <ChartCard title="Problems found per week" sub="All courses and files" bp={['Column chart by week', 'AC-06', 'processing']}><IssuesByWeek c={c} s={s} /></ChartCard>
        <ChartCard title="Files that passed the first check" sub="Percent of first uploads with no problems" bp={['Line chart · DAX [First-time pass rate]', 'AC-07', 'processing']}><FirstTryLine c={c} s={s} /></ChartCard>
      </div>
      <div className="grid" style={{ gridTemplateColumns: 'minmax(0, 290px) minmax(0, 1fr)', alignItems: 'start' }}>
        <Bp layer="ingestion" tech="SharePoint view filtered by Status" trace="AC-08" className="card flush hide-sm" style={{ position: 'sticky', top: 96 }}>
          <div style={{ padding: '14px 16px 8px' }}>
            <h2 className="card-title">Files</h2>
            <p className="card-sub">Week {CURRENT_WEEK}</p>
          </div>
          <div style={{ display: 'grid', gap: 2, padding: '0 8px 10px' }}>
            {queue.length === 0 && <p className="small muted" style={{ padding: '0 8px' }}>Nothing waiting. Upload a file to validate it.</p>}
            {[...queue, ...recent.slice(0, 3)].map((f) => (
              <button key={f.id} className="nav-item" style={{ color: 'var(--ink)', background: f.id === fileId ? 'var(--primary-soft)' : undefined, alignItems: 'flex-start' }} onClick={() => navigate('validation', { file: f.id })}>
                <FileIcon name={f.filename} />
                <span style={{ minWidth: 0, display: 'grid', gap: 3 }}>
                  <span style={{ fontWeight: 600, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.filename}</span>
                  <FileStatusChip status={f.status} />
                </span>
              </button>
            ))}
          </div>
        </Bp>
        {file ? <FileReview key={file.id} file={file} /> : (
          <div className="card"><Empty icon={ShieldCheck} title="No file selected" action={<button className="btn primary" onClick={() => navigate('library')}><UploadCloud size={15} aria-hidden /> Go to data library</button>}>Upload a dataset first; it will appear here as Pending validation.</Empty></div>
        )}
      </div>
      </div>
    </AppShell>
  );
}

function FileReview({ file }) {
  useStore();
  const [running, setRunning] = useState(null); // step index
  const [interrupted, setInterrupted] = useState(false);
  const [filter, setFilter] = useState(null);
  const rules = rulesFor(file.datasetType);
  const report = file.report;
  const t = typeByKey[file.datasetType];

  async function run() {
    setInterrupted(false);
    setRunning(0);
    try {
      await validateFile(file.id, (i) => setRunning(i));
    } catch {
      setInterrupted(true);
    } finally {
      setRunning(null);
    }
  }

  const issues = report ? report.issues.filter((i) => !filter || i.type === filter) : [];
  const affected = useMemo(() => new Set(report?.issues.map((i) => i.row) || []), [report]);
  const cleanPct = report && report.checkedRows ? Math.round(((report.checkedRows - report.affectedRows) / report.checkedRows) * 100) : 100;
  const previewRows = useMemo(() => {
    if (!file.rows?.length) return [];
    const rowsIdx = [...affected].sort((a, b) => a - b).slice(0, 8).map((r) => r - 2);
    const set = new Set([0, 1, ...rowsIdx.flatMap((i) => [i - 1, i, i + 1])].filter((i) => i >= 0 && i < file.rows.length));
    return [...set].sort((a, b) => a - b).slice(0, 18);
  }, [file.rows, affected]);

  const decide = (status) => {
    if (setFileStatus(file.id, status)) {
      store.toast(status === FileStatus.PASSED ? 'success' : 'warn', `${file.filename}: ${status}`,
        status === FileStatus.PASSED ? (t.external ? 'Will be included in the next update.' : 'Ready to combine.') : 'Blocked from consolidation. Upload a corrected file through UC-01.');
    }
  };

  return (
    <div className="stack" style={{ minWidth: 0 }}>
      <Bp layer="processing" tech="Power Query validation queries" trace="US-02 · UC-02 main flow" className="card">
        <div className="row" style={{ alignItems: 'flex-start' }}>
          <FileIcon name={file.filename} />
          <div style={{ minWidth: 0 }}>
            <h2 className="card-title" style={{ fontSize: 16 }}>{file.filename}</h2>
            <p className="card-sub">{file.courseId} · {t.label} · version {file.version} · {file.rowCount} rows · uploaded {fmtAgo(file.uploadedAt)} by {file.uploadedBy}</p>
          </div>
          <span className="spacer" />
          <FileStatusChip status={file.status} />
        </div>
        {file.simulatedContent && <p className="footnote">Prototype: XLSX contents are simulated.</p>}

        {!report && running == null && (
          <div style={{ marginTop: 14 }}>
            {interrupted ? (
              <Banner kind="warn" title="Validation did not finish" action={<button className="btn sm" onClick={run}><RotateCcw size={14} aria-hidden /> Retry validation</button>}>
                The validation refresh timed out after the format check. The file stays <strong>Pending validation</strong> and cannot be consolidated yet. Select Retry validation; if it fails again, re-upload the file.
              </Banner>
            ) : (
              <div className="row">
                <p className="small muted" style={{ margin: 0, flex: 1 }}>SAGE will apply {rules.length} rule sets for <strong>{t.label}</strong>: {rules.map((r) => r.name.toLowerCase()).join(', ')}.</p>
                <button className="btn primary" onClick={run}><ShieldCheck size={16} aria-hidden /> Run validation</button>
              </div>
            )}
          </div>
        )}
        {running != null && (
          <ol className="steps" style={{ marginTop: 14 }} aria-live="polite">
            {rules.map((r, i) => (
              <li key={r.name} className={i < running ? 'done' : i === running ? 'active' : ''}>
                {i < running ? <CheckCircle2 size={16} color="var(--good)" aria-hidden /> : i === running ? <Loader2 size={16} className="spin" aria-hidden /> : <Circle size={16} aria-hidden />}
                {r.name}
              </li>
            ))}
          </ol>
        )}
      </Bp>

      {report && (
        <>
          <Bp layer="presentation" tech="Power BI validation report page" trace="AC-05 · AC-06 · AC-07 · NFR-13 · NFR-17" note="Triage cards follow NN/g error-message guidance: exact problem, why it matters, how to fix." className="card">
            <div className="row" style={{ alignItems: 'center', gap: 18 }}>
              <div className="quality-ring" style={{ '--p': cleanPct, '--ring': report.issues.length ? 'var(--concern)' : 'var(--good)' }} role="img" aria-label={`${cleanPct}% of rows clean`}>
                <div><div><strong>{cleanPct}%</strong><span className="tiny muted">rows clean</span></div></div>
              </div>
              <div style={{ flex: 1, minWidth: 220 }}>
                
                <h2 className="section" style={{ marginTop: 2 }}>
                  {report.issues.length ? `${report.issues.length} issues in ${report.affectedRows} of ${report.checkedRows} rows` : `No issues in ${report.checkedRows} rows`}
                </h2>
                <p className="small muted" style={{ margin: '2px 0 0' }}>Recommended outcome: <strong>{report.recommendedStatus}</strong>. Checked {fmtAgo(report.completedAt)} with {report.rulesApplied} rule sets.</p>
              </div>
            </div>
            <div className="triage" style={{ marginTop: 16 }}>
              {Object.entries(ISSUE_TYPES).map(([k, meta]) => {
                const n = report.countBy(k);
                return (
                  <button key={k} className={`triage-card ${n ? '' : 'clear'}`} aria-pressed={filter === k} disabled={!n} onClick={() => setFilter(filter === k ? null : k)}>
                    <span className="small" style={{ fontWeight: 700 }}>{meta.label}</span>
                    <span className="triage-count" style={{ color: n ? 'var(--concern-text)' : 'var(--good-text)' }}>{n || '✓'}</span>
                    <span className="tiny muted">{n ? meta.why : 'No issues found'}</span>
                  </button>
                );
              })}
            </div>
          </Bp>

          {report.issues.length > 0 && (
            <Bp layer="presentation" tech="Table visual with conditional formatting" trace="AC-07 · FR-07" className="card flush">
              <div className="row" style={{ padding: '14px 18px' }}>
                <ListChecks size={18} aria-hidden />
                <h2 className="card-title">Issues and how to fix them {filter && <span className="muted">· {ISSUE_TYPES[filter].label}</span>}</h2>
                <span className="spacer" />
                {filter && <button className="btn sm ghost" onClick={() => setFilter(null)}>Show all</button>}
              </div>
              <div className="table-wrap" style={{ maxHeight: 340 }}>
                <table className="data">
                  <thead><tr><th className="num">Row</th><th>Field</th><th>Value</th><th>Problem</th><th>How to fix</th></tr></thead>
                  <tbody>
                    {issues.map((i, k) => (
                      <tr key={k}>
                        <td className="num mono">{i.row}</td>
                        <td className="mono">{i.field}</td>
                        <td className="mono" style={{ color: 'var(--concern-text)' }}>{i.value}</td>
                        <td>{i.problem}</td>
                        <td className="small">{i.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Bp>
          )}

          {previewRows.length > 0 && (
            <Bp layer="data" tech="Power Query preview of the uploaded file" trace="AC-07" className="card flush">
              <div className="row" style={{ padding: '14px 18px' }}>
                <Table2 size={18} aria-hidden />
                <h2 className="card-title">Data preview</h2>
                <span className="small muted">Affected rows are highlighted</span>
              </div>
              <div className="table-wrap" style={{ maxHeight: 320 }}>
                <table className="data">
                  <thead><tr><th className="num">Row</th>{(file.headers || Object.keys(file.rows[0])).map((h) => <th key={h}>{h}</th>)}</tr></thead>
                  <tbody>
                    {previewRows.map((idx) => {
                      const r = file.rows[idx];
                      const isHl = affected.has(idx + 2);
                      return (
                        <tr key={idx} className={isHl ? 'hl' : ''}>
                          <td className="num mono">{idx + 2}{isHl && <span className="sr-only"> (has issue)</span>}</td>
                          {(file.headers || Object.keys(r)).map((h) => <td key={h} className="mono">{r[h] === '' ? <span style={{ color: 'var(--concern-text)' }}>(empty)</span> : r[h]}</td>)}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Bp>
          )}

          <Bp layer="ingestion" tech="Administrator updates the SharePoint Status column" trace="AC-08 · FR-08 · C-03" note="Power Query cannot write back to SharePoint, so the administrator confirms the outcome." className="card">
            {file.status === FileStatus.PENDING ? (
              <div className="row">
                <div style={{ flex: 1, minWidth: 240 }}>
                  <h2 className="card-title">Confirm the outcome</h2>
                  <p className="card-sub">Only passed files move on to the next step.</p>
                </div>
                <button className="btn danger" disabled={!report.issues.length} onClick={() => decide(FileStatus.REQUIRES_CORRECTION)}>Mark as Requires correction</button>
                <button className="btn primary" disabled={report.issues.length > 0} title={report.issues.length ? 'Resolve all issues first' : ''} onClick={() => decide(FileStatus.PASSED)}>
                  <CheckCircle2 size={16} aria-hidden /> Mark as Passed
                </button>
              </div>
            ) : file.status === FileStatus.PASSED ? (
              <Banner kind="success" title="Passed — eligible for the next step"
                action={<button className="btn primary sm" onClick={() => navigate('pipeline')}>Open data pipeline <ArrowRight size={14} aria-hidden /></button>}>
                {t.external ? 'These scores will be included in the next update.' : `Ready to combine for ${file.courseId}.`}
              </Banner>
            ) : (
              <Banner kind="error" title="Requires correction — blocked from processing"
                action={<button className="btn sm" onClick={() => navigate('library')}><UploadCloud size={14} aria-hidden /> Upload corrected file</button>}>
                Fix the issues listed above in the source export and upload the corrected file. The last valid dataset stays live in the meantime.
              </Banner>
            )}
          </Bp>
        </>
      )}
    </div>
  );
}
