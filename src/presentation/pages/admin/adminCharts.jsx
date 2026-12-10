// Admin dashboard charts: file status, data quality, refresh runs and audit activity.
import { SimpleBars, SimpleLine, SimpleDonut } from '../../charts/kit.jsx';
import { COURSES, CURRENT_WEEK, OPS_HISTORY } from '../../../data/seed.js';
import { DATASET_TYPES } from '../../../ingestion/datasetTypes.js';
import { ISSUE_TYPES } from '../../../processing/validationRules.js';
import { FileStatus } from '../../../data/models.js';

/** Latest file per course and dataset type for a week, with its status. */
export function weekFiles(s, week = CURRENT_WEEK) {
  const out = [];
  for (const c of COURSES) {
    for (const t of DATASET_TYPES) {
      const latest = s.files.filter((f) => f.courseId === c.id && f.week === week && f.datasetType === t.key).sort((a, b) => b.uploadedAt - a.uploadedAt)[0];
      out.push({ courseId: c.id, type: t, file: latest, status: latest ? latest.status : 'Not uploaded' });
    }
  }
  return out;
}

export function fileCounts(s, week = CURRENT_WEEK) {
  const wf = weekFiles(s, week);
  const n = (st) => wf.filter((x) => x.status === st).length;
  return { total: wf.length, passed: n(FileStatus.PASSED), pending: n(FileStatus.PENDING), fix: n(FileStatus.REQUIRES_CORRECTION), missing: n('Not uploaded') };
}

export const statusColors = (c) => ({ Passed: c.good, Waiting: c.ok, 'Needs fixing': c.concern, 'Not uploaded': '#c4c8cf' });

export function FilesByCourse({ c, s }) {
  const wf = weekFiles(s);
  const data = COURSES.map((co) => {
    const xs = wf.filter((x) => x.courseId === co.id);
    const n = (st) => xs.filter((x) => x.status === st).length;
    return { name: co.id, Passed: n(FileStatus.PASSED), Waiting: n(FileStatus.PENDING), 'Needs fixing': n(FileStatus.REQUIRES_CORRECTION), 'Not uploaded': n('Not uploaded') };
  });
  const col = statusColors(c);
  return <SimpleBars c={c} data={data} horizontal stacked yMax={DATASET_TYPES.length} height={190} yWidth={80}
    bars={['Passed', 'Waiting', 'Needs fixing', 'Not uploaded'].map((k) => ({ key: k, label: k, color: col[k] }))} />;
}

export function StatusDonut({ c, s }) {
  const k = fileCounts(s);
  const col = statusColors(c);
  return <SimpleDonut c={c} center={`${k.passed}/${k.total}`} centerSub="passed"
    data={[{ name: 'Passed', value: k.passed, color: col.Passed }, { name: 'Waiting', value: k.pending, color: col.Waiting }, { name: 'Needs fixing', value: k.fix, color: col['Needs fixing'] }, { name: 'Not uploaded', value: k.missing, color: col['Not uploaded'] }]} />;
}

function liveQuality(s) {
  const wk = s.files.filter((f) => f.week === CURRENT_WEEK);
  const issues = Object.fromEntries(Object.keys(ISSUE_TYPES).map((t) => [t, 0]));
  wk.forEach((f) => f.report?.issues.forEach((i) => { issues[i.type] = (issues[i.type] || 0) + 1; }));
  const checked = wk.filter((f) => f.report);
  const first = checked.filter((f) => f.version === 1);
  return { week: CURRENT_WEEK, uploads: wk.length, firstTry: first.length ? first.filter((f) => f.status === FileStatus.PASSED).length / first.length : null, issues };
}

export function qualityHistory(s) {
  return [...OPS_HISTORY, liveQuality(s)];
}

export function FirstTryLine({ c, s }) {
  const data = qualityHistory(s).map((h) => ({ name: `Wk ${h.week}`, rate: h.firstTry == null ? null : Math.round(h.firstTry * 100) }));
  return <SimpleLine c={c} data={data} lines={[{ key: 'rate', label: 'Passed first time', color: c.ok }]} domain={[0, 100]} valueFmt={(v) => `${v}%`} height={210} area refY={90} refLabel="Goal 90%" />;
}

export function IssuesByType({ c, s, weekOnly }) {
  const hist = qualityHistory(s);
  const src = weekOnly ? [hist[hist.length - 1]] : hist;
  const data = Object.entries(ISSUE_TYPES).map(([k, v]) => ({ name: v.label, n: src.reduce((a, h) => a + (h.issues[k] || 0), 0) }));
  return <SimpleBars c={c} data={data} horizontal height={210} yWidth={150} bars={[{ key: 'n', label: 'Issues', color: c.concern }]} />;
}

export function IssuesByWeek({ c, s }) {
  const data = qualityHistory(s).map((h) => ({ name: `Wk ${h.week}`, n: Object.values(h.issues).reduce((a, b) => a + b, 0), uploads: h.uploads }));
  return <SimpleBars c={c} data={data} height={210} bars={[{ key: 'n', label: 'Issues found', color: c.concern }]} />;
}

export function UploadsByWeek({ c, s }) {
  const data = qualityHistory(s).map((h) => ({ name: `Wk ${h.week}`, n: h.uploads }));
  return <SimpleBars c={c} data={data} height={210} bars={[{ key: 'n', label: 'Files uploaded', color: c.ok }]} />;
}

export function RefreshRuns({ c, s }) {
  const data = s.refreshHistory.map((r) => ({ name: new Date(r.at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), min: r.durationMin, ok: r.ok }));
  return <SimpleBars c={c} data={data} height={210} bars={[{ key: 'min', label: 'Minutes', color: c.ok }]} colorBy={(d) => (d.ok ? c.ok : c.concern)} valueFmt={(v) => `${v} min`} />;
}

export function AuditByAction({ c, s }) {
  const counts = {};
  s.audit.forEach((a) => { counts[a.action] = (counts[a.action] || 0) + 1; });
  const data = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([name, n]) => ({ name, n }));
  return <SimpleBars c={c} data={data} horizontal height={220} yWidth={140} bars={[{ key: 'n', label: 'Events', color: c.ok }]} />;
}

export function AuditByDay({ c, s }) {
  const days = Array.from({ length: 14 }, (_, i) => 13 - i);
  const data = days.map((d) => {
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - d);
    const end = start.getTime() + 864e5;
    return { name: `${start.getDate()}/${start.getMonth() + 1}`, n: s.audit.filter((a) => a.at >= start.getTime() && a.at < end).length };
  });
  return <SimpleBars c={c} data={data} height={220} bars={[{ key: 'n', label: 'Events', color: c.ok }]} />;
}
