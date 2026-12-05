import type { CircuitAnalysis } from '../../connectivity';
import type { PlacedComponent } from '../../types';
import {
  verifyCircuitAndSketch,
  type CircuitVerificationIssue,
} from './CircuitVerifier';

export interface CircuitCompatibilityIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

/**
 * Delegates to the real netlist + alias-resolving CircuitVerifier while preserving
 * the lightweight CircuitCompatibilityIssue shape for existing consumers.
 */
export function evaluateCircuitCompatibility(
  code: string,
  components: PlacedComponent[],
  analysis: CircuitAnalysis,
): CircuitCompatibilityIssue[] {
  const result = verifyCircuitAndSketch(code, components, [], analysis);
  return result.issues.map((issue: CircuitVerificationIssue) => ({
    id: issue.id,
    severity: issue.severity,
    title: issue.title,
    message: issue.message,
  }));
}
