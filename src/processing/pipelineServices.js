// Processing layer services: validation (UC-02), consolidation (UC-03) and dataset refresh (risk-score import).
// Facade: the presentation layer reaches the pipeline only through these functions (validateFile,
// setFileStatus, consolidate, runRefresh), so pages never depend on rules, adapters or observers directly.
import { store } from '../data/dataStore.js';
import { FileStatus, ValidationReport, ConsolidatedDataset, PublishedVersion, Notification } from '../data/models.js';
import { STUDENTS, ORPHAN_RECORDS, CURRENT_WEEK, COURSES, USERS, riskCsvRows } from '../data/seed.js';
import { typeByKey } from '../ingestion/datasetTypes.js';
import { rulesFor } from './validationRules.js';
import { nextId } from '../data/dataStore.js';
import { atRiskStudents } from '../data/measures.js';
import { matchRiskRows } from './riskScoreAdapter.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- UC-02 Validate ----------------
export async function validateFile(fileId, onStep) {
  const file = store.state.files.find((f) => f.id === fileId);
  const rules = rulesFor(file.datasetType);
  const ctx = { courseId: file.courseId, headers: file.headers, typeLabel: typeByKey[file.datasetType].label };
  const rows = file.rows || [];
  const issues = [];
  for (let i = 0; i < rules.length; i++) {
    onStep?.(i, rules[i].name);
    await wait(320);
    if (store.state.demo.validationInterrupt && i === 2) {
      store.log('Validation interrupted', file.filename, 'Refresh timed out — file kept as Pending validation');
      store.emit();
      throw new Error('interrupted');
    }
    issues.push(...rules[i].check(rows, ctx));
  }
  const report = new ValidationReport({ fileId, issues, checkedRows: rows.length, rulesApplied: rules.length, completedAt: Date.now() });
  store.update(() => { file.report = report; });
  store.log('Validation', file.filename, issues.length ? `${issues.length} issues in ${report.affectedRows} rows` : 'No issues found');
  store.emit();
  return report;
}

/** C-03: Power Query cannot write back, so the administrator confirms the status after reviewing the report. */
export function setFileStatus(fileId, status) {
  const file = store.state.files.find((f) => f.id === fileId);
  if (!file.canMoveTo(status)) return false;
  store.update(() => { file.status = status; });
  store.log('Status change', file.filename, `Pending validation → ${status}`);
  store.emit();
  return true;
}

// ---------------- UC-03 Consolidate ----------------
export async function consolidate(courseId, onStep) {
  const steps = ['Check validation status', 'Link records by student ID', 'Preserve course, registration, assessment and LMS links', 'Prepare unified dataset'];
  if (!store.studentDatasetsPassed(courseId, CURRENT_WEEK)) {
    throw Object.assign(new Error('gate'), { code: 'gate' });
  }
  for (let i = 0; i < steps.length; i++) {
    onStep?.(i, steps[i]);
    await wait(550);
    if (store.state.demo.consolidationFail && i === 2) {
      store.log('Consolidation failed', `${courseId} · week ${CURRENT_WEEK}`, 'Previous published dataset retained');
      store.emit();
      throw Object.assign(new Error('failed'), { code: 'failed' });
    }
  }
  const students = STUDENTS[courseId];
  const result = new ConsolidatedDataset({
    courseId, week: CURRENT_WEEK, matchedStudents: students.length,
    linkedRecords: students.length * 9 + students.filter((s) => s.archetype !== 'insufficient').length * 3,
    unmatched: ORPHAN_RECORDS[courseId], createdAt: Date.now(),
  });
  store.update((s) => { s.consolidations[courseId] = result; });
  store.log('Consolidation', `${courseId} · week ${CURRENT_WEEK}`, `${result.matchedStudents} students matched, ${result.unmatched.length} unmatched record(s)`);
  store.emit();
  return result;
}

// ---------------- Dataset refresh (risk-score import) + Observer notification ----------------
/** Subject: observers are notified after every successful refresh (US-07 / UC-06). */
class RefreshPublisher {
  constructor() { this.observers = []; }
  subscribe(o) { this.observers.push(o); }
  notify(event) { this.observers.forEach((o) => o.update(event)); }
}
export const refreshPublisher = new RefreshPublisher();

/** Observer 1: personal data alerts on the at-risk count card. */
refreshPublisher.subscribe({
  name: 'DataAlertObserver',
  update({ now, before, after }) {
    for (const alert of store.state.alerts) {
      const prev = before[alert.courseId] ?? 0;
      const count = after[alert.courseId] ?? 0;
      if (alert.shouldTrigger(count, prev, now)) {
        alert.lastTriggeredAt = now;
        const course = COURSES.find((c) => c.id === alert.courseId);
        store.state.notifications.unshift(new Notification({
          id: nextId('n'), lecturerId: alert.lecturerId, channel: 'alert', courseId: alert.courseId, createdAt: now,
          title: `Data alert: ${course.id} at-risk count is ${count}`,
          body: `The number of students who meet the agreed risk criteria in ${course.id} ${course.name} rose from ${prev} to ${count}, above your alert threshold of ${alert.threshold}.${alert.email ? ' A copy was sent to your university email.' : ''}`,
          payload: { prev, count, threshold: alert.threshold },
        }));
      }
    }
  },
});

/** Observer 2: email subscriptions, sent after the first scheduled refresh of the day. */
refreshPublisher.subscribe({
  name: 'EmailSubscriptionObserver',
  update({ now, after, dayKey }) {
    for (const sub of store.state.subscriptions) {
      if (!sub.isDue(dayKey)) continue;
      sub.lastSentDay = dayKey;
      const course = COURSES.find((c) => c.id === sub.courseId);
      const list = atRiskStudents(sub.courseId);
      store.state.notifications.unshift(new Notification({
        id: nextId('n'), lecturerId: sub.lecturerId, channel: 'email', courseId: sub.courseId, createdAt: now + 60e3,
        title: `Subscription: At-risk students — ${course.id}`,
        body: `${after[sub.courseId] ?? 0} students in ${course.id} meet the agreed risk criteria. The subscribed view was emailed to ${USERS.lecturer.email}.`,
        payload: { students: list.map((s) => ({ id: s.id, name: s.name, score: s.score })) },
      }));
    }
  },
});

export async function runRefresh(onStep) {
  if (store.state.refreshRunning) throw Object.assign(new Error('busy'), { code: 'busy' });
  store.update((s) => { s.refreshRunning = true; });
  const steps = ['Import Passed risk-score CSV files', 'Refresh semantic model', 'Evaluate agreed risk criteria', 'Publish and notify'];
  const started = Date.now();
  const before = Object.fromEntries(COURSES.map((c) => [c.id, atRiskStudents(c.id).length]));
  try {
    for (let i = 0; i < steps.length; i++) {
      onStep?.(i, steps[i]);
      await wait(650);
      if (store.state.demo.refreshFail && i === 1) throw Object.assign(new Error('failed'), { code: 'failed' });
    }
    const live = store.state.versions.find((v) => v.version === store.state.liveVersion);
    const courseWeeks = { ...live.courseWeeks };
    const moved = [];
    const excluded = [];
    const imports = {};
    for (const c of COURSES) {
      const cons = store.state.consolidations[c.id];
      const risk = store.latestFile(c.id, CURRENT_WEEK, 'risk_scores');
      if (cons?.week === CURRENT_WEEK && risk?.status === FileStatus.PASSED) {
        // Adapter: external CSV rows → internal RiskScore objects, matched to students in this course (AC-20).
        // Seeded files keep only a row count in the prototype, so their rows are rebuilt from the synthetic data.
        const rows = risk.rows?.length ? risk.rows : riskCsvRows(c.id, CURRENT_WEEK);
        const { matched, summary } = matchRiskRows(rows, { courseId: c.id, week: CURRENT_WEEK, studentIds: STUDENTS[c.id].map((st) => st.id), fileName: risk.filename, at: Date.now() });
        const byId = Object.fromEntries(STUDENTS[c.id].map((st) => [st.id, st]));
        for (const rs of matched) byId[rs.studentId].riskByWeek[CURRENT_WEEK] = rs.score;
        imports[c.id] = summary;
        courseWeeks[c.id] = CURRENT_WEEK;
        moved.push(c.id);
      } else if (cons?.week === CURRENT_WEEK && risk && risk.status !== FileStatus.PASSED) {
        excluded.push(`${c.id} risk scores (${risk.status})`);
      }
    }
    const version = store.state.liveVersion + 1;
    const now = Date.now();
    const skippedNotes = Object.values(imports).filter((i) => i.skipped).map((i) => `${i.courseId}: ${i.skipped} risk-score row${i.skipped > 1 ? 's' : ''} not used`);
    store.update((s) => {
      s.versions.push(new PublishedVersion({ version, publishedAt: now, courseWeeks, note: moved.length ? `Week ${CURRENT_WEEK} published for ${moved.join(', ')}` : 'No new data' }));
      s.liveVersion = version;
      Object.assign(s.riskImports, imports);
      s.refreshHistory.push({ id: nextId('r'), at: now, ok: true, version, durationMin: Math.max(1, Math.round((now - started) / 60000)), note: `${moved.length} course(s) moved to week ${CURRENT_WEEK}${excluded.length ? `; excluded: ${excluded.join(', ')}` : ''}${skippedNotes.length ? `; ${skippedNotes.join('; ')}` : ''}` });
    });
    for (const i of Object.values(imports)) {
      store.log('Risk-score import', `${i.courseId} · week ${i.week}`, `${i.imported} of ${i.total} rows matched${i.skipped ? `; ${i.skipped} not used (${i.unmatched.length} unmatched, ${i.invalid.length} unreadable)` : ''}`, 'System');
    }
    const after = Object.fromEntries(COURSES.map((c) => [c.id, atRiskStudents(c.id).length]));
    const dayKey = new Date(now).toISOString().slice(0, 10);
    store.update(() => refreshPublisher.notify({ now, before, after, dayKey }));
    store.log('Dataset refresh', `Version ${version}`, `Published. Week ${CURRENT_WEEK}: ${moved.join(', ') || 'none'}`, 'System');
    store.emit();
    return { version, moved, excluded, before, after };
  } catch (e) {
    store.update((s) => {
      s.refreshHistory.push({ id: nextId('r'), at: Date.now(), ok: false, version: null, durationMin: 1, note: `Refresh failed during model refresh. Version ${s.liveVersion} stayed live.` });
    });
    store.log('Dataset refresh failed', `Version ${store.state.liveVersion} retained`, 'Previous valid dataset remains on the dashboard', 'System');
    store.emit();
    throw e;
  } finally {
    store.update((s) => { s.refreshRunning = false; });
  }
}
