// Processing layer — validation rules (Strategy). Each dataset type is checked by its own rule set,
// mirroring the Power Query validation queries described for UC-02.
import { ValidationIssue } from '../data/models.js';
import { typeByKey } from '../ingestion/datasetTypes.js';

export const ISSUE_TYPES = {
  template: { label: 'Template mismatch', why: 'SAGE cannot map columns that do not follow the agreed template.' },
  missing: { label: 'Missing values', why: 'Empty required values would make averages and risk inputs incomplete.' },
  format: { label: 'Invalid format', why: 'Values in the wrong format cannot be compared across weeks or courses.' },
  duplicate: { label: 'Duplicate records', why: 'Duplicates would double-count activity and inflate engagement.' },
  identifier: { label: 'Inconsistent identifiers', why: 'Records with malformed or mismatched IDs could be linked to the wrong student or course.' },
};

const ID_PATTERN = /^s\d{7}$/;
const COURSE_PATTERN = /^[A-Z]{4}\d{4}$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const isValidDate = (v) => {
  const m = DATE_PATTERN.exec(v);
  if (!m) return false;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
};

/** Abstract strategy. */
export class ValidationRule {
  constructor(name) { this.name = name; }
  // eslint-disable-next-line no-unused-vars
  check(rows, ctx) { return []; }
}

export class TemplateRule extends ValidationRule {
  constructor(columns) { super('Agreed column template'); this.columns = columns; }
  check(rows, ctx) {
    if (!ctx.headers) return [];
    const missing = this.columns.filter((c) => !ctx.headers.includes(c));
    return missing.map((c) => new ValidationIssue({
      type: 'template', row: 1, field: c, value: '(column absent)',
      problem: `Required column "${c}" is not in the header row.`,
      action: `Download the ${ctx.typeLabel} template and add the "${c}" column, then upload the file again.`,
    }));
  }
}

export class RequiredFieldsRule extends ValidationRule {
  constructor(fields) { super('Required fields'); this.fields = fields; }
  check(rows) {
    const issues = [];
    rows.forEach((r, i) => this.fields.forEach((f) => {
      if (r[f] == null || String(r[f]).trim() === '') {
        issues.push(new ValidationIssue({ type: 'missing', row: i + 2, field: f, value: '(empty)', problem: `"${f}" is empty.`, action: `Fill in "${f}" for row ${i + 2} from the source system export, or remove the row if it is not a valid record.` }));
      }
    }));
    return issues;
  }
}

export class FormatRule extends ValidationRule {
  constructor(specs) { super('Field formats'); this.specs = specs; }
  check(rows) {
    const issues = [];
    rows.forEach((r, i) => {
      for (const [field, kind] of Object.entries(this.specs)) {
        const v = r[field];
        if (v == null || v === '') continue;
        let ok = true, expected = '';
        if (kind === 'date') { ok = isValidDate(v); expected = 'a real date as YYYY-MM-DD'; }
        if (kind === 'int') { ok = /^\d+$/.test(v); expected = 'a whole number'; }
        if (kind === 'mark') { ok = /^\d+(\.\d+)?$/.test(v) && +v <= 100; expected = 'a number from 0 to 100'; }
        if (kind === 'prob') { ok = /^0?\.\d+$|^[01](\.0+)?$/.test(v) && +v <= 1; expected = 'a number from 0 to 1'; }
        if (!ok) issues.push(new ValidationIssue({ type: 'format', row: i + 2, field, value: v, problem: `"${v}" is not ${expected}.`, action: `Correct "${field}" in row ${i + 2} to ${expected}.` }));
      }
    });
    return issues;
  }
}

export class DuplicateKeyRule extends ValidationRule {
  constructor(keys) { super('Duplicate records'); this.keys = keys; }
  check(rows) {
    const seen = new Map();
    const issues = [];
    rows.forEach((r, i) => {
      const k = this.keys.map((f) => r[f]).join('|');
      if (seen.has(k)) {
        issues.push(new ValidationIssue({ type: 'duplicate', row: i + 2, field: this.keys.join(' + '), value: k.replaceAll('|', ' · '), problem: `Same key as row ${seen.get(k)}.`, action: `Keep one of rows ${seen.get(k)} and ${i + 2} and delete the other before uploading again.` }));
      } else seen.set(k, i + 2);
    });
    return issues;
  }
}

export class IdentifierConsistencyRule extends ValidationRule {
  constructor() { super('Identifier consistency'); }
  check(rows, ctx) {
    const issues = [];
    rows.forEach((r, i) => {
      if ('student_id' in r && r.student_id && !ID_PATTERN.test(r.student_id)) {
        issues.push(new ValidationIssue({ type: 'identifier', row: i + 2, field: 'student_id', value: r.student_id, problem: `"${r.student_id}" does not follow the agreed student ID rule (s + 7 digits).`, action: 'Look up the student in the source system and replace the ID with the official s####### value.' }));
      }
      if ('course_id' in r && r.course_id && (!COURSE_PATTERN.test(r.course_id) || (ctx.courseId && r.course_id !== ctx.courseId))) {
        issues.push(new ValidationIssue({ type: 'identifier', row: i + 2, field: 'course_id', value: r.course_id, problem: `"${r.course_id}" does not match the course this file was uploaded for (${ctx.courseId}).`, action: `Change the course ID to ${ctx.courseId}, or upload this row with the correct course's file.` }));
      }
    });
    return issues;
  }
}

/** Strategy registry: picks the rule set for a dataset type. */
const FORMAT_SPECS = {
  student_info: { cohort_year: 'int' },
  course_info: {},
  registrations: { registration_date: 'date' },
  assessments: { due_date: 'date', submitted_date: 'date', mark: 'mark' },
  lms_activity: { week: 'int', activity_count: 'int', last_access_date: 'date' },
  risk_scores: { risk_score: 'prob', scoring_date: 'date' },
};
const REQUIRED = {
  student_info: ['student_id', 'full_name', 'enrolment_status'],
  course_info: ['course_id', 'course_name', 'semester'],
  registrations: ['student_id', 'course_id', 'status'],
  assessments: ['student_id', 'course_id', 'assessment_id', 'submission_status'],
  lms_activity: ['student_id', 'course_id', 'week', 'activity_type', 'activity_count'],
  risk_scores: ['student_id', 'course_id', 'risk_score', 'model_version', 'scoring_date'],
};

export function rulesFor(typeKey) {
  const t = typeByKey[typeKey];
  return [
    new TemplateRule(t.columns),
    new RequiredFieldsRule(REQUIRED[typeKey]),
    new FormatRule(FORMAT_SPECS[typeKey]),
    new DuplicateKeyRule(t.key_fields),
    new IdentifierConsistencyRule(),
  ];
}
