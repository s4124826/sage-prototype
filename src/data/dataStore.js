// Data layer: single in-memory store standing in for the SharePoint library + Power BI semantic model.
// React views subscribe through useSyncExternalStore (Observer).
import {
  UploadedFile, FileStatus, ConsolidatedDataset, PublishedVersion, RiskCriteria,
  DataAlert, EmailSubscription, Notification, AuditEvent, ValidationReport,
} from './models.js';
import { COURSES, STUDENTS, USERS, CURRENT_WEEK, ORPHAN_RECORDS, MODEL, dateInWeek, riskCsvRows } from './seed.js';
import { matchRiskRows } from '../processing/riskScoreAdapter.js';
import { DATASET_TYPES, STUDENT_DATASETS } from '../ingestion/datasetTypes.js';

let idCounter = 1000;
export const nextId = (p = 'id') => `${p}-${++idCounter}`;

const H = 3600e3;
const D = 24 * H;

function initialState() {
  const now = Date.now();
  const files = [];
  // Week 5 batch: all Passed for every course (history).
  for (const c of COURSES) {
    for (const t of DATASET_TYPES) {
      files.push(new UploadedFile({
        id: nextId('f'), courseId: c.id, datasetType: t.key, week: 5, version: 1,
        filename: `${c.id}_${t.key}_wk5.${t.key === 'assessments' ? 'xlsx' : 'csv'}`,
        uploadedBy: USERS.admin.name, uploadedAt: now - 7 * D - 3 * H, status: FileStatus.PASSED,
        rowCount: t.key === 'risk_scores' ? riskCsvRows(c.id, 5).length : t.key === 'lms_activity' ? c.enrolled * 3 : t.key === 'course_info' ? 1 : c.enrolled * (t.key === 'assessments' ? 3 : 1),
        sizeKb: t.key === 'lms_activity' ? 9.4 : 3.2,
      }));
    }
  }
  // Week 6 batch.
  for (const c of COURSES) {
    for (const t of DATASET_TYPES) {
      const skip = c.id === 'ISYS2101' && (t.key === 'lms_activity' || t.key === 'risk_scores');
      if (skip) continue;
      files.push(new UploadedFile({
        id: nextId('f'), courseId: c.id, datasetType: t.key, week: 6, version: 1,
        filename: `${c.id}_${t.key}_wk6.${t.key === 'assessments' ? 'xlsx' : 'csv'}`,
        uploadedBy: USERS.admin.name, uploadedAt: now - (c.id === 'ISYS2101' ? 3 : 20) * H, status: FileStatus.PASSED,
        rowCount: t.key === 'risk_scores' ? riskCsvRows(c.id, 6).length : t.key === 'lms_activity' ? c.enrolled * 3 : t.key === 'course_info' ? 1 : c.enrolled * (t.key === 'assessments' ? 4 : 1),
        sizeKb: t.key === 'lms_activity' ? 9.7 : 3.3,
      }));
    }
  }
  files.forEach((f) => {
    if (f.status === FileStatus.PASSED) {
      f.report = new ValidationReport({ fileId: f.id, issues: [], checkedRows: f.rowCount, rulesApplied: 4, completedAt: f.uploadedAt + 4 * 60e3 });
    }
  });

  const consolidations = {};
  for (const c of COURSES) {
    const week = c.id === 'ISYS2101' ? 5 : 6;
    consolidations[c.id] = new ConsolidatedDataset({
      courseId: c.id, week, matchedStudents: STUDENTS[c.id].length,
      linkedRecords: c.enrolled * 9, unmatched: ORPHAN_RECORDS[c.id], createdAt: now - (week === 6 ? 18 : 7 * 24) * H,
    });
  }

  // AC-20: what the last import of each course's risk-score CSV matched and left out (live week 5 to start with).
  const riskImports = {};
  for (const c of COURSES) {
    const f = files.find((x) => x.courseId === c.id && x.week === 5 && x.datasetType === 'risk_scores');
    riskImports[c.id] = matchRiskRows(riskCsvRows(c.id, 5), { courseId: c.id, week: 5, studentIds: STUDENTS[c.id].map((s) => s.id), fileName: f.filename, at: now - 7 * D }).summary;
  }
  const skippedAtSeed = Object.values(riskImports).filter((i) => i.skipped).map((i) => `${i.courseId}: ${i.skipped} risk-score row${i.skipped > 1 ? 's' : ''} not used`);

  const versions = [
    new PublishedVersion({ version: 11, publishedAt: now - 21 * D, courseWeeks: { ISYS2101: 3, COSC2200: 3, BUSM2300: 3 }, note: 'Scheduled refresh' }),
    new PublishedVersion({ version: 12, publishedAt: now - 14 * D, courseWeeks: { ISYS2101: 4, COSC2200: 4, BUSM2300: 4 }, note: 'Scheduled refresh' }),
    new PublishedVersion({ version: 13, publishedAt: now - 7 * D, courseWeeks: { ISYS2101: 5, COSC2200: 5, BUSM2300: 5 }, note: 'Scheduled refresh' }),
  ];
  const refreshHistory = [
    { id: nextId('r'), at: now - 21 * D, ok: true, version: 11, durationMin: 9, note: 'Imported 3 risk-score files' },
    { id: nextId('r'), at: now - 14 * D - 2 * H, ok: false, version: null, durationMin: 3, note: 'Refresh failed (source file locked). Version 11 stayed live.' },
    { id: nextId('r'), at: now - 14 * D, ok: true, version: 12, durationMin: 11, note: 'Imported 3 risk-score files' },
    { id: nextId('r'), at: now - 7 * D, ok: true, version: 13, durationMin: 10, note: `Imported 3 risk-score files${skippedAtSeed.length ? `; ${skippedAtSeed.join('; ')}` : ''}` },
  ];

  const alerts = [new DataAlert({ id: nextId('al'), lecturerId: 'L01', courseId: 'ISYS2101', threshold: 5, frequency: 'daily', email: true, lastTriggeredAt: now - 14 * D })];
  const subscriptions = [
    new EmailSubscription({ id: nextId('sub'), lecturerId: 'L01', courseId: 'ISYS2101', active: true, lastSentDay: dateInWeek(5, 3) }),
    new EmailSubscription({ id: nextId('sub'), lecturerId: 'L01', courseId: 'COSC2200', active: false }),
  ];
  const notifications = [
    new Notification({ id: nextId('n'), lecturerId: 'L01', channel: 'email', courseId: 'ISYS2101', createdAt: now - 7 * D + 40 * 60e3, read: true,
      title: 'Subscription: At-risk students — ISYS2101', body: 'Your subscribed at-risk student view was delivered to an.nguyen@university.example after the first scheduled refresh of the day.' }),
  ];

  // Daily subscription emails for the past three weeks (weekdays only), so the message history has depth.
  for (let d = 8; d <= 26; d++) {
    const day = new Date(now - d * D).getDay();
    if (day === 0 || day === 6) continue;
    notifications.push(new Notification({ id: nextId('n'), lecturerId: 'L01', channel: 'email', courseId: 'ISYS2101', createdAt: now - d * D + 40 * 60e3, read: true,
      title: 'Subscription: At-risk students — ISYS2101', body: 'Daily at-risk student list delivered after the first refresh of the day.' }));
  }

  const audit = [
    new AuditEvent({ id: nextId('au'), at: now - 7 * D, actor: 'System', action: 'Dataset refresh', target: 'Version 13', detail: 'Published successfully' }),
    new AuditEvent({ id: nextId('au'), at: now - 20 * H, actor: USERS.admin.name, action: 'Upload', target: 'COSC2200 · 6 files (week 6)', detail: 'Stored as Pending validation' }),
    new AuditEvent({ id: nextId('au'), at: now - 19 * H, actor: USERS.admin.name, action: 'Status change', target: 'COSC2200 · 6 files', detail: 'Pending validation → Passed' }),
    new AuditEvent({ id: nextId('au'), at: now - 18 * H, actor: USERS.admin.name, action: 'Consolidation', target: 'COSC2200 · week 6', detail: '38 students matched, 1 unmatched record' }),
    new AuditEvent({ id: nextId('au'), at: now - 3 * H, actor: USERS.admin.name, action: 'Upload', target: 'ISYS2101 · 4 files (week 6)', detail: 'Stored as Pending validation' }),
  ];
  // Synthetic activity for the previous two weeks, so the activity log reads like a normal fortnight.
  const ids = COURSES.map((c) => c.id);
  for (let d = 2; d <= 13; d++) {
    const base = now - d * D;
    const wd = new Date(base).getDay();
    if (wd === 0 || wd === 6) continue;
    const cid = ids[d % ids.length];
    audit.push(new AuditEvent({ id: nextId('au'), at: base - 2 * H, actor: USERS.lecturer.name, action: 'Sign-in', target: USERS.lecturer.email, detail: 'Entra ID SSO with MFA' }));
    audit.push(new AuditEvent({ id: nextId('au'), at: base - 60e3 * 50, actor: USERS.lecturer.name, action: 'Viewed student', target: `${ids[d % 2]} · 1 student`, detail: 'Opened a student page' }));
    if (d % 3 !== 1) audit.push(new AuditEvent({ id: nextId('au'), at: base - 5 * H, actor: USERS.admin.name, action: 'Upload', target: `${cid} · ${2 + (d % 3)} files`, detail: 'Stored as Pending validation' }));
    if (d % 3 !== 1) audit.push(new AuditEvent({ id: nextId('au'), at: base - 4 * H, actor: USERS.admin.name, action: 'Status change', target: `${cid} · ${2 + (d % 3)} files`, detail: d % 4 === 0 ? 'Pending validation → Requires correction' : 'Pending validation → Passed' }));
    if (d % 4 === 0) audit.push(new AuditEvent({ id: nextId('au'), at: base - 3 * H, actor: USERS.admin.name, action: 'Consolidation', target: cid, detail: 'Five files combined' }));
    if (d === 9) audit.push(new AuditEvent({ id: nextId('au'), at: base - 1 * H, actor: USERS.lecturer.name, action: 'Alert changed', target: 'ISYS2101', detail: 'Alert level set to more than 5 students' }));
    audit.push(new AuditEvent({ id: nextId('au'), at: base + 30 * 60e3, actor: 'System', action: 'Daily email sent', target: 'ISYS2101', detail: 'Daily student list to 1 lecturer' }));
  }
  audit.sort((a, b) => b.at - a.at);

  return {
    session: null, // { user, persona }
    files,
    consolidations,
    versions,
    liveVersion: 13,
    refreshHistory,
    riskImports,
    refreshRunning: false,
    criteria: new RiskCriteria({ reviewThreshold: 0.7, monitorThreshold: 0.45, updatedBy: USERS.admin.name, updatedAt: now - 30 * D }),
    criteriaLog: [{ at: now - 30 * D, by: USERS.admin.name, change: 'Initial criteria: Review suggested ≥ 0.70, Monitor ≥ 0.45', version: '1.0' }],
    model: { ...MODEL, active: 'standard' },
    alerts,
    subscriptions,
    notifications,
    audit,
    toasts: [],
    blueprint: false,
    theme: 'light',
    demo: { uploadDrop: false, validationInterrupt: false, consolidationFail: false, refreshFail: false, noRiskResults: false, modelBelow: false },
  };
}

class DataStore {
  constructor() {
    this.state = initialState();
    this.listeners = new Set();
    this.version = 0;
  }
  subscribe = (fn) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.version;
  emit() {
    this.version++;
    this.listeners.forEach((l) => l());
  }
  update(mutator) {
    mutator(this.state);
    this.emit();
  }
  reset() {
    const keep = { session: this.state.session, theme: this.state.theme };
    this.state = { ...initialState(), ...keep };
    this.emit();
  }
  log(action, target, detail, actor) {
    this.state.audit.unshift(new AuditEvent({ id: nextId('au'), at: Date.now(), actor: actor || this.state.session?.user?.name || 'System', action, target, detail }));
  }
  toast(kind, title, body) {
    const id = nextId('t');
    this.state.toasts.push({ id, kind, title, body });
    this.emit();
    setTimeout(() => this.update((s) => { s.toasts = s.toasts.filter((t) => t.id !== id); }), 6000);
  }

  // ---- Queries used by several layers ----
  courseWeek(courseId) {
    const v = this.state.versions.find((x) => x.version === this.state.liveVersion);
    return v ? v.courseWeeks[courseId] : CURRENT_WEEK;
  }
  filesFor(courseId, week) {
    return this.state.files.filter((f) => f.courseId === courseId && f.week === week);
  }
  latestFile(courseId, week, type) {
    return this.filesFor(courseId, week).filter((f) => f.datasetType === type).sort((a, b) => b.uploadedAt - a.uploadedAt)[0];
  }
  studentDatasetsPassed(courseId, week) {
    return STUDENT_DATASETS.every((t) => this.latestFile(courseId, week, t)?.status === FileStatus.PASSED);
  }
}

// Singleton: one shared store stands in for the single published semantic model and SharePoint library,
// so every page, measure and alert reads the same data and the same agreed risk criteria.
export const store = new DataStore();
export { COURSES, STUDENTS, USERS };
