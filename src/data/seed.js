// Synthetic, fully fictional data for the prototype. No real student records are used (NFR-08).
import { mulberry32, clamp, round } from './random.js';
import { Course, Student, Lecturer, Administrator } from './models.js';

export const CURRENT_WEEK = 6;
export const WEEKS = [1, 2, 3, 4, 5, 6];
const TERM_START = new Date('2026-11-02T00:00:00+07:00');

export function weekStart(week) {
  return new Date(TERM_START.getTime() + (week - 1) * 7 * 864e5);
}
export function isoDate(d) {
  return d.toISOString().slice(0, 10);
}
export function dateInWeek(week, day) {
  return isoDate(new Date(weekStart(week).getTime() + day * 864e5));
}

export const ASSESSMENTS = [
  { id: 'Q1', name: 'Quiz 1', week: 2, weight: 10 },
  { id: 'A1', name: 'Assignment 1', week: 3, weight: 20 },
  { id: 'Q2', name: 'Quiz 2', week: 4, weight: 10 },
  { id: 'A2', name: 'Assignment 2', week: 6, weight: 25 },
];

export const USERS = {
  admin: new Administrator({ id: 'A01', name: 'Linh Pham', email: 'linh.pham@university.example', title: 'IT / Data Administrator' }),
  adminNoPermission: new Administrator({ id: 'A09', name: 'Bao Tran', email: 'bao.tran@university.example', title: 'Data officer (no upload permission)', canUpload: false }),
  lecturer: new Lecturer({ id: 'L01', name: 'Dr. An Nguyen', email: 'an.nguyen@university.example', title: 'Lecturer / Course Coordinator', assignedCourseIds: ['ISYS2101', 'COSC2200'] }),
};

export const COURSES = [
  new Course({ id: 'ISYS2101', name: 'Data Foundations', semester: '2026C', lecturerId: 'L01', enrolled: 42 }),
  new Course({ id: 'COSC2200', name: 'Web Programming', semester: '2026C', lecturerId: 'L01', enrolled: 38 }),
  new Course({ id: 'BUSM2300', name: 'Business Analytics', semester: '2026C', lecturerId: 'L02', enrolled: 36 }),
];

const FAMILY = ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Vu', 'Dang', 'Bui', 'Do', 'Ngo', 'Duong', 'Ly', 'Kim', 'Park', 'Singh', 'Lim', 'Tan', 'Garcia', 'Smith', 'Chen'];
const MIDDLE = ['Minh', 'Thanh', 'Gia', 'Ngoc', 'Hoang', 'Bao', 'Thu', 'Duc', 'Khanh', 'Anh', ''];
const GIVEN = ['Anh', 'Linh', 'Khoa', 'Mai', 'Huy', 'Trang', 'Nam', 'Vy', 'Phuc', 'Quan', 'Ha', 'Long', 'My', 'Tuan', 'Nhi', 'Son', 'Lan', 'Dat', 'Yen', 'Hieu', 'Jun', 'Ava', 'Leo', 'Mia', 'Ethan', 'Zoe'];
const PROGRAMS = ['BP162', 'BP094', 'BP214', 'BP320'];

// Fixed archetype quotas keep the demo story stable (about 15% of students meet the criteria).
const QUOTAS = {
  ISYS2101: { thriving: 20, steady: 13, declining: 5, disengaged: 3, insufficient: 1 },
  COSC2200: { thriving: 18, steady: 13, declining: 3, disengaged: 2, insufficient: 2 },
  BUSM2300: { thriving: 16, steady: 12, declining: 4, disengaged: 3, insufficient: 1 },
};

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

function riskAt(student, week, rnd) {
  const weekly = student.weekly.filter((w) => w.week <= week);
  const lmsWeeks = weekly.filter((w) => w.lms != null);
  if (student.archetype === 'insufficient' && week >= 5) return null;
  if (lmsWeeks.length < 2) return null;
  const due = student.assessments.filter((a) => a.week <= week);
  const marks = due.filter((a) => a.mark != null).map((a) => a.mark);
  const avg = marks.length ? marks.reduce((s, m) => s + m, 0) / marks.length : 60;
  const missing = due.filter((a) => a.status === 'Missing').length;
  const late = due.filter((a) => a.status === 'Late').length;
  const first = lmsWeeks[0].lms;
  const recent = lmsWeeks[lmsWeeks.length - 1].lms;
  const decline = first > 0 ? clamp((first - recent) / first, -0.5, 1) : 0;
  const x = -2.4 + 0.07 * (64 - avg) + 1.05 * missing + 0.35 * late + 2.1 * decline + 0.07 * (16 - recent) + (rnd() - 0.5) * 0.5;
  return round(clamp(sigmoid(x), 0.02, 0.98), 2);
}

function buildStudents(course, seed) {
  const rnd = mulberry32(seed);
  const students = [];
  const prefix = { ISYS2101: 39120, COSC2200: 39245, BUSM2300: 39377 }[course.id];
  const quota = QUOTAS[course.id];
  const pool = Object.entries(quota).flatMap(([k, n]) => Array(n).fill(k));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (let i = 0; i < course.enrolled; i++) {
    const archetype = pool[i] || 'steady';
    const mid = MIDDLE[Math.floor(rnd() * MIDDLE.length)];
    const name = [FAMILY[Math.floor(rnd() * FAMILY.length)], mid, GIVEN[Math.floor(rnd() * GIVEN.length)]].filter(Boolean).join(' ');
    const id = `s${prefix}${String(10 + i).padStart(2, '0')}`;
    const base = new Student({ id, name, program: PROGRAMS[Math.floor(rnd() * PROGRAMS.length)], cohort: rnd() > 0.4 ? 2025 : 2024 });

    const lmsBase = { thriving: 26, steady: 18, declining: 21, disengaged: 10, insufficient: 0 }[archetype];
    const weekly = WEEKS.map((week) => {
      let lms;
      if (archetype === 'insufficient') lms = week >= 5 ? Math.round(6 + rnd() * 6) : null;
      else if (archetype === 'declining') lms = lmsBase * (week <= 2 ? 1 : Math.pow(0.78, week - 2)) + (rnd() - 0.5) * 4;
      else if (archetype === 'disengaged') lms = lmsBase * Math.pow(0.8, week - 1) + rnd() * 2;
      else lms = lmsBase + (rnd() - 0.5) * 8;
      if (course.id === 'COSC2200' && week === 4) lms = null; // missing period (AF-04.2)
      return { week, lms: lms == null ? null : Math.max(0, Math.round(lms)) };
    });

    const markBase = { thriving: 83, steady: 69, declining: 70, disengaged: 52, insufficient: 64 }[archetype];
    const assessments = ASSESSMENTS.map((a) => {
      if (archetype === 'insufficient' && a.week < 5) return { ...a, mark: null, status: 'Not enrolled yet' };
      let status = 'Submitted';
      const r = rnd();
      if (archetype === 'declining' && a.week >= 4) status = r < 0.35 ? 'Missing' : r < 0.65 ? 'Late' : 'Submitted';
      else if (archetype === 'disengaged') status = r < 0.5 ? 'Missing' : r < 0.7 ? 'Late' : 'Submitted';
      else if (archetype === 'steady') status = r < 0.06 ? 'Late' : 'Submitted';
      else status = r < 0.02 ? 'Late' : 'Submitted';
      let mark = null;
      if (status !== 'Missing') {
        const drift = archetype === 'declining' ? -(a.week - 1) * 5 : 0;
        mark = Math.round(clamp(markBase + drift + (rnd() - 0.5) * 16 - (status === 'Late' ? 6 : 0), 15, 99));
      }
      return { ...a, mark, status };
    });

    const s = { ...base, courseId: course.id, archetype, weekly, assessments };
    const riskRnd = mulberry32(seed + i * 31);
    s.riskByWeek = {};
    for (const w of WEEKS) s.riskByWeek[w] = w >= 2 ? riskAt(s, w, riskRnd) : null;
    s.lastAccess = dateInWeek(CURRENT_WEEK - (archetype === 'disengaged' ? 1 : 0), Math.floor(rnd() * 4));
    students.push(s);
  }
  return students;
}

export const STUDENTS = {
  ISYS2101: buildStudents(COURSES[0], 2101),
  COSC2200: buildStudents(COURSES[1], 2200),
  BUSM2300: buildStudents(COURSES[2], 2300),
};

/** Records with a valid-format ID that has no unique match in student information (AF-03.2). */
export const ORPHAN_RECORDS = {
  ISYS2101: [{ dataset: 'Assessment results', row: 87, studentId: 's3888123', reason: 'Student ID not found in student information (possible late transfer).' }],
  COSC2200: [{ dataset: 'LMS activities', row: 142, studentId: 's3245991', reason: 'Student ID not found in student information.' }],
  BUSM2300: [],
};

export const MODEL = {
  version: 'sage-gbm-2.1',
  trainedOn: '2026A and 2026B course offerings (de-identified)',
  recall: 0.79,
  precision: 0.64,
  lowVersion: { version: 'sage-gbm-2.2-beta', recall: 0.68, precision: 0.57 },
};

// ---------- Sample files offered in the upload panel (simulate real exports) ----------
const ACTIVITY_TYPES = ['quiz', 'assignment', 'content'];

function lmsRows(courseId, week) {
  const rows = [];
  for (const s of STUDENTS[courseId]) {
    const total = s.weekly.find((w) => w.week === week)?.lms;
    if (total == null) continue;
    const split = [Math.round(total * 0.3), Math.round(total * 0.25)];
    split.push(Math.max(0, total - split[0] - split[1]));
    ACTIVITY_TYPES.forEach((t, k) => {
      rows.push({ student_id: s.id, course_id: courseId, week: String(week), activity_type: t, activity_count: String(split[k]), last_access_date: dateInWeek(week, (k + 1) % 5) });
    });
  }
  return rows;
}

export function sampleLmsWithErrors() {
  const rows = lmsRows('ISYS2101', 6).map((r) => ({ ...r }));
  rows[4].activity_count = '';
  rows[19].activity_count = '';
  rows[57].activity_count = '';
  rows[10].last_access_date = '2026-13-02';
  rows[23].student_id = '3912023';
  rows[71].student_id = 'S39-12034';
  rows[90].course_id = 'ISYS2110';
  rows.splice(31, 0, { ...rows[30] });
  rows.splice(65, 0, { ...rows[64] });
  return rows;
}

export function sampleLmsClean() {
  return lmsRows('ISYS2101', 6);
}

/** Rows in the model's CSV whose student ID passes the format check but is not in this course's student
 *  information (the same students as ORPHAN_RECORDS), so they cannot be matched at import (AC-20, NFR-18). */
const RISK_CSV_UNMATCHED = {
  ISYS2101: [{ student_id: 's3888123', risk_score: '0.41' }],
  COSC2200: [{ student_id: 's3245991', risk_score: '0.37' }],
  BUSM2300: [],
};

/** The risk-score CSV the external model writes for one course and week (FR-18: five columns). */
export function riskCsvRows(courseId, week) {
  const row = (studentId, score) => ({ student_id: studentId, course_id: courseId, risk_score: score, model_version: MODEL.version, scoring_date: dateInWeek(week, 2) });
  const rows = STUDENTS[courseId]
    .filter((s) => s.riskByWeek[week] != null) // students with insufficient inputs get no row (AF-05.3)
    .map((s) => row(s.id, s.riskByWeek[week].toFixed(2)));
  for (const extra of RISK_CSV_UNMATCHED[courseId] || []) rows.push(row(extra.student_id, extra.risk_score));
  return rows;
}

export function sampleRiskScores(courseId = 'ISYS2101') {
  return riskCsvRows(courseId, 6);
}

export const SAMPLE_FILES = [
  { name: 'ISYS2101_lms_activity_wk6.csv', datasetType: 'lms_activity', courseId: 'ISYS2101', build: sampleLmsWithErrors, hint: 'Has errors to find', sizeKb: 9.8 },
  { name: 'ISYS2101_lms_activity_wk6_v2.csv', datasetType: 'lms_activity', courseId: 'ISYS2101', build: sampleLmsClean, hint: 'Fixed version', sizeKb: 9.6 },
  { name: 'ISYS2101_risk_scores_wk6.csv', datasetType: 'risk_scores', courseId: 'ISYS2101', build: () => sampleRiskScores('ISYS2101'), hint: 'Risk scores from the model', sizeKb: 2.1 },
  { name: 'Week6_teaching_summary.pdf', datasetType: 'lms_activity', courseId: 'ISYS2101', build: () => [], hint: 'Wrong file type', sizeKb: 184 },
];

// ---------- Operations history for the admin dashboards (synthetic, weeks before the live week) ----------
// uploads includes re-uploads after correction; firstTry = share of files that passed on their first check.
export const OPS_HISTORY = [
  { week: 1, uploads: 21, firstTry: 0.67, issues: { template: 3, missing: 9, format: 6, duplicate: 2, identifier: 4 } },
  { week: 2, uploads: 20, firstTry: 0.75, issues: { template: 2, missing: 7, format: 5, duplicate: 1, identifier: 3 } },
  { week: 3, uploads: 19, firstTry: 0.84, issues: { template: 1, missing: 5, format: 3, duplicate: 1, identifier: 2 } },
  { week: 4, uploads: 19, firstTry: 0.84, issues: { template: 0, missing: 4, format: 3, duplicate: 0, identifier: 2 } },
  { week: 5, uploads: 18, firstTry: 0.89, issues: { template: 0, missing: 3, format: 2, duplicate: 1, identifier: 1 } },
];
