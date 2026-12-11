// Domain classes (Data layer). Names match the SAGE class diagram so the prototype,
// the class diagram and the sequence diagrams use one vocabulary.

export const FileStatus = Object.freeze({
  PENDING: 'Pending validation',
  PASSED: 'Passed',
  REQUIRES_CORRECTION: 'Requires correction',
});

export const RiskBand = Object.freeze({
  REVIEW: 'Review suggested', // meets the agreed risk criteria (at-risk)
  MONITOR: 'Monitor',
  NONE: 'No current concern',
});

/** AF-05.3 / AC-19: a student without a usable result is labelled with this text, but it is NOT a risk band.
 *  A1 UC-05 post-condition: "Unavailable assessments do not generate a risk classification". */
export const RESULT_UNAVAILABLE = 'Assessment unavailable';

export class User {
  constructor({ id, name, email, role, title }) {
    Object.assign(this, { id, name, email, role, title });
  }
}

export class Administrator extends User {
  constructor(props) {
    super({ ...props, role: 'admin' });
    this.canUpload = props.canUpload !== false;
  }
}

export class Lecturer extends User {
  constructor(props) {
    super({ ...props, role: 'lecturer' });
    this.assignedCourseIds = props.assignedCourseIds || [];
  }
}

export class Course {
  constructor({ id, name, semester, lecturerId, enrolled }) {
    Object.assign(this, { id, name, semester, lecturerId, enrolled });
  }
}

export class Student {
  constructor({ id, name, program, cohort }) {
    Object.assign(this, { id, name, program, cohort });
  }
}

/** A file in the designated SharePoint library. Its status follows a small state machine. */
export class UploadedFile {
  static transitions = {
    [FileStatus.PENDING]: [FileStatus.PASSED, FileStatus.REQUIRES_CORRECTION],
    [FileStatus.REQUIRES_CORRECTION]: [],
    [FileStatus.PASSED]: [],
  };

  constructor({ id, courseId, datasetType, filename, week, uploadedBy, uploadedAt, status, rows, rowCount, sizeKb, version }) {
    Object.assign(this, { id, courseId, datasetType, filename, week, uploadedBy, uploadedAt, rows, sizeKb, version });
    this.status = status || FileStatus.PENDING;
    this.rowCount = rowCount ?? (rows ? rows.length : 0);
    this.report = null;
  }

  canMoveTo(next) {
    return UploadedFile.transitions[this.status].includes(next);
  }
}

export class ValidationIssue {
  constructor({ type, row, field, value, problem, action }) {
    Object.assign(this, { type, row, field, value, problem, action });
  }
}

export class ValidationReport {
  constructor({ fileId, issues, checkedRows, rulesApplied, completedAt }) {
    Object.assign(this, { fileId, issues, checkedRows, rulesApplied, completedAt });
  }
  get recommendedStatus() {
    return this.issues.length === 0 ? FileStatus.PASSED : FileStatus.REQUIRES_CORRECTION;
  }
  get affectedRows() {
    return new Set(this.issues.map((i) => i.row)).size;
  }
  countBy(type) {
    return this.issues.filter((i) => i.type === type).length;
  }
}

export class ConsolidatedDataset {
  constructor({ courseId, week, matchedStudents, linkedRecords, unmatched, createdAt }) {
    Object.assign(this, { courseId, week, matchedStudents, linkedRecords, unmatched, createdAt });
  }
}

export class PublishedVersion {
  constructor({ version, publishedAt, courseWeeks, note }) {
    Object.assign(this, { version, publishedAt, courseWeeks, note });
  }
}

/** Administrator-controlled parameters (NFR-26). Lecturers cannot change these. */
export class RiskCriteria {
  constructor({ reviewThreshold = 0.7, monitorThreshold = 0.45, updatedBy, updatedAt } = {}) {
    Object.assign(this, { reviewThreshold, monitorThreshold, updatedBy, updatedAt });
  }
  /** Returns a RiskBand, or null when there is no usable score (AF-05.3: no classification). */
  classify(score) {
    if (score == null) return null;
    if (score >= this.reviewThreshold) return RiskBand.REVIEW;
    if (score >= this.monitorThreshold) return RiskBand.MONITOR;
    return RiskBand.NONE;
  }
  meets(score) {
    return score != null && score >= this.reviewThreshold;
  }
}

export class RiskScore {
  constructor({ studentId, courseId, score, modelVersion, scoringDate }) {
    Object.assign(this, { studentId, courseId, score, modelVersion, scoringDate });
  }
}

/** Personal data alert on the at-risk count card. Does NOT modify RiskCriteria (C-07). */
export class DataAlert {
  constructor({ id, lecturerId, courseId, threshold, frequency = 'daily', email = true, active = true, lastTriggeredAt = null }) {
    Object.assign(this, { id, lecturerId, courseId, threshold, frequency, email, active, lastTriggeredAt });
  }
  shouldTrigger(count, previousCount, now) {
    if (!this.active) return false;
    const exceeds = count > this.threshold;
    const changed = count !== previousCount;
    const windowMs = this.frequency === 'hourly' ? 3600e3 : 24 * 3600e3;
    const frequencyOk = !this.lastTriggeredAt || now - this.lastTriggeredAt >= windowMs;
    return exceeds && changed && frequencyOk;
  }
}

export class EmailSubscription {
  constructor({ id, lecturerId, courseId, active = true, lastSentDay = null }) {
    Object.assign(this, { id, lecturerId, courseId, active, lastSentDay });
  }
  isDue(dayKey) {
    return this.active && this.lastSentDay !== dayKey;
  }
}

export class Notification {
  constructor({ id, lecturerId, channel, title, body, courseId, createdAt, read = false, payload = null }) {
    Object.assign(this, { id, lecturerId, channel, title, body, courseId, createdAt, read, payload });
  }
}

export class AuditEvent {
  constructor({ id, at, actor, action, target, detail }) {
    Object.assign(this, { id, at, actor, action, target, detail });
  }
}
