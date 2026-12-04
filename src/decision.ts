import type { Decision, DecisionRecord } from './schema.js';

export function assertDecisionGate(decision: Decision, rationale: string, owner: string): void {
  if (decision === 'go' || decision === 'no-go') {
    if (!rationale || !rationale.trim()) throw new Error('Rationale is required for go/no-go decisions');
    if (!owner || !owner.trim()) throw new Error('Owner is required for go/no-go decisions');
  }
}

export function buildDecisionRecord(decision: Decision, rationale: string, owner: string, decidedAt = new Date().toISOString()): DecisionRecord {
  assertDecisionGate(decision, rationale, owner);
  return { decision, rationale: rationale.trim(), owner: owner.trim(), decidedAt };
}
