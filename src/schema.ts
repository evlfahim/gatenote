export type Decision = 'go' | 'no-go' | 'pending';
export type Severity = 'low' | 'medium' | 'high' | 'critical';

export interface TestEvidence {
  id: string;
  label: string;
  output: string;
  ciUrl?: string;
  addedAt: string;
}

export interface Screenshot {
  id: string;
  path: string;
  caption?: string;
  addedAt: string;
}

export interface Risk {
  id: string;
  title: string;
  severity: Severity;
  mitigation: string;
}

export interface Rollback {
  steps: string[];
  owner: string;
}

export interface DecisionRecord {
  decision: Decision;
  rationale: string;
  owner: string;
  decidedAt: string;
}

export interface ReleaseNote {
  id: string;
  title: string;
  summary: string;
  tests: TestEvidence[];
  screenshots: Screenshot[];
  risks: Risk[];
  rollback: Rollback;
  owner: string;
  decision: DecisionRecord | null;
  history?: DecisionRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const DECISIONS: Decision[] = ['go', 'no-go', 'pending'];
const SEVERITIES: Severity[] = ['low', 'medium', 'high', 'critical'];

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

export function validateReleaseNote(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { valid: false, errors: ['note must be an object'] };
  }
  const n = input as Record<string, unknown>;

  if (!isNonEmptyString(n.id)) errors.push('id is required');
  if (!isNonEmptyString(n.title)) errors.push('title is required');
  if (!isNonEmptyString(n.summary)) errors.push('summary is required');
  if (!isNonEmptyString(n.owner)) errors.push('owner is required');

  if (!Array.isArray(n.tests)) {
    errors.push('tests must be an array');
  } else {
    n.tests.forEach((t, i) => {
      if (typeof t !== 'object' || t === null) { errors.push(`tests[${i}] must be an object`); return; }
      const tt = t as Record<string, unknown>;
      if (!isNonEmptyString(tt.id)) errors.push(`tests[${i}].id is required`);
      if (!isNonEmptyString(tt.label)) errors.push(`tests[${i}].label is required`);
      if (typeof tt.output !== 'string') errors.push(`tests[${i}].output must be a string`);
      if (tt.ciUrl !== undefined && typeof tt.ciUrl !== 'string') errors.push(`tests[${i}].ciUrl must be a string`);
    });
  }

  if (!Array.isArray(n.screenshots)) {
    errors.push('screenshots must be an array');
  } else {
    n.screenshots.forEach((s, i) => {
      if (typeof s !== 'object' || s === null) { errors.push(`screenshots[${i}] must be an object`); return; }
      const ss = s as Record<string, unknown>;
      if (!isNonEmptyString(ss.id)) errors.push(`screenshots[${i}].id is required`);
      if (!isNonEmptyString(ss.path)) errors.push(`screenshots[${i}].path is required`);
    });
  }

  if (!Array.isArray(n.risks)) {
    errors.push('risks must be an array');
  } else {
    n.risks.forEach((r, i) => {
      if (typeof r !== 'object' || r === null) { errors.push(`risks[${i}] must be an object`); return; }
      const rr = r as Record<string, unknown>;
      if (!isNonEmptyString(rr.id)) errors.push(`risks[${i}].id is required`);
      if (!isNonEmptyString(rr.title)) errors.push(`risks[${i}].title is required`);
      if (!SEVERITIES.includes(rr.severity as Severity)) errors.push(`risks[${i}].severity must be one of ${SEVERITIES.join(', ')}`);
      if (!isNonEmptyString(rr.mitigation)) errors.push(`risks[${i}].mitigation is required`);
    });
  }

  if (typeof n.rollback !== 'object' || n.rollback === null) {
    errors.push('rollback is required');
  } else {
    const rb = n.rollback as Record<string, unknown>;
    if (!isStringArray(rb.steps) || rb.steps.length === 0) errors.push('rollback.steps must be a non-empty string array');
    if (!isNonEmptyString(rb.owner)) errors.push('rollback.owner is required');
  }

  if (n.decision !== null && n.decision !== undefined) {
    if (typeof n.decision !== 'object') {
      errors.push('decision must be an object or null');
    } else {
      const d = n.decision as Record<string, unknown>;
      if (!DECISIONS.includes(d.decision as Decision)) errors.push(`decision.decision must be one of ${DECISIONS.join(', ')}`);
      const isGoNoGo = d.decision === 'go' || d.decision === 'no-go';
      if (isGoNoGo) {
        if (!isNonEmptyString(d.rationale)) errors.push('decision.rationale is required for go/no-go decisions');
        if (!isNonEmptyString(d.owner)) errors.push('decision.owner is required for go/no-go decisions');
      } else {
        if (d.rationale !== undefined && d.rationale !== null && typeof d.rationale !== 'string') errors.push('decision.rationale must be a string');
        if (d.owner !== undefined && d.owner !== null && typeof d.owner !== 'string') errors.push('decision.owner must be a string');
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function assertValidReleaseNote(input: unknown): asserts input is ReleaseNote {
  const r = validateReleaseNote(input);
  if (!r.valid) throw new Error(`Invalid release note: ${r.errors.join('; ')}`);
}
