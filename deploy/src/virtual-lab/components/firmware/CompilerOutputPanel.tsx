import {
  CheckCircle,
  Lock,
  LockOpen,
  Warning,
  WarningOctagon,
} from '@phosphor-icons/react';
import type { CircuitVerificationResult } from '../../simulation/avr/CircuitVerifier';
import type { FirmwareUiState } from '../../simulation/avr/FirmwareTypes';
import type {
  CompileSketchResult,
  EditorDiagnostic,
} from '../../simulation/avr/SketchTypes';

interface CompilerOutputPanelProps {
  isCompiling: boolean;
  verificationResult: CircuitVerificationResult | null;
  compileResult: CompileSketchResult | null;
  firmwareState: FirmwareUiState;
  isSimulationUnlocked: boolean;
  isStale: boolean;
  staleReason: string | null;
  onSelectDiagnostic: (diag: EditorDiagnostic) => void;
  onRetryCompile?: () => void;
}

export function CompilerOutputPanel({
  isCompiling,
  verificationResult,
  compileResult,
  firmwareState,
  isSimulationUnlocked,
  isStale,
  staleReason,
  onSelectDiagnostic,
  onRetryCompile,
}: CompilerOutputPanelProps) {
  const hasAnyContent =
    isCompiling ||
    Boolean(verificationResult) ||
    Boolean(compileResult) ||
    Boolean(firmwareState.error) ||
    Boolean(firmwareState.activeFirmware) ||
    isStale;

  if (!hasAnyContent) {
    return null;
  }

  const compileErrors =
    compileResult?.diagnostics.filter((d) => d.severity === 'error') ?? [];
  const compileWarnings =
    compileResult?.diagnostics.filter((d) => d.severity === 'warning') ?? [];

  const circuitStageLabel = isStale
    ? 'Changed'
    : verificationResult
      ? verificationResult.ok
        ? 'Verified'
        : `${verificationResult.errors.length} Err`
      : 'Pending';

  const compileStageLabel = isCompiling
    ? 'Compiling'
    : isStale
      ? 'Stale'
      : compileResult
        ? compileResult.ok
          ? 'Compiled'
          : 'Failed'
        : 'Pending';

  const firmwareStageLabel = firmwareState.isLoading
    ? 'Loading'
    : firmwareState.error
      ? 'Error'
      : firmwareState.activeFirmware
        ? isStale
          ? 'Held (Locked)'
          : 'Loaded'
        : 'None';

  const simStageLabel = isSimulationUnlocked ? 'Unlocked' : 'Locked';

  return (
    <div
      data-compiler-output="true"
      className="max-h-44 space-y-2 overflow-y-auto rounded-xl border border-[rgba(186,230,253,0.14)] bg-[rgba(6,13,24,0.88)] p-2.5 text-[11px]"
    >
      {/* 4-Stage Pipeline Status Strip */}
      <div
        data-pipeline-stages="true"
        className="grid grid-cols-4 gap-1 text-center text-[9.5px]"
        style={{ fontFamily: 'var(--font-mono)' }}
      >
        <div
          data-stage-circuit={circuitStageLabel}
          className={[
            'rounded border px-1 py-0.5 truncate',
            !isStale && verificationResult?.ok
              ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-300'
              : verificationResult && !verificationResult.ok
                ? 'border-red-500/40 bg-red-950/35 text-red-300'
                : 'border-[rgba(186,230,253,0.12)] bg-[rgba(15,23,42,0.5)] text-[var(--text-secondary)]',
          ].join(' ')}
        >
          1. {circuitStageLabel}
        </div>
        <div
          data-stage-compile={compileStageLabel}
          className={[
            'rounded border px-1 py-0.5 truncate',
            !isStale && compileResult?.ok
              ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-300'
              : compileResult && !compileResult.ok
                ? 'border-red-500/40 bg-red-950/35 text-red-300'
                : 'border-[rgba(186,230,253,0.12)] bg-[rgba(15,23,42,0.5)] text-[var(--text-secondary)]',
          ].join(' ')}
        >
          2. {compileStageLabel}
        </div>
        <div
          data-stage-firmware={firmwareStageLabel}
          className={[
            'rounded border px-1 py-0.5 truncate',
            firmwareState.error
              ? 'border-red-500/40 bg-red-950/35 text-red-300'
              : firmwareState.activeFirmware && !isStale
                ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-300'
                : 'border-[rgba(186,230,253,0.12)] bg-[rgba(15,23,42,0.5)] text-[var(--text-secondary)]',
          ].join(' ')}
        >
          3. {firmwareStageLabel}
        </div>
        <div
          data-stage-sim={simStageLabel}
          className={[
            'inline-flex items-center justify-center gap-1 rounded border px-1 py-0.5 truncate',
            isSimulationUnlocked
              ? 'border-[#38BDF8]/45 bg-[#0C4A6E]/35 text-[#BAE6FD]'
              : 'border-amber-500/30 bg-amber-950/25 text-amber-200',
          ].join(' ')}
        >
          {isSimulationUnlocked ? (
            <LockOpen size={10} aria-hidden="true" />
          ) : (
            <Lock size={10} aria-hidden="true" />
          )}
          <span>{simStageLabel}</span>
        </div>
      </div>

      {/* Primary Status Line */}
      {isCompiling ? (
        <div
          data-compiler-status="compiling"
          className="flex items-center gap-2 text-[var(--accent-light)]"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          <span className="h-3 w-3 animate-spin rounded-full border-2 border-[#38BDF8] border-t-transparent" />
          <span>Verifying circuit & compiling for Arduino UNO…</span>
        </div>
      ) : isStale ? (
        <div
          data-compiler-status="stale"
          className="flex items-start gap-1.5 text-amber-200"
        >
          <Warning size={14} weight="fill" className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
          <span>
            {staleReason ||
              'Circuit or sketch changed. Click Verify & Compile to unlock simulation.'}
          </span>
        </div>
      ) : verificationResult && !verificationResult.ok ? (
        <div
          data-compiler-status="verification-error"
          className="flex items-start justify-between gap-2 text-red-300"
        >
          <span className="inline-flex items-start gap-1.5 font-semibold">
            <WarningOctagon size={14} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Circuit verification failed ({verificationResult.errors.length} issue
              {verificationResult.errors.length === 1 ? '' : 's'})
            </span>
          </span>
        </div>
      ) : compileResult && !compileResult.ok ? (
        <div className="space-y-1.5">
          <div
            data-compiler-status="error"
            className="flex items-start justify-between gap-2 text-red-300"
          >
            <span className="inline-flex items-start gap-1.5 font-semibold">
              <WarningOctagon size={14} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{compileResult.message ?? 'Compilation failed'}</span>
            </span>
            <span
              className="shrink-0 text-[10px] text-red-300/75"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {compileErrors.length > 0 ? `${compileErrors.length} err` : compileResult.errorCode}
              {compileWarnings.length > 0 ? ` · ${compileWarnings.length} warn` : ''}
            </span>
          </div>
          {onRetryCompile &&
            (compileResult.errorCode === 'COMPILER_UNREACHABLE' ||
              compileResult.errorCode === 'COMPILE_TIMEOUT' ||
              compileResult.errorCode === 'SERVER_BUSY' ||
              compileResult.errorCode === 'COMPILE_FAILED') && (
              <button
                type="button"
                data-compiler-retry="true"
                onClick={onRetryCompile}
                className="inline-flex items-center gap-1 rounded border border-[#38BDF8]/40 bg-[#0C4A6E]/35 px-2 py-0.5 text-[10px] font-semibold text-[#BAE6FD] transition-colors hover:bg-[#0C4A6E]/60"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                Retry Compile
              </button>
            )}
        </div>
      ) : firmwareState.error ? (
        <div
          data-compiler-status="firmware-error"
          className="flex items-start gap-1.5 text-red-300"
        >
          <WarningOctagon size={14} weight="fill" className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>Firmware load failed: {firmwareState.error.message}</span>
        </div>
      ) : isSimulationUnlocked && compileResult?.ok && firmwareState.activeFirmware ? (
        <div
          data-compiler-status="success"
          className="flex flex-wrap items-center justify-between gap-2 text-emerald-300"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <CheckCircle size={14} weight="fill" aria-hidden="true" />
            Verified & Loaded ({firmwareState.activeFirmware.byteLength.toLocaleString()} B)
          </span>
          <span className="text-[10px] text-emerald-200/80">
            {(compileResult.durationMs / 1000).toFixed(2)}s
          </span>
        </div>
      ) : null}

      {/* Circuit Verification Issues (errors, warnings, info) */}
      {verificationResult && verificationResult.issues.length > 0 && (
        <div data-circuit-verification-issues="true" className="space-y-1">
          {verificationResult.issues.map((issue) => (
            <button
              key={issue.id}
              type="button"
              onClick={() => {
                if (issue.line) {
                  onSelectDiagnostic({
                    line: issue.line,
                    column: 1,
                    severity: issue.severity === 'error' ? 'error' : 'warning',
                    message: issue.message,
                  });
                }
              }}
              className={[
                'flex w-full items-start gap-1.5 rounded-md border px-2 py-1 text-left transition-colors',
                issue.severity === 'error'
                  ? 'border-red-500/35 bg-red-950/35 text-red-200'
                  : issue.severity === 'warning'
                    ? 'border-amber-400/30 bg-amber-950/25 text-amber-100'
                    : 'border-[rgba(56,189,248,0.22)] bg-[rgba(14,116,144,0.16)] text-[#BAE6FD]',
                issue.line ? 'cursor-pointer hover:brightness-110' : 'cursor-default',
              ].join(' ')}
            >
              {issue.severity === 'error' ? (
                <WarningOctagon size={12} weight="fill" className="mt-0.5 shrink-0 text-red-400" aria-hidden="true" />
              ) : (
                <Warning size={12} weight="fill" className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
              )}
              <span>
                <strong>{issue.title}:</strong> {issue.message}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Clickable Compiler Diagnostics */}
      {compileResult && compileResult.diagnostics.length > 0 && (
        <div data-compiler-diagnostics="true" className="space-y-1">
          {compileResult.diagnostics.map((diag, idx) => (
            <button
              key={`${diag.line}-${diag.column ?? 0}-${idx}`}
              type="button"
              data-compiler-diag-item="true"
              onClick={() => onSelectDiagnostic(diag)}
              className={[
                'flex w-full items-start gap-1.5 rounded-md border px-2 py-1 text-left transition-colors hover:brightness-110',
                diag.severity === 'error'
                  ? 'border-red-500/30 bg-red-950/30 text-red-200'
                  : 'border-amber-400/25 bg-amber-950/25 text-amber-100',
              ].join(' ')}
            >
              {diag.severity === 'error' ? (
                <WarningOctagon size={12} weight="fill" className="mt-0.5 shrink-0 text-red-400" aria-hidden="true" />
              ) : (
                <Warning size={12} weight="fill" className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
              )}
              <span className="min-w-0 flex-1" style={{ fontFamily: 'var(--font-mono)' }}>
                <strong className="mr-1.5">
                  L{diag.line}
                  {diag.column ? `:${diag.column}` : ''}
                </strong>
                <span className="break-words">{diag.message}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Preserved Firmware Notice when latest compile/verify failed */}
      {firmwareState.activeFirmware && !isSimulationUnlocked && !isCompiling && (
        <div
          data-preserved-firmware-note="true"
          className="rounded-md border border-[rgba(56,189,248,0.2)] bg-[rgba(12,25,44,0.75)] px-2 py-1 text-[10px] text-[var(--text-secondary)]"
          style={{ fontFamily: 'var(--font-mono)' }}
        >
          Previous firmware ({firmwareState.activeFirmware.name}) is preserved internally, but execution stays locked until verification & compilation pass.
        </div>
      )}
    </div>
  );
}
