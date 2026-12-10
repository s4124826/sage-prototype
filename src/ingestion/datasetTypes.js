// Agreed dataset types and column templates (C-03). Shared by the Ingestion and Processing layers.

export const DATASET_TYPES = [
  {
    key: 'student_info',
    label: 'Student information',
    short: 'Students',
    columns: ['student_id', 'full_name', 'program_code', 'enrolment_status', 'cohort_year'],
    key_fields: ['student_id'],
    example: [['s3912001', 'Nguyen Minh Anh', 'BP162', 'Enrolled', '2025']],
  },
  {
    key: 'course_info',
    label: 'Course information',
    short: 'Courses',
    columns: ['course_id', 'course_name', 'semester', 'lecturer_id'],
    key_fields: ['course_id', 'semester'],
    example: [['ISYS2101', 'Data Foundations', '2026C', 'L01']],
  },
  {
    key: 'registrations',
    label: 'Course registrations',
    short: 'Registrations',
    columns: ['student_id', 'course_id', 'registration_date', 'status'],
    key_fields: ['student_id', 'course_id'],
    example: [['s3912001', 'ISYS2101', '2026-10-05', 'Active']],
  },
  {
    key: 'assessments',
    label: 'Assessment results',
    short: 'Assessments',
    columns: ['student_id', 'course_id', 'assessment_id', 'due_date', 'submitted_date', 'mark', 'submission_status'],
    key_fields: ['student_id', 'course_id', 'assessment_id'],
    example: [['s3912001', 'ISYS2101', 'A1', '2026-10-26', '2026-10-25', '78', 'Submitted']],
  },
  {
    key: 'lms_activity',
    label: 'LMS activities',
    short: 'LMS',
    columns: ['student_id', 'course_id', 'week', 'activity_type', 'activity_count', 'last_access_date'],
    key_fields: ['student_id', 'course_id', 'week', 'activity_type'],
    example: [['s3912001', 'ISYS2101', '6', 'quiz', '7', '2026-11-13']],
  },
  {
    key: 'risk_scores',
    label: 'Risk scores (external model)',
    short: 'Risk scores',
    columns: ['student_id', 'course_id', 'risk_score', 'model_version', 'scoring_date'],
    key_fields: ['student_id', 'course_id'],
    example: [['s3912001', 'ISYS2101', '0.18', 'sage-gbm-2.1', '2026-11-14']],
    external: true,
  },
];

export const STUDENT_DATASETS = DATASET_TYPES.filter((d) => !d.external).map((d) => d.key);
export const typeByKey = Object.fromEntries(DATASET_TYPES.map((d) => [d.key, d]));
export const ACCEPTED_EXTENSIONS = ['.csv', '.xlsx'];

export function templateCsv(typeKey) {
  const t = typeByKey[typeKey];
  return [t.columns.join(','), ...t.example.map((r) => r.join(','))].join('\n') + '\n';
}
