import { useRef, useState } from 'react';
import { UploadCloud, Download, FileText, ArrowRight, RotateCcw, FolderOpen, Info } from 'lucide-react';
import { AppShell, useView } from '../../shell/AppShell.jsx';
import { Bp, Banner, FileStatusChip, useStore, fmtAgo } from '../../components/ui.jsx';
import { DATASET_TYPES, typeByKey, templateCsv, ACCEPTED_EXTENSIONS } from '../../../ingestion/datasetTypes.js';
import { uploadFile, parseCsv, extensionOf } from '../../../ingestion/uploadService.js';
import { COURSES, SAMPLE_FILES, CURRENT_WEEK } from '../../../data/seed.js';
import { FileStatus } from '../../../data/models.js';
import { navigate } from '../../router.js';
import { StatTile, StatRow, ChartCard } from '../../charts/kit.jsx';
import { useColors } from '../../charts/charts.jsx';
import { Pager, usePaged } from '../../components/ui.jsx';
import { FilesByCourse, StatusDonut, UploadsByWeek, fileCounts, qualityHistory } from './adminCharts.jsx';
import { FileCheck2, Clock3, FileWarning, FileX2, HardDrive } from 'lucide-react';

export function FileIcon({ name }) {
  const ext = extensionOf(name).slice(1);
  const cls = ['csv', 'xlsx', 'pdf'].includes(ext) ? ext : 'other';
  return <span className={`file-ico ${cls}`} aria-hidden>{(ext || 'FILE').toUpperCase().slice(0, 4)}</span>;
}

function download(name, text) {
  const blob = new Blob([text], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Library() {
  const s = useStore();
  const user = s.session.user;
  const [courseId, setCourseId] = useState('ISYS2101');
  const [type, setType] = useState('lms_activity');
  const view = useView('library');
  const [over, setOver] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null); // { ok, file } | { error }
  const [lastAttempt, setLastAttempt] = useState(null);
  const [week, setWeek] = useState(CURRENT_WEEK);
  const inputRef = useRef(null);
  const c = useColors();
  const fc = fileCounts(s);
  const qh = qualityHistory(s);

  async function doUpload(payload, meta = {}) {
    const cid = meta.courseId || courseId;
    const t = meta.datasetType || type;
    setLastAttempt({ payload, meta });
    setResult(null);
    setProgress(0);
    try {
      const f = await uploadFile({ file: payload, courseId: cid, datasetType: t, user, onProgress: setProgress });
      setResult({ ok: true, file: f });
    } catch (e) {
      setResult({ error: e });
    } finally {
      setProgress(null);
    }
  }

  async function onFiles(fileList) {
    const file = fileList?.[0];
    if (!file) return;
    const ext = extensionOf(file.name);
    let rows = [], headers = null, simulatedContent = false;
    if (ext === '.csv') {
      const parsed = parseCsv(await file.text());
      rows = parsed.rows;
      headers = parsed.headers;
    } else if (ext === '.xlsx') {
      headers = typeByKey[type].columns;
      simulatedContent = true;
    }
    doUpload({ name: file.name, sizeKb: +(file.size / 1024).toFixed(1), rows, headers, simulatedContent });
  }

  function useSample(sample) {
    setCourseId(sample.courseId);
    setType(sample.datasetType);
    const rows = sample.build();
    doUpload({ name: sample.name, sizeKb: sample.sizeKb, rows, headers: rows[0] ? Object.keys(rows[0]) : null }, { courseId: sample.courseId, datasetType: sample.datasetType });
  }

  const files = s.files.filter((f) => f.week === week).sort((a, b) => b.uploadedAt - a.uploadedAt);
  const pagedFiles = usePaged(files, 8, String(week));
  const t = typeByKey[type];

  return (
    <AppShell title={view === 'files' ? 'Uploaded files' : 'New upload'} crumbs={view === 'files' ? 'Every file in the SAGE library and its check status' : 'Add this week’s exports. Every file is checked before lecturers can see it.'}>
      <div className="stack">
        {user.canUpload === false && (
          <Banner kind="warn" title={`Signed in as ${user.name} — no upload permission`}>
            This account can view files but cannot upload. Switch account in Demo scenarios.
          </Banner>
        )}
        <StatRow bp={['Card visuals · SharePoint library status counts', 'AC-03 · AC-08', 'ingestion']}>
          <StatTile icon={FileCheck2} label="Passed this week" value={fc.passed} unit={`of ${fc.total} files`} ring={fc.passed / fc.total} ringColor={c.good} ringCaption="passed" spark={qh.map((h) => h.uploads)} sparkColor={c.ok} sparkLabel="Uploads by week" />
          <StatTile icon={Clock3} label="Waiting to be checked" value={fc.pending} unit="files" ring={fc.pending / fc.total} ringColor={c.ok} ringCaption="of files" />
          <StatTile icon={FileWarning} label="Need fixing" value={fc.fix} unit="files" ring={fc.fix / fc.total} ringColor={c.concern} ringCaption="of files" />
          <StatTile icon={FileX2} label="Not uploaded yet" value={fc.missing} unit="files" ring={fc.missing / fc.total} ringColor="#9ca3af" ringCaption="of files" note="Expected this week" />
        </StatRow>
        {view === 'files' && (
          <div className="dash-row r-3">
            <ChartCard title="Files by status" sub={`Week ${CURRENT_WEEK}, all courses`} bp={['Donut chart by [Status]', 'AC-08', 'ingestion']}><StatusDonut c={c} s={s} /></ChartCard>
            <ChartCard title="This week’s files by course" sub="Six files per course" bp={['Stacked bar chart by [Status]', 'AC-08', 'ingestion']}><FilesByCourse c={c} s={s} /></ChartCard>
            <ChartCard title="Files uploaded per week" sub="Includes re-uploads after a fix" bp={['Column chart · [Uploads]', 'AC-03', 'ingestion']}><UploadsByWeek c={c} s={s} /></ChartCard>
          </div>
        )}
        {view === 'upload' && <div className="grid g-main">
          <Bp layer="ingestion" tech="SharePoint document library upload" trace="US-01 · AC-01–AC-04 · FR-01–FR-04" className="card">
            <div className="card-head">
              <div>
                <h2 className="card-title">New upload · week {CURRENT_WEEK}</h2>
              </div>
            </div>

            <div className="eyebrow" style={{ marginBottom: 8 }}>1. Course</div>
            <div className="slicer" role="group" aria-label="Course" style={{ marginBottom: 14 }}>
              {COURSES.map((c) => (
                <button key={c.id} aria-pressed={courseId === c.id} onClick={() => setCourseId(c.id)}>{c.id}</button>
              ))}
            </div>

            <div className="eyebrow" style={{ marginBottom: 8 }}>2. Which file</div>
            <div className="grid g-3" style={{ gap: 8, marginBottom: 14 }}>
              {DATASET_TYPES.map((d) => {
                const latest = s.files.filter((f) => f.courseId === courseId && f.week === CURRENT_WEEK && f.datasetType === d.key).sort((a, b) => b.uploadedAt - a.uploadedAt)[0];
                return (
                  <button key={d.key} className="type-tile" aria-pressed={type === d.key} onClick={() => setType(d.key)}>
                    <span className="t-name">{d.label}</span>
                    {latest ? <FileStatusChip status={latest.status} /> : <span className="chip tone-na">Not uploaded</span>}
                  </button>
                );
              })}
            </div>

            <div className="eyebrow" style={{ marginBottom: 8 }}>3. Upload</div>
            <div
              className={`dropzone ${over ? 'over' : ''}`}
              role="button"
              tabIndex={0}
              aria-label={`Upload ${t.label} file for ${courseId}. Accepted formats CSV or XLSX.`}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), inputRef.current?.click())}
              onDragOver={(e) => { e.preventDefault(); setOver(true); }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
            >
              <UploadCloud size={30} aria-hidden style={{ color: 'var(--primary)' }} />
              <div style={{ fontWeight: 600, marginTop: 6 }}>Drop the file here or click to browse</div>
              <div className="small muted">CSV or XLSX · {t.label} · {courseId}</div>
              <input ref={inputRef} type="file" hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
            </div>

            {progress != null && (
              <div style={{ marginTop: 14 }} aria-live="polite">
                <div className="row small" style={{ marginBottom: 6 }}><span>Uploading…</span><span className="spacer" /><span>{progress}%</span></div>
                <div className="progress"><span style={{ width: `${progress}%` }} /></div>
              </div>
            )}

            {result?.ok && (
              <div style={{ marginTop: 14 }}>
                <Banner kind="success" title={`Uploaded: ${result.file.filename}`}
                  action={<button className="btn primary sm" onClick={() => navigate('validation', { file: result.file.id })}>Validate now <ArrowRight size={14} aria-hidden /></button>}>
                  Saved as version {result.file.version}, waiting to be checked.
                </Banner>
              </div>
            )}
            {result?.error && (
              <div style={{ marginTop: 14 }}>
                <Banner kind="error" title={{ access: 'Upload rejected — access denied', format: 'Unsupported file format', transfer: 'Upload failed' }[result.error.code] || 'Upload failed'}
                  action={result.error.code === 'transfer' && <button className="btn sm" onClick={() => doUpload(lastAttempt.payload, lastAttempt.meta)}><RotateCcw size={14} aria-hidden /> Retry upload</button>}>
                  <div>{result.error.problem}</div>
                  <div style={{ marginTop: 4 }}>{result.error.action}</div>
                </Banner>
              </div>
            )}

            <hr className="divider" />
            <div className="eyebrow" style={{ marginBottom: 8 }}>Or try a demo file</div>
            <div className="grid g-2" style={{ gap: 8 }}>
              {SAMPLE_FILES.map((f) => (
                <button key={f.name} className="sample" onClick={() => useSample(f)} disabled={progress != null}>
                  <FileIcon name={f.name} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</div>
                    <div className="tiny muted">{f.hint}</div>
                  </div>
                </button>
              ))}
            </div>
          </Bp>

          <div className="stack">
            <Bp layer="ingestion" tech="Agreed column templates (C-03)" trace="AC-02 · FR-02" className="card">
              <div className="card-head">
                <FileText size={18} aria-hidden />
                <div>
                  <h2 className="card-title">{t.label} template</h2>
                  <p className="card-sub">Columns expected, in order</p>
                </div>
              </div>
              <div className="row" style={{ gap: 6, marginBottom: 12 }}>
                {t.columns.map((c) => <span key={c} className="chip tone-primary mono" style={{ fontWeight: 500 }}>{c}</span>)}
              </div>
              <button className="btn sm" onClick={() => download(`${t.key}_template.csv`, templateCsv(t.key))}><Download size={14} aria-hidden /> Download CSV template</button>
              {t.external && (
                <p className="small muted" style={{ marginBottom: 0 }}>
                  Made by the Python scoring script outside SAGE, then checked like any other file.
                </p>
              )}
            </Bp>
            <ChartCard title="This week’s files by course" sub="Six files per course" bp={['Stacked bar chart by [Status]', 'AC-08', 'ingestion']}><FilesByCourse c={c} s={s} /></ChartCard>
            <ChartCard title="Files by status" sub={`Week ${CURRENT_WEEK}`} bp={['Donut chart by [Status]', 'AC-08', 'ingestion']}><StatusDonut c={c} s={s} /></ChartCard>
          </div>
        </div>}

        {view === 'files' && <Bp layer="ingestion" tech="SharePoint library view + Status column" trace="FR-03 · AC-08" className="card flush">
          <div className="row" style={{ padding: '18px 22px 12px' }}>
            <h2 className="card-title">Uploaded files</h2>
            <span className="spacer" />
            <div className="slicer" role="group" aria-label="Teaching week">
              {[CURRENT_WEEK, CURRENT_WEEK - 1].map((w) => <button key={w} aria-pressed={week === w} onClick={() => setWeek(w)}>Week {w}</button>)}
            </div>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>File</th><th>Course</th><th>Dataset</th><th className="num">Ver.</th><th className="num">Rows</th><th>Uploaded</th><th>Status</th><th><span className="sr-only">Action</span></th></tr>
              </thead>
              <tbody>
                {pagedFiles.rows.map((f) => (
                  <tr key={f.id}>
                    <td><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><FileIcon name={f.filename} /><span style={{ fontWeight: 600 }}>{f.filename}</span></div></td>
                    <td>{f.courseId}</td>
                    <td>{typeByKey[f.datasetType].short}</td>
                    <td className="num">{f.version}</td>
                    <td className="num">{f.rowCount}</td>
                    <td><span className="small">{fmtAgo(f.uploadedAt)}</span><div className="tiny muted">{f.uploadedBy}</div></td>
                    <td><FileStatusChip status={f.status} /></td>
                    <td>
                      <button className="btn sm" onClick={() => navigate('validation', { file: f.id })}>
                        {f.status === FileStatus.PENDING ? 'Validate' : 'Report'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager paged={pagedFiles} label="files" />
        </Bp>}
      </div>
    </AppShell>
  );
}
