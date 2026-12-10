// Processing layer — Adapter (UC-05). The external Python model writes a CSV with its own column names
// and text values (student_id, course_id, risk_score, model_version, scoring_date). SAGE's internal
// model expects RiskScore objects with a numeric score. The adapter converts one into the other, so
// the model's output format can change without touching the semantic model, measures or report pages.
import { RiskScore } from '../data/models.js';

export class RiskScoreCsvAdapter {
  /** Converts validated CSV rows into RiskScore objects; rows that cannot be read are skipped. */
  static toRiskScores(rows = []) {
    return rows
      .map((r) => new RiskScore({
        studentId: r.student_id,
        courseId: r.course_id,
        score: Number.parseFloat(r.risk_score),
        modelVersion: r.model_version,
        scoringDate: r.scoring_date,
      }))
      .filter((rs) => Number.isFinite(rs.score) && rs.score >= 0 && rs.score <= 1);
  }
}
