// Semantic-model measures (the DAX layer of the Power BI model), written as plain functions.
// Every number on a report page comes from here so the calculations stay in one place (NFR-21, NFR-26).
import { store } from './dataStore.js';
import { STUDENTS, MODEL } from './seed.js';
import { RiskBand } from './models.js';

const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function liveWeek(courseId) {
  return store.courseWeek(courseId);
}

export function modelStatus() {
  const m = store.state.demo.modelBelow ? { ...MODEL.lowVersion } : { version: MODEL.version, recall: MODEL.recall, precision: MODEL.precision };
  const meets = m.recall >= 0.75 && m.precision >= 0.6;
  return { ...m, meets, indicative: !meets, trainedOn: MODEL.trainedOn };
}

export function riskScoreOf(student, week) {
  if (store.state.demo.noRiskResults) return null;
  return student.riskByWeek[week] ?? null;
}

export function studentMetrics(student, week = liveWeek(student.courseId)) {
  const due = student.assessments.filter((a) => a.week <= week && a.status !== 'Not enrolled yet');
  const marks = due.filter((a) => a.mark != null).map((a) => a.mark);
  const submitted = due.filter((a) => a.status === 'Submitted' || a.status === 'Late').length;
  const lmsSeries = student.weekly.filter((w) => w.week <= week);
  const known = lmsSeries.filter((w) => w.lms != null);
  const current = lmsSeries.find((w) => w.week === week)?.lms ?? null;
  const early = avg(known.slice(0, 2).map((w) => w.lms));
  const recent = known.length ? known[known.length - 1].lms : null;
  const lmsTrend = early && recent != null && known.length >= 3 ? (recent - early) / early : null;
  const score = riskScoreOf(student, week);
  const prevScore = week > 2 ? riskScoreOf(student, week - 1) : null;
  const criteria = store.state.criteria;
  return {
    id: student.id, name: student.name, program: student.program, courseId: student.courseId, student,
    avgMark: marks.length ? avg(marks) : null,
    submissionRate: due.length ? submitted / due.length : null,
    missing: due.filter((a) => a.status === 'Missing').length,
    late: due.filter((a) => a.status === 'Late').length,
    lmsCurrent: current,
    lmsTotal: known.reduce((s, w) => s + w.lms, 0),
    lmsTrend,
    lmsSeries,
    lastAccess: student.lastAccess,
    score,
    band: criteria.classify(score),
    meets: criteria.meets(score),
    newlyMeets: criteria.meets(score) && !criteria.meets(prevScore),
  };
}

export function courseStudents(courseId) {
  const week = liveWeek(courseId);
  return STUDENTS[courseId].map((s) => studentMetrics(s, week));
}

export function atRiskStudents(courseId) {
  return courseStudents(courseId).filter((m) => m.meets).sort((a, b) => b.score - a.score);
}

export function courseKpis(courseId) {
  const week = liveWeek(courseId);
  const rows = courseStudents(courseId);
  const prevRows = STUDENTS[courseId].map((s) => studentMetrics(s, week - 1));
  const lmsNow = rows.map((r) => r.lmsCurrent).filter((x) => x != null);
  const lmsPrev = prevRows.map((r) => r.lmsCurrent).filter((x) => x != null);
  const k = (xs) => avg(xs.filter((x) => x != null));
  const res = {
    week,
    students: rows.length,
    avgMark: k(rows.map((r) => r.avgMark)),
    avgMarkPrev: k(prevRows.map((r) => r.avgMark)),
    submissionRate: k(rows.map((r) => r.submissionRate)),
    submissionRatePrev: k(prevRows.map((r) => r.submissionRate)),
    lmsPerStudent: lmsNow.length ? avg(lmsNow) : null,
    lmsPerStudentPrev: lmsPrev.length ? avg(lmsPrev) : null,
    atRisk: rows.filter((r) => r.meets).length,
    atRiskPrev: prevRows.filter((r) => r.meets).length,
    monitor: rows.filter((r) => r.band === RiskBand.MONITOR).length,
    unavailable: rows.filter((r) => r.band == null).length, // AF-05.3: no result, so no band
    newlyMeets: rows.filter((r) => r.newlyMeets).length,
  };
  return res;
}

/** Weekly trend for the class: LMS activity per student and average mark of work due that week. */
export function weeklyTrend(courseId) {
  const week = liveWeek(courseId);
  const students = STUDENTS[courseId];
  const out = [];
  for (let w = 1; w <= week; w++) {
    const lms = students.map((s) => s.weekly.find((x) => x.week === w)?.lms).filter((x) => x != null);
    const marks = students.flatMap((s) => s.assessments.filter((a) => a.week === w && a.mark != null).map((a) => a.mark));
    const atRisk = w >= 2 ? students.filter((s) => store.state.criteria.meets(riskScoreOf(s, w))).length : null;
    const dueNow = students.flatMap((s) => s.assessments.filter((a) => a.week === w && a.status !== 'Not enrolled yet'));
    const submission = dueNow.length ? +((dueNow.filter((a) => a.status !== 'Missing').length / dueNow.length) * 100).toFixed(1) : null;
    out.push({ week: w, label: `Wk ${w}`, lms: lms.length ? +avg(lms).toFixed(1) : null, lmsMissing: lms.length === 0, mark: marks.length ? +avg(marks).toFixed(1) : null, submission, atRisk });
  }
  return out;
}

/** At-risk count after each refresh, for the alert card sparkline. */
export function atRiskHistory(courseId) {
  return weeklyTrend(courseId).filter((w) => w.atRisk != null).map((w) => ({ week: w.week, count: w.atRisk }));
}

/** Plain-language observed indicators shown next to a risk result. These are descriptive, not a model explanation. */
export function observedIndicators(m) {
  const peers = courseStudents(m.courseId);
  const medMark = median(peers.map((p) => p.avgMark).filter((x) => x != null));
  const medLms = median(peers.map((p) => p.lmsCurrent).filter((x) => x != null));
  const out = [];
  if (m.missing > 0) out.push({ tone: 'concern', text: `Has not handed in ${m.missing} piece${m.missing > 1 ? 's' : ''} of work` });
  if (m.late > 0) out.push({ tone: 'watch', text: `Handed in ${m.late} piece${m.late > 1 ? 's' : ''} of work late` });
  if (m.lmsTrend != null && m.lmsTrend <= -0.3) out.push({ tone: 'concern', text: `Online activity is ${Math.round(-m.lmsTrend * 100)}% lower than in the first weeks` });
  if (m.lmsCurrent != null && medLms && m.lmsCurrent < medLms * 0.6) out.push({ tone: 'watch', text: `Much less active online than classmates this week (${m.lmsCurrent} vs a typical ${Math.round(medLms)})` });
  if (m.avgMark != null && medMark && m.avgMark < medMark - 12) out.push({ tone: 'watch', text: `Average mark ${Math.round(m.avgMark)}, below the typical ${Math.round(medMark)} in this class` });
  if (!out.length) out.push({ tone: 'ok', text: 'Nothing unusual in marks or online activity this week' });
  return out;
}

export function weeklyBrief(courseId) {
  const k = courseKpis(courseId);
  const trend = weeklyTrend(courseId);
  const known = trend.filter((t) => t.lms != null);
  const last = known[known.length - 1];
  const prev = known[known.length - 2];
  const lmsDelta = last && prev ? (last.lms - prev.lms) / prev.lms : null;
  const lines = [];
  if (store.state.demo.noRiskResults) lines.push({ key: 'risk', text: 'Risk results are not available this week, so no students are flagged.' });
  else if (k.newlyMeets > 0) lines.push({ key: 'risk', strong: `${k.newlyMeets} student${k.newlyMeets > 1 ? 's' : ''}`, text: `newly flagged as needing support (${k.atRisk} in total).` });
  else lines.push({ key: 'risk', strong: `${k.atRisk} student${k.atRisk === 1 ? '' : 's'}`, text: 'flagged as needing support, the same as last week.' });
  if (lmsDelta != null) lines.push({ key: 'lms', strong: `Online activity ${lmsDelta < 0 ? 'went down' : 'went up'} ${Math.abs(Math.round(lmsDelta * 100))}%`, text: `compared with the week before.` });
  const missingWeek = trend.find((t) => t.lmsMissing);
  if (missingWeek) lines.push({ key: 'gap', strong: `Week ${missingWeek.week} online activity is missing`, text: 'so that week is left blank.' });
  else if (k.submissionRate != null) lines.push({ key: 'sub', strong: `${Math.round(k.submissionRate * 100)}% of work`, text: 'due so far has been handed in.' });
  return lines;
}
