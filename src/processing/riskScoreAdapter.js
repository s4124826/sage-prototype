// Processing layer — Adapter (UC-05). The external Python model writes a CSV with its own column names
// and text values (student_id, course_id, risk_score, model_version, scoring_date). SAGE's internal
// model expects RiskScore objects with a numeric score. The adapter converts one into the other, so
// the model's output format can change without touching the semantic model, measures or report pages.
import { RiskScore } from '../data/models.js';

const toRiskScore = (r) => new RiskScore({
  studentId: r.student_id,
  courseId: r.course_id,
  score: Number.parseFloat(r.risk_score),
  modelVersion: r.model_version,
  scoringDate: r.scoring_date,
});
const isValidScore = (rs) => Number.isFinite(rs.score) && rs.score >= 0 && rs.score <= 1;

export class RiskScoreCsvAdapter {
  /** Converts validated CSV rows into RiskScore objects; rows that cannot be read are skipped. */
  static toRiskScores(rows = []) {
    return rows.map(toRiskScore).filter(isValidScore);
  }

  /** Same conversion, but also returns the rows it could not read, so the refresh can report them (AC-20). */
  static convert(rows = []) {
    const scores = [];
    const invalid = [];
    rows.forEach((r, i) => {
      const rs = toRiskScore(r);
      if (isValidScore(rs)) scores.push(rs);
      else invalid.push({ row: i + 2, studentId: r.student_id, value: r.risk_score });
    });
    return { scores, invalid };
  }
}

/** AC-20 / NFR-18: links each converted score to a student and course in the consolidated data.
 *  Rows that do not match, or cannot be read, are counted and reported, never attached to a student.
 *  Returns the matched scores and a summary that the refresh stores per course (state.riskImports). */
export function matchRiskRows(rows, { courseId, week, studentIds, fileName, at }) {
  const { scores, invalid } = RiskScoreCsvAdapter.convert(rows);
  const known = new Set(studentIds);
  const matched = [];
  const unmatched = [];
  for (const rs of scores) {
    if (rs.courseId === courseId && known.has(rs.studentId)) matched.push(rs);
    else unmatched.push({ studentId: rs.studentId, courseId: rs.courseId, reason: rs.courseId !== courseId ? 'course' : 'student' });
  }
  const first = matched[0] || scores[0];
  return {
    matched,
    summary: {
      courseId, week, fileName, at,
      total: rows.length,
      imported: matched.length,
      unmatched,
      invalid,
      skipped: unmatched.length + invalid.length,
      scoringDate: first?.scoringDate ?? null,
      modelVersion: first?.modelVersion ?? null,
    },
  };
}
