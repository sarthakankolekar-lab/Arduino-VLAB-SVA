import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Cpu, Hammer, X } from '@phosphor-icons/react';
import type { CircuitVerificationResult } from '../../simulation/avr/CircuitVerifier';
import type { FirmwareUiState } from '../../simulation/avr/FirmwareTypes';
import type {
  CompileSketchResult,
  EditorDiagnostic,
  SketchDocument,
  SketchPendingAction,
  SketchValidationError,
} from '../../simulation/avr/SketchTypes';
import { CompilerOutputPanel } from './CompilerOutputPanel';
import { SketchToolbar } from './SketchToolbar';
import { SketchUnsavedPrompt } from './SketchUnsavedPrompt';

const LazyArduinoCodeEditor = lazy(() => import('./ArduinoCodeEditor'));

class EditorLoadErrorBoundary extends Component<
  { children: ReactNode; onRetry: () => void },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-[#07111F] p-4 text-center">
          <p className="text-xs text-red-200">
            Could not load the code editor module. Check your connection and retry.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onRetry();
            }}
            className="rounded-md border border-[#38BDF8]/40 bg-[#0C4A6E]/40 px-3 py-1 text-[11px] font-semibold text-[#BAE6FD] hover:bg-[#0C4A6E]/65"
          >
            Retry Editor
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface FirmwareDrawerProps {
  firmwareState: FirmwareUiState;
  onClose: () => void;
  sketchDoc: SketchDocument;
  sketchDiagnostics: EditorDiagnostic[];
  sketchValidationError: SketchValidationError | null;
  pendingSketchAction: SketchPendingAction;
  isCompiling: boolean;
  verificationResult: CircuitVerificationResult | null;
  compileResult: CompileSketchResult | null;
  isSimulationUnlocked: boolean;
  isVerificationStale: boolean;
  staleReason: string | null;
  onSketchCodeChange: (nextCode: string) => void;
  onRequestNewSketch: () => void;
  onRequestOpenSketch: (fileName: string, code: string) => void;
  onSaveSketch: () => void;
  onSaveSketchAs: () => void;
  onRequestResetTemplate: () => void;
  onConfirmSaveAndContinue: () => void;
  onConfirmDiscardAndContinue: () => void;
  onCancelPendingSketchAction: () => void;
  onSketchValidationError: (err: SketchValidationError) => void;
  onClearSketchValidationError: () => void;
  onVerifyAndCompile: () => void;
}

export function FirmwareDrawer({
  firmwareState,
  onClose,
  sketchDoc,
  sketchDiagnostics,
  sketchValidationError,
  pendingSketchAction,
  isCompiling,
  verificationResult,
  compileResult,
  isSimulationUnlocked,
  isVerificationStale,
  staleReason,
  onSketchCodeChange,
  onRequestNewSketch,
  onRequestOpenSketch,
  onSaveSketch,
  onSaveSketchAs,
  onRequestResetTemplate,
  onConfirmSaveAndContinue,
  onConfirmDiscardAndContinue,
  onCancelPendingSketchAction,
  onSketchValidationError,
  onClearSketchValidationError,
  onVerifyAndCompile,
}: FirmwareDrawerProps) {
  const sketchInputRef = useRef<HTMLInputElement | null>(null);
  const [formatTriggerCount, setFormatTriggerCount] = useState(0);
  const [editorRetryNonce, setEditorRetryNonce] = useState(0);
  const [editorWidthPx, setEditorWidthPx] = useState(540);
  const [jumpToLine, setJumpToLine] = useState<{
    line: number;
    column?: number;
    nonce: number;
  } | null>(null);

  const handleBeginResize = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startWidth = editorWidthPx;
      const maxWidth = Math.max(420, Math.min(820, window.innerWidth - 340));

      const onMove = (ev: PointerEvent) => {
        const delta = startX - ev.clientX;
        setEditorWidthPx(Math.max(380, Math.min(maxWidth, startWidth + delta)));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [editorWidthPx],
  );

  const { isDrawerOpen, activeFirmware } = firmwareState;
  const isDirty = sketchDoc.code !== sketchDoc.lastSavedCode;

  useEffect(() => {
    if (!isDrawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDrawerOpen, onClose]);

  if (!isDrawerOpen) return null;

  return (
    <aside
      aria-label="Arduino Code & Verification Drawer"
      data-firmware-drawer="true"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{ '--editor-width': `${editorWidthPx}px` } as CSSProperties}
      className="lab-hud-glass fixed inset-x-2 bottom-2 z-30 flex max-h-[82vh] flex-col overflow-hidden rounded-2xl shadow-2xl sm:relative sm:inset-auto sm:z-20 sm:h-full sm:max-h-none sm:w-[var(--editor-width)] sm:shrink-0 sm:rounded-none sm:border-l sm:border-[rgba(186,230,253,0.16)]"
    >
      {/* Draggable Desktop Divider */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize code editor panel"
        data-editor-resize-handle="true"
        onPointerDown={handleBeginResize}
        title="Drag to resize code editor"
        className="hidden sm:flex absolute inset-y-0 left-0 z-30 w-2 -translate-x-0.5 cursor-col-resize items-center justify-center group hover:bg-[rgba(56,189,248,0.18)]"
      >
        <div className="h-10 w-0.5 rounded-full bg-[rgba(186,230,253,0.28)] transition-colors group-hover:bg-[#38BDF8]" />
      </div>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[rgba(186,230,253,0.12)] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Cpu size={16} className="text-[var(--accent-interactive)]" aria-hidden="true" />
          <div>
            <h2
              className="text-xs font-semibold uppercase tracking-wider text-[var(--text-main)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              Arduino Code &amp; Verify
            </h2>
            <p
              className="text-[10px] text-[var(--text-secondary)]"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              Arduino UNO R3 · ATmega328P @ 16 MHz
            </p>
          </div>
        </div>

        <button
          type="button"
          data-firmware-close="true"
          aria-label="Close code and verification drawer"
          onClick={onClose}
          className="rounded-md p-1 text-[var(--text-secondary)] transition-colors hover:bg-[rgba(186,230,253,0.08)] hover:text-[var(--text-main)]"
        >
          <X size={15} aria-hidden="true" />
        </button>
      </div>

      {/* Sketch Editor, Verification Output & Verify & Compile Footer */}
      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-3 text-xs">
        <SketchToolbar
          fileInputRef={sketchInputRef}
          fileName={sketchDoc.fileName}
          isDirty={isDirty}
          validationError={sketchValidationError}
          onRequestNew={onRequestNewSketch}
          onRequestOpenFile={onRequestOpenSketch}
          onSave={onSaveSketch}
          onSaveAs={onSaveSketchAs}
          onRequestResetTemplate={onRequestResetTemplate}
          onFormatCode={() => setFormatTriggerCount((c) => c + 1)}
          onValidationError={onSketchValidationError}
          onClearError={onClearSketchValidationError}
        />

        <SketchUnsavedPrompt
          pendingAction={pendingSketchAction}
          currentFileName={sketchDoc.fileName}
          onSaveAndContinue={onConfirmSaveAndContinue}
          onDiscardAndContinue={onConfirmDiscardAndContinue}
          onCancel={onCancelPendingSketchAction}
        />

        <div className="min-h-[200px] flex-1 overflow-hidden">
          <EditorLoadErrorBoundary onRetry={() => setEditorRetryNonce((n) => n + 1)}>
            <Suspense
              fallback={
                <div
                  data-editor-loading="true"
                  className="flex h-full min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-[rgba(186,230,253,0.14)] bg-[#07111F] p-4 text-center"
                >
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#38BDF8] border-t-transparent" />
                  <p
                    className="text-[11px] text-[var(--text-secondary)]"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    Loading Arduino CodeMirror Editor…
                  </p>
                </div>
              }
            >
              <LazyArduinoCodeEditor
                key={`${sketchDoc.id}-${editorRetryNonce}`}
                value={sketchDoc.code}
                diagnostics={sketchDiagnostics}
                jumpToLine={jumpToLine}
                onChange={onSketchCodeChange}
                onSaveShortcut={onSaveSketch}
                formatTriggerCount={formatTriggerCount}
              />
            </Suspense>
          </EditorLoadErrorBoundary>
        </div>

        <CompilerOutputPanel
          isCompiling={isCompiling}
          verificationResult={verificationResult}
          compileResult={compileResult}
          firmwareState={firmwareState}
          isSimulationUnlocked={isSimulationUnlocked}
          isStale={isVerificationStale}
          staleReason={staleReason}
          onRetryCompile={onVerifyAndCompile}
          onSelectDiagnostic={(diag) =>
            setJumpToLine((prev) => ({
              line: diag.line,
              column: diag.column,
              nonce: (prev?.nonce ?? 0) + 1,
            }))
          }
        />

        <div className="flex items-center justify-between gap-2 border-t border-[rgba(186,230,253,0.1)] pt-2">
          <span
            className="truncate text-[10px] text-[var(--text-secondary)]"
            style={{ fontFamily: 'var(--font-mono)' }}
          >
            {isSimulationUnlocked && activeFirmware
              ? `Ready · ${activeFirmware.byteLength.toLocaleString()} B flash`
              : isVerificationStale
                ? 'Re-verify required'
                : 'Target: arduino:avr:uno'}
          </span>
          <button
            type="button"
            data-sketch-compile="true"
            disabled={isCompiling}
            onClick={onVerifyAndCompile}
            title="Verify circuit wiring and compile Arduino sketch for ATmega328P"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <Hammer size={13} aria-hidden="true" />
            <span>{isCompiling ? 'Verifying & Compiling…' : 'Verify & Compile'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
